import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, Td, Th } from "@/components/ui/table";
import { formatIn } from "@/lib/format";
import { formatIst } from "@/lib/format";
import type { ConclusionContext } from "@verifystack/backend/lib/data/conclusion";
import { STATEMENT_KEYS, STATEMENT_KEY_LABEL } from "@verifystack/backend/domain/statement/reported";
import { FINDING_KIND_LABEL } from "@verifystack/backend/domain/findings/classify";
import { OPINION_LABEL, OPINION_TYPES, draftConclusion, type OpinionType } from "@verifystack/backend/domain/opinion/opinion";
import { ClassifyFinding, OpinionForm, StatementForm } from "./conclusion-forms";

const n = (v: number | null | undefined, dp = 1) => (v === null || v === undefined ? "—" : formatIn(v, { maximumFractionDigits: dp }));

/**
 * The conclusion (ISO 14064-3 6.3 and 9): the reported statement against the recalculation, every
 * finding's classification, the materiality test and the opinion. Everything shown is computed by
 * `loadConclusion`, the same function the sign-off gate calls.
 */
export function ConclusionSection({
  engagementId,
  c,
  canLead,
  canClassify,
  canRecordStatement,
  period,
  documents,
  statementSourceRequired,
}: {
  engagementId: string;
  c: ConclusionContext;
  canLead: boolean;
  canClassify: boolean;
  canRecordStatement: boolean;
  period: string;
  documents: { id: string; name: string }[];
  statementSourceRequired: boolean;
}) {
  const a = c.assessment;
  const terms = c.terms.parsed;
  const drafts = Object.fromEntries(
    OPINION_TYPES.map((t) => [
      t,
      draftConclusion({
        type: t,
        responsibleParty: terms?.responsibleParty ?? "the responsible party",
        period,
        criteria: terms?.criteria.map((x) => `${x.title}${x.version ? ` (${x.version})` : ""}`) ?? ["the agreed criteria"],
        levelOfAssurance: terms?.levelOfAssurance ?? "reasonable",
      }),
    ])
  ) as Record<OpinionType, string>;
  const statementFields = STATEMENT_KEYS.map((k) => ({ key: k, label: STATEMENT_KEY_LABEL[k], value: c.statement?.[k] ?? null }));
  const latestStatement = c.statementVersions[0] ?? null;
  const docName = new Map(documents.map((d) => [d.id, d.name]));
  const relevant = c.findings.filter((f) => f.kind !== "observation" || f.open);
  const op = c.opinion.latest;
  return (
    <div className="mb-6 space-y-6">
      {c.terms.state.blocks || c.terms.state.status === "not_required" ? (
        <Alert
          tone={c.terms.state.blocks ? "error" : "info"}
          title={c.terms.state.blocks ? "Engagement terms are holding sign-off" : "No engagement terms recorded"}
          actions={
            <Link href={`/engagements/${engagementId}/plan`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Open plan
            </Link>
          }
        >
          {c.terms.state.message ?? "Recording terms gives the materiality test its threshold."}
        </Alert>
      ) : null}

      <Card>
        <CardHeader
          title="Reported statement against the recalculation"
          description="The opinion is on the entity's statement (ISO 14064-3 6.3.1). Difference is reported minus recalculated."
        />
        <CardBody className="space-y-4">
          <Table>
            <thead>
              <tr>
                <Th>Line</Th>
                <Th className="text-right">Reported</Th>
                <Th className="text-right">Recalculated</Th>
                <Th className="text-right">Difference</Th>
                <Th className="text-right">% of reported</Th>
              </tr>
            </thead>
            <tbody>
              {a.comparisons.map((r) => (
                <tr key={r.category}>
                  <Td className="capitalize">{r.category === "output" ? "Equivalent output (t)" : `${r.category} (tCO2e)`}</Td>
                  <Td className="text-right font-mono">{n(r.reported)}</Td>
                  <Td className="text-right font-mono">{n(r.recalculated)}</Td>
                  <Td className="text-right font-mono">{n(r.difference)}</Td>
                  <Td className="text-right font-mono">{r.pct === null ? "—" : `${r.pct.toFixed(2)}%`}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
          {!c.run ? <p className="text-[13px] text-mist-600">No GEI calculation run yet.</p> : null}
          {latestStatement ? (
            <p className="text-[13px] text-mist-600">
              Statement v{latestStatement.version}
              {latestStatement.source_document_id
                ? `, from ${docName.get(latestStatement.source_document_id) ?? "a document"}${latestStatement.source_page ? ` p. ${latestStatement.source_page}` : ""}${latestStatement.source_reference ? ` (${latestStatement.source_reference})` : ""}`
                : ", with no source document"}
              . {latestStatement.recorded_name} · {formatIst(latestStatement.created_at)}
            </p>
          ) : null}
          {c.statementHistory.changes.length > 0 ? (
            <div>
              <p className="mb-1 text-[13px] font-medium">Changes from the initial submission (Detailed Procedure 6(14)(ii))</p>
              <Table>
                <thead>
                  <tr>
                    <Th>Line</Th>
                    <Th className="text-right">Initial (v{c.statementHistory.initial?.version})</Th>
                    <Th className="text-right">Latest (v{c.statementHistory.latest?.version})</Th>
                    <Th className="text-right">Change</Th>
                  </tr>
                </thead>
                <tbody>
                  {c.statementHistory.changes.map((ch) => (
                    <tr key={ch.key}>
                      <Td>{STATEMENT_KEY_LABEL[ch.key]}</Td>
                      <Td className="text-right font-mono">{n(ch.initial)}</Td>
                      <Td className="text-right font-mono">{n(ch.latest)}</Td>
                      <Td className="text-right font-mono">{n(ch.difference)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <ul className="mt-2 space-y-1 text-[13px] text-mist-700">
                {c.statementVersions
                  .filter((v) => v.version > 1)
                  .map((v) => (
                    <li key={v.id}>
                      <span className="font-medium">v{v.version}:</span> {v.reason}
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
          {canRecordStatement ? (
            <StatementForm
              engagementId={engagementId}
              fields={statementFields}
              nextVersion={(latestStatement?.version ?? 0) + 1}
              sourceRequired={statementSourceRequired}
              documents={documents}
              findings={c.findings.map((f) => ({ id: f.id, title: f.title }))}
            />
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Findings by kind"
          description="Every producer's findings in one classification (ISO 14064-3 5.4.1; CCTS 6(13)). Defaults come from the rule; your choice overrides it. Closed, rejected and corrected findings no longer count."
        />
        <CardBody>
          {relevant.length === 0 ? (
            <p className="text-[13px] text-mist-600">No findings.</p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Finding</Th>
                  <Th>Counts</Th>
                  <Th>Size (tCO2e)</Th>
                  <Th>Classification</Th>
                </tr>
              </thead>
              <tbody>
                {relevant.map((f) => (
                  <tr key={f.id}>
                    <Td>
                      <div className="text-[13px]">{f.title}</div>
                      <div className="font-mono text-xs text-mist-500">
                        {f.ruleId} · {f.state} · {f.source === "verifier" ? "set by verifier" : "default"}
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={f.open ? (f.kind === "observation" ? "neutral" : "block") : "ok"}>
                        {f.open ? FINDING_KIND_LABEL[f.kind] : "No"}
                      </Badge>
                    </Td>
                    <Td className="font-mono text-xs">
                      {f.magnitudeT === null ? "—" : `${f.signed && f.magnitudeT > 0 ? "+" : ""}${n(f.magnitudeT)}${f.signed ? "" : " (unsigned)"}`}
                    </Td>
                    <Td>
                      <ClassifyFinding
                        engagementId={engagementId}
                        findingId={f.id}
                        canEdit={canClassify}
                        initial={{
                          kind: f.kind,
                          requestType: f.requestType,
                          category: f.category,
                          magnitude: f.magnitudeT,
                          signed: f.signed,
                          corrected: f.corrected,
                        }}
                      />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Materiality"
          description={
            a.pct === null
              ? "No threshold until engagement terms are recorded."
              : `${a.pct}% of ${a.basis === "total" ? "total emissions only" : "total emissions, and of direct and indirect each"}, set on the ${a.baseSource ?? "—"} figure (ISO 14064-3 6.3.1; CCTS 6(12)). Misstatements net within a category only, never across direct and indirect.`
          }
          actions={
            <Badge tone={!a.ready ? "neutral" : a.quantitativeExceeded ? "block" : "ok"} dot>
              {!a.ready ? "Cannot conclude" : a.quantitativeExceeded ? "Threshold exceeded" : "Within threshold"}
            </Badge>
          }
        />
        <CardBody className="space-y-3 text-[13px]">
          {a.buckets.length > 0 ? (
            <Table>
              <thead>
                <tr>
                  <Th>Applied to</Th>
                  <Th className="text-right">Base</Th>
                  <Th className="text-right">Threshold</Th>
                  <Th className="text-right">Open misstatements</Th>
                  <Th className="text-right">Recalculation difference</Th>
                  <Th>Result</Th>
                </tr>
              </thead>
              <tbody>
                {a.buckets.map((b) => (
                  <tr key={b.bucket}>
                    <Td className="capitalize">{b.bucket}</Td>
                    <Td className="text-right font-mono">{n(b.base)}</Td>
                    <Td className="text-right font-mono">{n(b.threshold)}</Td>
                    <Td className="text-right font-mono">{n(b.misstatements)}</Td>
                    <Td className="text-right font-mono">{n(b.recalculationDifference)}</Td>
                    <Td>
                      <Badge tone={b.exceeded ? "block" : "ok"}>{b.exceeded ? "Exceeded" : "Within"}</Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : null}
          {[...a.missing, ...a.qualitative].length > 0 ? (
            <ul className="list-disc space-y-1 pl-5 text-mist-700">
              {[...a.missing, ...a.qualitative].map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          ) : null}
          {a.notes.map((m) => (
            <p key={m} className="text-xs text-mist-500">
              {m}
            </p>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Verification opinion"
          description="Formed by the lead verifier, bound to the assessment above (ISO 14064-3 6.3.2, 9). If the facts, run, findings or statement change, it goes stale and sign-off waits for a new one."
          actions={
            <Badge tone={c.opinion.state.status === "current" ? "ok" : c.opinion.state.blocks ? "block" : "neutral"} dot>
              {op ? `v${op.version} ${OPINION_LABEL[op.opinion_type]} · ${c.opinion.state.status}` : "Not recorded"}
            </Badge>
          }
        />
        <CardBody className="space-y-4">
          {c.opinion.state.message ? (
            <Alert tone={c.opinion.state.blocks ? "warn" : "info"} title="Opinion status">
              {c.opinion.state.message}
            </Alert>
          ) : null}
          {op ? (
            <div className="rounded-md border border-mist-200 bg-mist-50 p-3 text-[13px]">
              <p className="font-medium">{OPINION_LABEL[op.opinion_type]}</p>
              {op.reasons ? <p className="mt-1 text-mist-700">{op.reasons}</p> : null}
              <p className="mt-2">{op.conclusion}</p>
              <p className="mt-2 text-xs text-mist-500">
                {op.recorded_name} · {formatIst(op.created_at)} · assessment {op.assessment_hash.slice(0, 10)}…
              </p>
            </div>
          ) : null}
          <div className="text-[13px] text-mist-700">
            <span className="font-medium">Suggested: {OPINION_LABEL[c.guidance.suggested]}.</span> {c.guidance.why.join(" ")}
          </div>
          {canLead ? (
            <OpinionForm
              engagementId={engagementId}
              options={c.guidance.options}
              suggested={c.guidance.suggested}
              drafts={drafts}
              current={op ? { type: op.opinion_type, reasons: op.reasons, conclusion: op.conclusion } : null}
            />
          ) : (
            <p className="text-[13px] text-mist-600">The lead verifier records the opinion.</p>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
