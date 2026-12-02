# VerifyStack against ISO 14064-3:2019: gap analysis

Status: 2026-11-28. Items 1 to 4 of section 4 are built (ADR 0028, migration 0031); the rest is open. Memory of the standard:
`.kiro/steering/iso-14064-3-verification.md`. The workflow-ordered follow-up, read against the
2006 text and the as-built data-flow diagrams, is
[`iso-14064-3-workflow-alignment.md`](iso-14064-3-workflow-alignment.md); its section 5 supersedes
items 5 to 10 below.

## Basis and limits

ISO 14064-3 is paywalled. Clause numbers come from ISO's official preview (table of contents,
scope, terms). Requirement detail comes from two programmes that restate the standard clause by
clause: The Climate Registry's General Verification Protocol 3.0 draft (2023) and the International
Carbon Registry's V&V specification v1.0. A purchased copy should confirm each sub-clause before
any is cited in product text. The CCTS Detailed Procedure (published, 53 pages) is the programme
layer; where it is stricter (reasonable assurance, 2% materiality, mandatory site visit) it governs.

Rating: **Met** (the product enforces it), **Partial** (some of it, or recorded without being
enforced), **Gap** (absent).

## 1. The biggest gaps, in one paragraph

VerifyStack is strong at evidence (hashed documents, provenance on every fact, reproducible runs,
maker-checker sign-off) and has the start of a plan, a review and a findings flow. It is weak
where ISO 14064-3 puts most of its words: **what the engagement is** (no level of assurance,
objectives, criteria, scope, intended user or materiality on the engagement), **how risk drives the
work** (six free-text risk ratings, no inherent/control/detection split, no per-source assertions,
no evidence-gathering plan), **what a misstatement is** (three finding producers with different
severities, no misstatement or non-conformity type, no aggregation across producers, no
extrapolation from samples), and **what the verifier concludes** (no opinion type, no report with
the required contents, nothing after sign-off). The engine also recalculates emissions without
ever comparing them with the **responsible party's GHG statement**, which is what an opinion is
about.

## 2. Clause by clause

### Clause 4: Principles

| Principle | VerifyStack | Rating |
| --------- | ----------- | ------ |
| Impartiality | Engagement acceptance declaration (5.5.8-5.5.10 of the ACVA procedure); maker-checker; reviewer independence check | Partial: per engagement only; no firm-level impartiality register, no threat review across engagements |
| Evidence-based approach | Provenance required on every fact; runs refuse facts without it | Met |
| Fair presentation | Report stub carries no findings or opinion | Gap |
| Documentation | Append-only facts, runs, sign-offs, audit events; hash chain | Partial: no working-paper index, no link from an opinion to the evidence that supports it |
| Conservativeness | Unverified factors flagged; no silent defaults | Partial: no rule for choosing the conservative value when evidence conflicts |

### Clause 5.1: Pre-engagement

| Requirement | VerifyStack | Rating |
| ----------- | ----------- | ------ |
| 5.1.2 Type of engagement (verification, validation, AUP, mixed) | Implied by scheme; not recorded | Gap |
| 5.1.3 Level of assurance | Not recorded. CCTS requires reasonable (6(3)); nothing in the plan or report says so | Gap |
| 5.1.4 Objectives | Not recorded | Gap |
| 5.1.5 Criteria | Pack id stands in for criteria; no list of criteria documents and versions | Partial |
| 5.1.6 Scope (boundary, sources, GHGs, period) | Compliance year and pack; boundary and GHGs not recorded | Partial |
| 5.1.7 Materiality (quantitative and qualitative) | `CCTS_MATERIALITY_PCT = 2` constant; desk review uses it; no qualitative materiality; not agreed or recorded per engagement | Partial |
| Responsible party, intended user, client | Client name only | Gap |
| Contract and acceptance | Acceptance declaration with contract reference and review justification | Met (CCTS) |

### Clause 5.2: Team selection

| Requirement | VerifyStack | Rating |
| ----------- | ----------- | ------ |
| Competent team, team leader, documented | Firm roles (`capabilities.ts`); no per-engagement team, no competence record, no sector expert | Gap |
| Independent reviewer competence | Reviewer role and independence check; competence not recorded | Partial |

### Clause 5.3: Activities and techniques

| Technique | VerifyStack | Rating |
| --------- | ----------- | ------ |
| Recalculation | GEI and SEC engines, golden tests | Met |
| Retracing (statement to source) | Facts carry page, cell or range; desk review ties pro forma cells to evidence | Met for facts; Partial for the statement |
| Tracing (source to statement, finds omissions) | Desk review `engine_coverage`, `source_profile`, unmapped pro forma inputs | Partial |
| Analytical testing (expectation, investigate fluctuations) | Plausibility bands (CV002), digit screens; no year-on-year or intensity expectation | Partial |
| Control testing (operating effectiveness, deviations) | None; the monitoring plan is a document, not tested | Gap |
| Estimate testing | None | Gap |
| Sampling (documented, risk based, dynamic, extrapolated) | Firm sample rates 0.1/0.2/0.4 by risk, deterministic selection for bulk accept; no sampling plan, no extrapolation of sample errors | Partial |
| Observation, inquiry | Fieldwork observations; issue responses | Partial: interviews not recorded as such |

### Clause 5.4: Specific requirements

| Requirement | VerifyStack | Rating |
| ----------- | ----------- | ------ |
| 5.4.1 Communication of clarifications, misstatements, non-conformities; assess every change | Issue lifecycle with signed response links (ADR 0018) | Partial: no CL/CAR/FAR type; changes made after a response are not linked to the finding or re-assessed |
| 5.4.2 Sufficiency of evidence | Desk resolution `scope_limitation`; coverage checks | Partial: no evidence sufficiency judgement per material source |
| 5.4.3 Intentional misstatement | Nothing | Gap |
| 5.4.4 Documented information, retention | Append-only records; purge has no 3-year guard (register) | Partial |
| 5.4.5 Process for completing | Status machine `setup → … → submitted`; ends at submitted | Partial |

### Clause 6.1: Planning

| Requirement | VerifyStack | Rating |
| ----------- | ----------- | ------ |
| 6.1.1 Strategic analysis (sector, operations, sources and shares, prior period, controls, prior verifications) | None recorded; triage counts disagreements | Gap |
| 6.1.2 Risk assessment: inherent, control, detection | Six free-text factors rated low/medium/high; one overall rating | Partial: risk types not separated |
| 6.1.2 Per material source: occurrence, completeness, accuracy, cut-off, classification | None | Gap |
| 6.1.2 Likelihood of intentional misstatement, omitted sources, aggregation of small errors | None | Gap |
| 6.1.3 Evidence-gathering activities per risk; tests for every material source | Evidence slots per pack (fixed, not risk driven) | Partial |
| 6.1.3 Information system and controls | Monitoring plan slot only | Gap |
| 6.1.3 Data aggregation process | Desk review ties pro forma to evidence | Partial |
| 6.1.4 Site visits: risk-based selection, documented rationale | Visits planned; CCTS visit now mandatory | Partial: no site selection rationale, no link from risk to what is checked on site |
| 6.1.5 Verification plan (scope, objectives, criteria, LoA, materiality, team, schedule) | Versioned plan holds risk, sample rate, visits, notes | Partial: most required contents missing |
| 6.1.6 Evidence-gathering plan (not shared with the entity) | None | Gap |
| 6.1.7 Lead verifier approves plans and every amendment | Plan approval by lead (`plan.manage`); versions immutable | Partial: amendments not reasoned or tied to new risks |

### Clause 6.2: Execution

| Requirement | VerifyStack | Rating |
| ----------- | ----------- | ------ |
| Conduct per plan | Nothing checks that planned activities were done | Gap |
| Requests and findings communicated as soon as practicable | Issue links with ageing | Met |
| Assess changes made by the entity | Re-run marks a desk check `resolved` | Partial |

### Clause 6.3: Completion

| Requirement | VerifyStack | Rating |
| ----------- | ----------- | ------ |
| 6.3.1 Evaluate changes in risk and materiality during the engagement | None | Gap |
| 6.3.1 Sufficiency and appropriateness of evidence | None at completion | Gap |
| 6.3.1 Material misstatements: verifier estimate vs reported statement, per category, aggregated, extrapolated | MT001 sums stock-balance mass differences as a % of activity mass; desk review sums one workbook remainder; neither compares the run with the entity's reported total, neither aggregates across producers, neither nets or extrapolates | Gap |
| 6.3.1 Conformity with criteria | Pack rules | Partial |
| 6.3.1 Changes from prior periods | None (no baseline or prior-year record) | Gap |
| 6.3.2 Conclusion and draft opinion | None; sign-off attests a free-text statement and a report hash | Gap |
| 6.3.3 Verification report with required contents | `VerificationReport.tsx` is a one-page stub; `CctsVerificationReport.tsx` exists but is not wired to engagements | Gap |

### Clause 8: Independent review

| Requirement | VerifyStack | Rating |
| ----------- | ----------- | ------ |
| Reviewer not on the team | `assertReviewerIndependent`, maker-checker | Met |
| Before the opinion is issued | Review blocks sign-off when required | Met |
| Evaluates competence, design, completion, significant decisions, evidence, opinion | One decision and a comment, bound to a snapshot hash | Partial: no checklist of what was reviewed |
| Team answers the reviewer's concerns; results documented | `changes_requested` blocks; no link from a concern to its resolution | Partial |

### Clause 9: Issuance of opinion

| Requirement | VerifyStack | Rating |
| ----------- | ----------- | ------ |
| 9.2 Types: unmodified, modified, adverse, disclaimer | None | Gap |
| Positive only when material concerns are resolved | Open `block` findings stop sign-off | Partial: blocks are rule severities, not materiality judgements |
| Reasons for modified, adverse or disclaimer | None | Gap |
| 9.3 Contents (party, statement, period, responsibilities, criteria, LoA, conformity declaration, conclusion, date, signatures) | Sign-off stores name, role, report hash, free text | Gap |
| Limited assurance negative wording (Annex A) | Not applicable to CCTS; no LoA field | Gap |

### Clause 10: Facts discovered after

| Requirement | VerifyStack | Rating |
| ----------- | ----------- | ------ |
| Record new information after the opinion, communicate, correct and re-verify | `submitted` is terminal; no reopen, supersede or addendum | Gap |

## 3. How the gaps show up in the PAT example

Restating a real cement plant's PAT audit (`pdfs/cement-pat-mv-ccts-format-report.pdf`, local only) needed
things the app cannot yet hold, so the script computed them outside the app:

- the opinion ("none can be issued") and its reasons;
- the finding types (scope limitation, non-conformity, misstatement, observation);
- misstatement magnitudes as the change in the total if the conflicting table were right, summed
  against 2%;
- team roles against required qualifications;
- the plan elements a CCTS plan needs.

Each of those is a gap in sections 2.5.1, 2.5.2, 2.6.3, 2.9 above.

## 4. Proposed order of work

| # | Change | Closes | Size |
| - | ------ | ------ | ---- |
| 1 | **Engagement terms**: level of assurance (reasonable for CCTS, fixed), objectives, criteria list with versions, scope (boundary, GHGs, period), materiality (quantitative from the pack, qualitative notes), responsible party, intended users. Versioned like the plan. | 5.1 | Migration + form |
| 2 | **One finding model**: kind (misstatement, non-conformity, scope limitation, observation), request type (CL, CAR, FAR), direction and tCO2e magnitude, category (direct, indirect), corrected flag, source (rule, desk, manual). Rules and desk review write into it. | 5.4.1, 6.3.1 | Migration + refactor of two producers; ADR |
| 3 | **Reported statement and materiality**: store the entity's reported totals (E2 / pro forma), compare with the run per category, aggregate uncorrected misstatements from every producer, net within a category, extrapolate sample errors, test against the engagement threshold. Replaces MT001's mass ratio. | 6.3.1, 5.1.7 | Domain module + tests |
| 4 | **Opinion**: type, reasons, conclusion; derived suggestions from materiality and open scope limitations, chosen by the lead, reviewed by the independent reviewer; sign-off attests the opinion, not free text. | 6.3.2, 9 | Migration + UI; ADR |
| 5 | **Risk assessment**: inherent, control and detection per material source with the five assertions; strategic analysis fields; drives the sample rate and an evidence-gathering plan (planned procedure per source, done or not, linked to evidence). | 6.1.1-6.1.3, 6.1.6, 6.2 | Larger; extends plan |
| 6 | **Team**: per-engagement roles with competence records (CCTS: AEA, ISO 14064 LV certificate, sector expert); team-of-4 check. | 5.2 | Migration + form |
| 7 | **Report**: wire `CctsVerificationReport.tsx` to engagements, fed from items 1-6. | 6.3.3, 9.3 | UI |
| 8 | **Independent review checklist**: the clause 8 items, each answered, concerns linked to resolutions. | 8 | Small |
| 9 | **After the opinion**: reopen with reason, addendum or superseding opinion, notification record. | 10 | Status machine change; ADR |
| 10 | **Intentional misstatement and retention**: a flag that records suspicion and notification; 3-year purge guard. | 5.4.3, 5.4.4 | Small |

Items 1 to 4 make the product able to state a conclusion an auditor could defend; they depend on
each other in that order. Items 5 and 6 make the planning defensible. Control and estimate testing
can follow once the monitoring plan is read as data.

## 5. Open items

- Buy ISO 14064-3:2019 (and ISO 14065:2020) so sub-clauses can be confirmed.
- Confirm CCTS's names for finding types and requests with an ACVA (the procedure says
  misstatement, non-conformity, scope limitation; CL/CAR/FAR are programme practice).
- Whether CCTS materiality is assessed on the total or separately on direct and indirect emissions
  (the procedure says "total reported emissions"; TCR assesses them separately).
