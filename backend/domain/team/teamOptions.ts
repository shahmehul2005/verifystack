/** Client-safe options for the engagement team (no Node imports). See ./team.ts. */

/** A person's role on one engagement. `independent_reviewer` is never part of the team. */
export const TEAM_ROLES = ["lead_verifier", "verifier", "sector_expert", "technical_expert", "independent_reviewer"] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

export const TEAM_ROLE_LABEL: Record<TeamRole, string> = {
  lead_verifier: "Lead verifier (team leader)",
  verifier: "Verifier",
  sector_expert: "Sector expert",
  technical_expert: "Technical expert",
  independent_reviewer: "Independent reviewer",
};

/** Credentials the ACVA accreditation procedure names (Table 3), plus a free kind for anything else. */
export const CREDENTIAL_KINDS = [
  "bee_accredited_energy_auditor",
  "bee_certified_energy_auditor",
  "iso_14064_lead_verifier",
  "sector_experience",
  "other",
] as const;
export type CredentialKind = (typeof CREDENTIAL_KINDS)[number];

export const CREDENTIAL_LABEL: Record<CredentialKind, string> = {
  bee_accredited_energy_auditor: "BEE Accredited Energy Auditor",
  bee_certified_energy_auditor: "BEE Certified Energy Auditor",
  iso_14064_lead_verifier: "ISO 14064 Lead Verifier certificate",
  sector_experience: "Sector process experience",
  other: "Other",
};
