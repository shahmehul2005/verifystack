import { ConfigureSupabase, ForbiddenState } from "@/components/states";
import { isSupabaseConfigured } from "@verifystack/backend/lib/supabase/configured";
import { getSession } from "@/lib/session";
import { hasCapability } from "@verifystack/backend/lib/auth/capabilities";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { listCredentials } from "@verifystack/backend/lib/data/firmCredentials";
import { adeetieCredentialWarning } from "@verifystack/backend/domain/firm/credentials";
import { todayInIndia } from "@verifystack/backend/domain/adeetie/outcomes";
import { EngagementWizard } from "./wizard";
export const metadata = { title: "New engagement" };

/**
 * The firm's empanelment, checked once when the wizard opens (ADR 0033). A warning only. When
 * the table is missing or the read fails, no warning is shown: the wizard does not depend on it.
 */
async function empanelmentWarning(organizationId: string | null | undefined): Promise<string | null> {
  const admin = createServiceClient();
  if (!admin || !organizationId) return null;
  try {
    const { rows, missingTable } = await listCredentials(admin, organizationId);
    if (missingTable) return null;
    return adeetieCredentialWarning(rows, todayInIndia(new Date()));
  } catch {
    return null;
  }
}

export default async function NewEngagementPage() {
  if (!isSupabaseConfigured()) {
    return <ConfigureSupabase />;
  }
  const session = await getSession();
  if (!hasCapability(session?.role, "engagements.create")) {
    return <ForbiddenState body="Opening an engagement is restricted to the lead verifier." />;
  }
  return <EngagementWizard adeetieCredentialWarning={await empanelmentWarning(session?.organizationId)} />;
}
