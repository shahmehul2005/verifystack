# 0028. Engagement terms, one finding classification, and an opinion bound to its assessment

- Status: Proposed
- Date: 2026-11-28

## Context

The ISO 14064-3:2019 gap analysis (`docs/product/iso-14064-3-gap-analysis.md`) found that the product
could not say what an engagement is (no level of assurance, criteria, scope or materiality), that
three finding producers used different severities with no notion of misstatement, that nothing
compared the recalculation with the entity's reported statement, and that sign-off attested free
text rather than an opinion.

## Decision

- **Engagement terms** (`domain/engagements/terms.ts`, table `engagement_terms`): type, level of
  assurance, objectives, criteria, scope, materiality, responsible party, intended users. Versioned
  and immutable. The programme's fixed terms are blockers, not defaults: CCTS requires verification,
  reasonable assurance, materiality no looser than 2%, CO2 in scope.
- **Finding classification** (`domain/findings/classify.ts`, columns on `findings`): kind
  (misstatement, non-conformity, scope limitation, observation), request (CL, CAR, FAR), category
  (direct, indirect, output). Every rule id has a default; a verifier's choice overrides it and is
  audited. A signed tCO2e magnitude is "reported minus best estimate".
- **The reported statement** is stored as declared values at `statement.*` (superseded by
  `reported_statements` versions, ADR 0029). It is compared with the
  run and never enters a calculation.
- **Materiality** (`domain/materiality/assess.ts`): two tests against the agreed threshold, the
  recalculation difference and the aggregate of open misstatements, each on its own (they overlap,
  so they are not added). Signed items net within a category; unsigned items only add; nothing nets
  across direct and indirect. The total is always tested (CCTS 6(12)). The default basis,
  `per_category`, also tests direct and indirect each against the same percentage of that
  category, so offsetting errors cannot pass because the total matches. `total` tests the total
  only and stays available.
- **Opinion** (`domain/opinion/opinion.ts`, table `opinions`): unmodified, modified, adverse,
  disclaimer. Code works out which the record allows and suggests one; the lead verifier chooses,
  writes reasons, and the opinion stores a hash of the assessment. A change makes it stale.
- **CCTS sign-off** needs complete terms and a current opinion. The signature stores the opinion's
  id and hash, and the opinion joins the report fingerprint.

## Consequences

- CCTS engagements cannot be signed until terms and an opinion are recorded. That is the intent.
- ADEETIE flows are unchanged: terms and opinion are not required, and the fingerprint is the same.
- Migration 0031 is additive. Until it is applied, the conclusion section and CCTS sign-off fail
  loudly with a message naming the migration.
- Not done: extrapolating sample errors, a risk assessment by assertion, the evidence-gathering
  plan, the engagement team, wiring the CCTS report template, the review checklist, reopening after
  sign-off. The rule `MT001` still runs; its kind is "observation" and the new assessment supersedes it.
