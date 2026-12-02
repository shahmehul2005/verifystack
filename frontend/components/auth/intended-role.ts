import type { MembershipRole } from "@verifystack/backend/lib/supabase/types";

const INTENDED_ROLE_KEY = "verifystack.intended_role";

export function rememberIntendedRole(role: MembershipRole) {
  sessionStorage.setItem(INTENDED_ROLE_KEY, role);
}
