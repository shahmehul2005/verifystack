import "server-only";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import { conductBlockers } from "@verifystack/backend/domain/communications/communications";
import type { Tables } from "@verifystack/backend/lib/supabase/types";

export interface CommunicationsContext {
  rows: Tables<"engagement_communications">[];
  visits: { id: string; status: "planned" | "in_progress" | "completed" | "cancelled"; location: string; planned_for: string | null }[];
  /** What CCTS still needs on record before sign-off. */
  blockers: string[];
}

export async function loadCommunications(
  organizationId: string,
  engagement: Pick<Tables<"engagements">, "id" | "scheme">
): Promise<CommunicationsContext> {
  const db = createServiceClient() ?? (await createServerSupabase());
  if (!db) throw new Error("Supabase is not configured");
  const [commsRes, visitsRes] = await Promise.all([
    db
      .from("engagement_communications")
      .select("*")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .order("occurred_on", { ascending: false }),
    db
      .from("site_visits")
      .select("id, status, location, planned_for")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId),
  ]);
  if (commsRes.error) {
    throw new Error(`Could not load communications: ${commsRes.error.message}. Is migration 0032 applied?`);
  }
  const rows = commsRes.data ?? [];
  const visits = (visitsRes.data ?? []) as CommunicationsContext["visits"];
  return { rows, visits, blockers: conductBlockers({ scheme: engagement.scheme, communications: rows, visits }) };
}
