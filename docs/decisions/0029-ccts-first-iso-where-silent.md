# 0029. CCTS first, ISO 14064-3 where CCTS is silent

Status: accepted, 2026-12-02. Migration 0032. Follows ADR 0028.

## Context

The workflow alignment (`docs/product/iso-14064-3-workflow-alignment.md`) listed what VerifyStack
lacks against ISO 14064-3. Some of those items are set by the CCTS rules, some only by ISO, and a
few are set by both in different words. The product needs one rule for which governs, so that
nothing built for ISO contradicts a CCTS requirement.

## Decision

**Where the CCTS Detailed Procedure (published, 53 pages, v1.0 July 2024) or the ACVA accreditation
procedure (v1.0, July 2024) says something, VerifyStack follows it. Where they are silent,
VerifyStack follows ISO 14064-3.** ISO 14064-3:2006 clause 1 Note says the same: a programme's
requirement takes precedence. A rule from ISO is applied only if it adds to the CCTS rule and
never relaxes or replaces it. Every rule cites its source.

| Topic | CCTS governs | ISO fills |
| ----- | ------------ | --------- |
| Assurance and materiality | Reasonable assurance (6(3)); 2% of total reported emissions (6(12)) | The total is always tested; direct and indirect each are also tested by default (ADR 0028) |
| Team | Team of at least four, lead verifier, verifiers, sector expert of 10 years, credentials (accreditation Table 3, 5.4.6); reviewer off the team with the lead's qualifications (4.3.3, 4.4.3-4.4.4); external experts under written agreement (5.4.2); team sent to the entity (6(7)) | One team leader (A.2.2.3); reviewer named at the start (A.2.2.5). For other schemes only a team leader is checked |
| Independent review | By a lead verifier not on the team, before the report (6(15)) | Only the named reviewer may review and sign |
| Entity's information | Pro forma, GHG emissions report, monitoring plan, SOPs (6(5)) | Do not proceed without it (4.4.1): plan approval waits |
| Reported statement | Reasons for differences between initial and final data (6(14)(ii)); changes after clarifications recorded (6(16)(iii)) | The statement points at the entity's own document; the verifier does not compile it (A.2.3.2) |
| Risk | Strategic analysis and risk analysis (6(6)) | Inherent, control and detection risk per source (4.4.1, A.2.4.1) |
| Plan | Eight parts (6(8)): objectives and scope, activities and schedule, team, data, data sampling plan, risk management plan, data control testing plan, interview plan | A revision of an approved plan gives its reason (4.4.2, A.2.4.5.2 g) |
| Sampling | A data sampling plan is required (6(8)(v)), no method | Risk-based, per source (A.2.4.6); errors in a sample projected to the source (2019 6.3.1). Sizes are firm policy |
| Controls | Segregation of duties, quarterly and yearly reports (5(20)); IT and data flow (6(10)(i)); monitoring plan implementation, lab competence (6(10)) | Input, transformation and output checks (A.2.5.2, Table A.1); records and access (A.2.5.1.2) |
| Site visit | At least one (6(9)); now also completed before sign-off | — |
| Communications | Record of interactions in the report (6(16)(iii)) | Opening meeting (A.2.4.5.4), plan issued (4.4.2), draft report and factual comments (A.2.9.1.3), recorded, not enforced |
| Opinion | Positive only when free of material misstatement (6(16)) | Insufficient evidence (untested sample records, records not found, untested planned controls) keeps the unmodified opinion closed (2019 6.3.1) |
| Report | Contents of 6(16), Form B (Annexure VII) | Responsibilities, work done, qualification paragraph between scope and opinion (A.2.9.1.1, A.2.9.2.4) |

### What is built

- **Team** (`domain/team/team.ts`, table `engagement_teams`): versioned. CCTS rules are blockers.
  Under CCTS, a plan cannot be approved without a complete team; only the named lead forms the
  opinion and signs as lead; only the named reviewer records the technical review and signs as
  reviewer.
- **Reported statement** (`domain/statement/reported.ts`, table `reported_statements`): versioned
  from the initial submission. CCTS needs a source document; a revision needs a reason and may
  name findings. The conclusion reads the latest version; the older `declared_values` at
  `statement.*` (ADR 0028) are no longer read; a statement exists only as a version.
- **Readiness** (`domain/planning/readiness.ts`): pack slots marked `readiness` (cement: pro
  forma, monitoring plan, data flow SOP) plus the statement with its source.
- **Plan** (`domain/planning/plan.ts`): sources with inherent and control risk, population,
  selection and sample size; activities; interviews; controls to test; revision reason. CCTS
  approval checks the eight parts, the team, readiness and a sampling line for every stream with
  emissions.
- **Controls** (`domain/controls/`, table `control_tests`) and **sample tests**
  (`domain/sampling/projection.ts`, table `sample_tests`): append-only, latest per key. The ratio
  estimate projects the net error of the tested records onto the source's recalculated emissions
  (a deduction reverses the sign); projected errors join the materiality test as signed
  misstatements in their category.
- **Communications** (`domain/communications/`, table `engagement_communications`). CCTS sign-off
  needs the team notice and a completed site visit.
- **CCTS report** (`domain/reports/ccts/fromEngagement.ts`, `GET /api/reports?kind=ccts`): built
  from the records; missing records are shown as missing.
- Pages: Testing and Communications; the Plan page gains the team, readiness and sampling plan;
  the Sign-off page gains the statement versions and the CCTS report link.

## Consequences

- A CCTS engagement now needs more on record before it can be signed: team, statement with
  source, plan parts, tests, team notice, completed visit. `scripts/e2e-ccts.mjs` walks the full
  path.
- The assessment hash adds projected errors, evidence gaps and control deviations only when there
  are any, so existing opinions without sampling keep their hash.
- The bulk-accept sample rate (5.4 in `data-flow.md`) is unchanged and remains a control on
  VerifyStack's own extraction review, not the sampling plan.
- Sample sizes (10/20/40% by combined risk, at least 3) and the ratio estimate are product policy,
  logged in the regulatory register. BEE may prescribe otherwise.

## Not done here

Criteria checks (eligibility, target from the notified schedule, MP approval, boundary changes),
the independent review checklist, facts discovered after issue, prior-year comparison, CCTS meter
calibration rule, unresolved disagreements in the report, and a judgements index. See the
alignment document, section 5, items 9 to 14.
