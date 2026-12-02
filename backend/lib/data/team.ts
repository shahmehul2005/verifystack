import "server-only";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import {
  TeamContentSchema,
  evaluateTeamState,
  teamRequired,
  type TeamContent,
  type TeamState,
} from "@verifystack/backend/domain/team/team";
import type { Tables } from "@verifystack/backend/lib/supabase/types";

export interface TeamContext {
  required: boolean;
  versions: Tables<"engagement_teams">[];
  team: TeamContent | null;
  state: TeamState;
}

/** The engagement's team versions, newest first, and what they mean now. Fails loud without migration 0032. */
export async function loadTeam(
  organizationId: string,
  engagement: Pick<Tables<"engagements">, "id" | "scheme">
): Promise<TeamContext> {
  const db = createServiceClient() ?? (await createServerSupabase());
  if (!db) throw new Error("Supabase is not configured");
  const { data, error } = await db
    .from("engagement_teams")
    .select("*")
    .eq("engagement_id", engagement.id)
    .eq("organization_id", organizationId)
    .order("version", { ascending: false });
  if (error) throw new Error(`Could not load the engagement team: ${error.message}. Is migration 0032 applied?`);
  const versions = data ?? [];
  const latest = versions[0] ?? null;
  const parsed = latest ? TeamContentSchema.safeParse(latest.content) : null;
  const required = teamRequired(engagement.scheme);
  return {
    required,
    versions,
    team: parsed?.success ? parsed.data : null,
    state: evaluateTeamState({ required, latest }),
  };
}
