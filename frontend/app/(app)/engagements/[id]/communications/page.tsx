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
import { loadCommunications } from "@verifystack/backend/lib/data/communications";
import { COMMUNICATION_LABEL } from "@verifystack/backend/domain/communications/communicationsOptions";
import { CommunicationForm } from "./communication-form";

export const metadata = { title: "Communications" };

export default async function CommunicationsPage({ params }: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) return <ConfigureSupabase />;
  const { id } = await params;
  const session = await getSession();
  if (!session?.organizationId) return <ForbiddenState />;
  if (!hasCapability(session.role, "fieldwork.record")) {
    return <ForbiddenState body="The record of interactions is kept by the verification team." />;
  }
  const engagement = await getEngagement(id, session.organizationId);
  if (!engagement) notFound();
  const db = createServiceClient() ?? (await createServerSupabase());
  const [comms, { data: findingRows }, { data: docRows }] = await Promise.all([
    loadCommunications(session.organizationId, engagement),
    db!.from("findings").select("id, title").eq("engagement_id", id).eq("organization_id", session.organizationId),
    db!.from("documents").select("id, original_filename").eq("engagement_id", id).eq("organization_id", session.organizationId),
  ]);
  const findingTitle = new Map((findingRows ?? []).map((f) => [f.id, f.title]));

  return (
    <>
      <PageHeader
        title="Communications"
        description="The record of interactions with the entity: team notice, plan, meetings, interviews, calls and the draft report. It goes into the verification report (Detailed Procedure 6(16)(iii))."
        meta={<Badge tone="neutral">{comms.rows.length} recorded</Badge>}
      />
      {comms.blockers.length > 0 ? (
        <Alert tone="warn" title="Needed before sign-off" className="mb-6">
          <ul className="list-disc pl-4">
            {comms.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
      <Card className="mb-6">
        <CardHeader title="Record an interaction" />
        <CardBody>
          <CommunicationForm
            engagementId={id}
            findings={(findingRows ?? []).map((f) => ({ id: f.id, title: f.title }))}
            documents={(docRows ?? []).map((d) => ({ id: d.id, name: d.original_filename }))}
          />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Record" description="Newest first. Entries cannot be edited; record a correction as a new entry." />
        <CardBody>
          {comms.rows.length === 0 ? (
            <p className="text-[13px] text-mist-600">Nothing recorded yet.</p>
          ) : (
            <ul className="divide-y divide-mist-100 text-[13px]">
              {comms.rows.map((c) => (
                <li key={c.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">{COMMUNICATION_LABEL[c.kind]}</Badge>
                    <span className="font-medium">{c.occurred_on}</span>
                    {c.reference_version ? <span className="text-xs text-mist-500">v{c.reference_version}</span> : null}
                    {c.attendees ? <span className="text-mist-600">{c.attendees}</span> : null}
                    <span className="ml-auto text-xs text-mist-500">
                      {c.recorded_name} · {formatIst(c.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-mist-800">{c.summary}</p>
                  {c.finding_ids.length > 0 ? (
                    <p className="mt-1 text-xs text-mist-500">Findings: {c.finding_ids.map((f) => findingTitle.get(f) ?? f.slice(0, 8)).join("; ")}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </>
  );
}
