import { notFound } from "next/navigation";
import { ConfigureSupabase, ForbiddenState } from "@/components/states";
import { PageHeader } from "@/components/page-header";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { getSession, getEngagement } from "@/lib/session";
import { formatIst } from "@/lib/format";
import { hasCapability } from "@verifystack/backend/lib/auth/capabilities";
import { isSupabaseConfigured } from "@verifystack/backend/lib/supabase/configured";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import { loadTesting } from "@verifystack/backend/lib/data/testing";
import {
  CONTROL_CATALOGUE,
  CONTROL_METHOD_LABEL,
  CONTROL_RESULT_LABEL,
  SAMPLE_RESULT_LABEL,
  SAMPLE_TEST_LABEL,
} from "@verifystack/backend/domain/controls/controlsOptions";
import { ControlTestForm, SampleTestForm } from "./testing-forms";

export const metadata = { title: "Testing" };

const fmt = (n: number | null, d = 3) => (n === null ? "—" : n.toLocaleString("en-IN", { maximumFractionDigits: d }));

export default async function TestingPage({ params }: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) return <ConfigureSupabase />;
  const { id } = await params;
  const session = await getSession();
  if (!session?.organizationId) return <ForbiddenState />;
  if (!hasCapability(session.role, "review.decide")) {
    return <ForbiddenState body="Testing is for verifiers and the lead verifier." />;
  }
  const engagement = await getEngagement(id, session.organizationId);
  if (!engagement) notFound();
  const db = createServiceClient() ?? (await createServerSupabase());
  const [testing, { data: docRows }] = await Promise.all([
    loadTesting(session.organizationId, engagement),
    db!.from("documents").select("id, original_filename").eq("engagement_id", id).eq("organization_id", session.organizationId),
  ]);
  const documents = (docRows ?? []).map((d) => ({ id: d.id, name: d.original_filename }));
  const planned = testing.plan?.content.controlsToTest ?? [];
  const controls = CONTROL_CATALOGUE.filter((c) => planned.includes(c.key) || testing.controlsSummary.latest.has(c.key));
  const sources = (testing.plan?.content.sources ?? []).map((s) => ({ streamId: s.streamId, label: s.label }));
  const history = (key: string) => testing.controls.filter((r) => r.control_key === key);

  return (
    <>
      <PageHeader
        title="Testing"
        description="Tests of the entity's data controls and of the records the sampling plan draws. Differences found in a sample are projected to their source and counted in materiality; untested records keep an unmodified opinion closed."
        meta={testing.plan ? <Badge tone="ok">Following plan v{testing.plan.version}</Badge> : <Badge tone="draft">No approved plan</Badge>}
      />

      {!testing.plan ? (
        <Alert tone="warn" title="Approve a verification plan first" className="mb-6">
          The controls to test and the records to sample come from the approved plan (Detailed Procedure 6(8)(v), (vii)).
        </Alert>
      ) : null}

      <Card className="mb-6">
        <CardHeader
          title="Data controls"
          description="Detailed Procedure 5(20), 6(8)(vii), 6(10)(i); ISO 14064-3 4.5 where CCTS is silent. The latest test of a control is its state; earlier tests stay as history."
        />
        <CardBody>
          {controls.length === 0 ? (
            <p className="text-[13px] text-mist-600">The approved plan names no controls to test.</p>
          ) : (
            <ul className="divide-y divide-mist-100">
              {controls.map((c) => {
                const latest = testing.controlsSummary.latest.get(c.key);
                return (
                  <li key={c.key} className="py-3 text-[13px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{c.label}</span>
                      {latest ? (
                        <Badge tone={latest.result === "deviation" ? "block" : latest.result === "effective" ? "ok" : "neutral"}>
                          {CONTROL_RESULT_LABEL[latest.result]}
                        </Badge>
                      ) : (
                        <Badge tone="draft">Not tested</Badge>
                      )}
                      <span className="text-xs text-mist-500">{c.basis}</span>
                    </div>
                    <p className="text-xs text-mist-600">{c.prompt}</p>
                    {history(c.key).map((h) => (
                      <p key={h.id} className="mt-1 text-xs text-mist-700">
                        {formatIst(h.created_at)} · {h.tested_name} · {CONTROL_METHOD_LABEL[h.method]} · {h.description}
                        {h.note ? ` · ${h.note}` : ""}
                      </p>
                    ))}
                    <ControlTestForm engagementId={id} controlKey={c.key} documents={documents} />
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card className="mb-6">
        <CardHeader
          title="Sampling results"
          description="Per source: records planned and tested, and the error projected to the source as a ratio estimate (net difference over reported value in the tested records, applied to the source's recalculated emissions)."
        />
        <CardBody>
          {testing.sampling.sources.length === 0 ? (
            <p className="text-[13px] text-mist-600">The approved plan has no sampling lines.</p>
          ) : (
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-xs text-mist-500">
                  <th className="py-1">Source</th>
                  <th className="text-right">Planned</th>
                  <th className="text-right">Tested</th>
                  <th className="text-right">Differ</th>
                  <th className="text-right">Not found</th>
                  <th className="text-right">Error ratio</th>
                  <th className="text-right">Projected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist-100">
                {testing.sampling.sources.map((s) => (
                  <tr key={s.streamId} title={s.basis}>
                    <td className="py-1.5">{s.label}</td>
                    <td className="text-right tabular">{s.planned}</td>
                    <td className="text-right tabular">{s.tested}</td>
                    <td className="text-right tabular">{s.differing}</td>
                    <td className="text-right tabular">{s.notFound}</td>
                    <td className="text-right tabular">{s.errorRatio === null ? "—" : `${fmt(s.errorRatio * 100, 4)}%`}</td>
                    <td className="text-right tabular">
                      {fmt(s.projected)} {s.projected === null ? "" : s.category === "output" ? "t" : "tCO2e"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {testing.sampling.insufficientEvidence.length > 0 ? (
            <Alert tone="warn" title="Evidence not yet sufficient" className="mt-4">
              <ul className="list-disc pl-4">
                {testing.sampling.insufficientEvidence.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </Alert>
          ) : null}
        </CardBody>
      </Card>

      {sources.length > 0 ? (
        <Card className="mb-6">
          <CardHeader title="Record a sample test" description="ISO 14064-3:2006 A.2.6.2: vouching, retracing, recomputation, confirmation; observation and inquiry." />
          <CardBody>
            <SampleTestForm engagementId={id} sources={sources} documents={documents} />
          </CardBody>
        </Card>
      ) : null}

      {testing.samples.length > 0 ? (
        <Card>
          <CardHeader title="Tested records" description="Newest first. A record tested again supersedes its earlier result." />
          <CardBody>
            <ul className="divide-y divide-mist-100 text-[13px]">
              {testing.samples.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-3 py-2">
                  <span className="font-medium">{sources.find((x) => x.streamId === s.stream_id)?.label ?? s.stream_id}</span>
                  <span>{s.item_ref}</span>
                  <Badge tone={s.result === "agrees" ? "ok" : "block"}>{SAMPLE_RESULT_LABEL[s.result]}</Badge>
                  <span className="text-mist-600">{SAMPLE_TEST_LABEL[s.test_type]}</span>
                  <span className="tabular text-mist-600">
                    {fmt(s.reported_value === null ? null : Number(s.reported_value))} → {fmt(s.verified_value === null ? null : Number(s.verified_value))} {s.unit}
                  </span>
                  <span className="ml-auto text-xs text-mist-500">
                    {s.tested_name} · {formatIst(s.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}
    </>
  );
}
