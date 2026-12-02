# VerifyStack against the ISO 14064-3 verification workflow

Status: 2026-12-02. Items 1 to 8 of section 5 are built under ADR 0029 (CCTS first, ISO where
silent; migration 0032). Items 9 to 14 and the later list are open. Companion to the as-built diagrams in
[`../architecture/data-flow.md`](../architecture/data-flow.md) (process numbers such as 2.4 or 9.0
refer to them) and to the clause-by-clause analysis against the 2019 edition in
[`iso-14064-3-gap-analysis.md`](iso-14064-3-gap-analysis.md). That analysis drove ADR 0028
(terms, classification, materiality, opinion). This one follows the order an auditor works in.

## 1. Source

- **Text read**: IS/ISO 14064-3:2006, the Bureau of Indian Standards adoption (December 2009) of
  ISO 14064-3:2006, identical to it. The copy we hold skips the pages from 4.5(c) to the end of
  4.9; Annex A covers the same topics (A.2.5 to A.2.9) and was read in full.
- **Edition**: ISO lists the 2006 edition as withdrawn and revised by ISO 14064-3:2019
  ([iso.org/standard/38700](https://www.iso.org/standard/38700.html)). The ACVA accreditation
  procedure requires ISO 14065:2020, which is written against the 2019 edition. So 2019 is the
  edition to conform to. The 2006 text is still the clearest statement of the workflow and its
  Annex A is practical guidance an assessor will recognise. Where 2019 is stricter, it governs,
  and the CCTS Detailed Procedure (published, 53 pages) governs over both (2006 clause 1, Note).
- What 2019 adds to the 2006 workflow: engagement types (including agreed-upon procedures), a
  strategic analysis, a separate evidence-gathering plan, a normative independent review (2006
  has only an internal peer reviewer as best practice, A.2.2.5), and four named opinion types
  (2006 has qualified, adverse and "unable to obtain sufficient evidence").
- This document paraphrases the standard and cites clause numbers. It does not reproduce it.

## 2. The workflow in one table

ISO 14064-3:2006 Figure 2 runs: agreement (4.3), approach and plans (4.4), assessment of the
information system and controls (4.5) alongside assessment of the data (4.6), assessment
against criteria (4.7), evaluation of the assertion (4.8), statement (4.9), with records (4.10)
kept throughout and facts discovered after (4.11) at the end.

| ISO step | VerifyStack process today | State |
| -------- | ------------------------- | ----- |
| 4.1 Verifier: competence, independence, conflicts, ethics | 1.3 acceptance declaration; 1.6 firm roles; 10.3 maker-checker | Partial: no engagement team, no competence record |
| 4.3 Agreement: assurance, objectives, criteria, scope, materiality | 1.4 engagement terms (ADR 0028) | Met, with gaps in scope detail |
| 4.4.1 Review of the GHG information; inherent, control and detection risk | 2.1-2.3 risk factors, one overall rating | Partial |
| 4.4.2 Verification plan, communicated to client and responsible party | 2.5 plan versions | Partial: contents thin, never sent to the entity |
| 4.4.3 Sampling plan | 2.4 sample rate, used only for bulk accept in 5.4 | Gap: samples our extraction review, not the entity's data |
| 4.5 Information system and controls | Monitoring plan is a document in a slot | Gap |
| 4.6 GHG data and information | 3.0-7.0: provenance, recalculation, desk-review checks, fieldwork | Met for vouching and recomputation; Partial elsewhere |
| 4.7 Against the criteria | 6.6 pack rules; 1.4 terms | Partial: target typed by hand, no eligibility, MP approval or boundary-change check |
| 4.8 Evaluation of the assertion | 9.0 materiality and opinion | Partial: no initial-vs-final statement, no sample extrapolation, no evidence sufficiency judgement |
| 4.9 Statement | 10.4 signature; 10.5 report stub | Gap: report not wired, no draft to the entity |
| 4.10 Records | D13 audit log, append-only stores, package, desk binder | Partial: no communication records or judgement rationale index |
| 4.11 Facts discovered after | None; `submitted` is terminal | Gap |
| A.2.2.5 Peer or independent reviewer from the start | 10.1 at the end only | Partial |

The pattern: VerifyStack is strong on the middle of the workflow (4.6, evidence and arithmetic)
and on the end gates. It is weakest where an auditor decides how to look (4.4, 4.5) and where
the verifier talks to the entity and puts its conclusion in writing (4.4.2 communication, 4.9,
4.10 communication records).

## 3. Step by step: what is missing and what to change

### 4.1 and A.2.2: the verifier and the team

ISO expects a team leader, team members whose combined knowledge covers the areas in A.2.2.3
(the programme's legal rules, the sector's processes, the quantification methods, data auditing
and sampling, risk assessment), experts evaluated for competence and independence and directed
by the leader (A.2.2.4), and a peer reviewer appointed when the team leader is (A.2.2.5). The
CCTS accreditation procedure makes this concrete: a lead verifier, verifiers and a sector expert
with named qualifications, a team of at least four, and an independent reviewer off the team.

VerifyStack has firm-wide roles only. Anyone with `lead_verifier` can run any engagement.

**Change**: an engagement team record (versioned): leader, members, sector expert, independent
reviewer, external experts with their written agreement. Each person carries a competence record
(AEA or CEA, ISO 14064 lead verifier certificate, sector experience) with expiry. Checks: team of
four, reviewer not on the team, sector expert for the pack's sector, certificates in date. The
team is named before planning (CCTS 6(7) sends it to the entity before work starts). Capabilities
on an engagement then come from team membership, not only firm role.

### 4.3 and A.2.3: agreement

Built in ADR 0028. Remaining:

- **Client and responsible party** are one free-text field. ISO separates the client (who
  engages), the responsible party (who makes the assertion) and intended users (2.24-2.27).
- **Scope detail** (A.2.3.7): facilities and their boundaries, sources and sinks, the relative
  size in CO2e, the frequency of verification, and when the statement is due. The terms hold a
  boundary sentence and a GHG list.
- **Disaggregated materiality** (A.2.3.8): ISO's example sets thresholds at organisation,
  facility and source level, and notes that small errors within one level can add up past the
  threshold. We test the total and the two categories. A source-level threshold is not modelled.
- **Assistance with compilation breaks independence** (A.2.3.2). The product must never become
  the tool that writes the entity's statement. Today the verifier types the reported statement
  (9.1) with no link to the entity's document, so nothing shows it was not copied from our run.

**Change**: split client, responsible party and intended users; add facilities, sources with
expected share, verification frequency and due date to the terms; record the statement with
provenance to the entity's E2 form or GHG emissions report (a fact-like record pointing at the
page), and refuse a statement figure that has no such source.

### 4.4.1 and A.2.4.1: review of the GHG information, risk

ISO wants a review before planning that judges the nature, scale and complexity of the work, the
confidence in and completeness of the entity's information, and the entity's eligibility for the
programme. If the information is not enough for that review, the verifier does not proceed. It
then wants risk assessed in three parts: inherent risk, control risk and detection risk, with
their inverse relationship setting the extent of testing.

VerifyStack rates six free-text factors and takes the highest. There is no readiness check,
no split into the three risks, and no per-source view.

**Change**:

1. A **readiness gate** before plan approval: the GHG emissions report, the pro forma, the
   approved monitoring plan and the SOPs (CCTS 6(5)) are in their slots, and the reported
   statement is recorded. Until then the plan can be drafted but not approved.
2. A **risk assessment per source stream** (from the pack's streams): expected share of
   emissions, inherent risk (complexity, manual transfer, estimation), control risk (from 4.5
   below) and the resulting detection risk the verifier can accept. Overall risk and the sample
   size per source follow from these, in code, with the verifier's reasons recorded.

### 4.4.2 and A.2.4.5: verification plan

ISO's minimum is assurance, objectives, criteria, scope, materiality, and activities with a
schedule. The plan is revised as the work goes on and sent to the client and the responsible
party; an opening meeting is the usual way (A.2.4.5.4). CCTS 6(8) lists the plan's parts:
objectives and scope, activities and schedule, team, data to review, data sampling plan, risk
management plan, data control sampling and testing plan, interview plan.

VerifyStack's plan holds risk ratings, a sample rate, site visits and notes. Assurance,
objectives, criteria, scope and materiality now live in the terms, not the plan. There is no
schedule of activities, no interview plan, and nothing is sent to the entity.

**Change**: the plan references the terms version it was made under and adds the activities
(per source: procedure, who, when), the interview plan and the schedule. A plan version can be
issued to the entity as a PDF, and the issue is recorded. Revisions carry a reason and the new
risk or finding that caused them (A.2.4.5.2 g). Opening and closing meetings are recorded (see
4.10).

### 4.4.3 and A.2.4.6: sampling plan

This is the largest conceptual gap. In ISO the sampling plan decides **which of the entity's
records the verifier tests**: risk-based (Figure A.2: understand the organisation, find key
reporting risks, understand the controls, find residual risk, sample the residual risk), drawn
by source, GHG, facility or process, amended when new risks appear, and an input to the plan.

VerifyStack's sample rate decides how many of **our own extraction proposals** a verifier looks
at before bulk-accepting the rest (5.4). That is a quality control on VerifyStack, not a sample
of the entity's data. A PAT auditor's "15 samples traced to primary source" has no home today.

**Change**: a sampling plan per source stream: the population (for example 365 daily production
entries, 12 monthly coal receipts, 48 weighbridge slips), the sample size from risk and
materiality, the selection method (random with a stored seed, or judgemental with a reason), the
items chosen, the test applied to each, and the result. Errors found in the sample are projected
to the population and fed into 9.3 as misstatements. The bulk-accept sample stays, under a
different name, as an internal control.

### 4.5 and A.2.5: information system and controls

ISO lists what to review: how boundaries, sources and methods were chosen, the processes for
collecting and reporting data, calibration of monitoring equipment, how deficiencies are found
and corrected, access to records, retention, and information security (A.2.5.1). It lists the
error-checking routines to look for, as input, transformation and output controls (A.2.5.2,
Table A.1: record counts, missing-data tests, reasonableness limits, cross-checks, file and
master-file controls). CCTS 5(20) requires quarterly and yearly data reports, segregation of
duties and control activities, and 6(10)(i) asks the verifier to assess the IT and data flow and
its controls.

VerifyStack does not record a controls assessment. The monitoring plan is a file in a slot; the
`management_controls` risk factor is one rating with free text.

**Change**: a controls register per engagement, prefilled from the pack and the monitoring plan
template (meters and their calibration, labs and NABL status, SOPs, data owners, the four-eye
checks). For each control: description, test performed (walkthrough, inspection, re-performance),
result, and deviations. Deviations raise a non-conformity and raise control risk in 4.4.1,
which increases the sample in 4.4.3. This is also where the monitoring plan stops being a PDF
and becomes data (see `.kiro/steering/ccts-monitoring-plan-template.md`).

### 4.6 and A.2.6: GHG data and information

This is VerifyStack's strongest area. Against A.2.6:

| ISO item | VerifyStack | State |
| -------- | ----------- | ----- |
| Vouching: trace reported figures to source (A.2.6.2.2 a) | Every fact carries page box, cell, range or observation | Met |
| Recomputation (b) | Pure engine, hash-chained runs, golden tests | Met |
| Retracing: find omissions (c) | Desk review coverage checks `cov_*`, `engine_coverage`, `source_profile` | Partial: no check that every source in the monitoring plan appears |
| Confirmation from third parties (d) | None | Gap |
| Physical evidence | Site observations with photos (4.7) | Partial: not tied to planned checks |
| Documentary evidence | Evidence store, slots | Met |
| Testimonial evidence (interviews) | Issue responses only | Gap: interviews are not recorded |
| Cross-check within a process | Stock balance, GCV vs NABL, calcination stoichiometry, grid tie | Met for cement |
| Cross-check within the organisation (prior year, other plants) | None | Gap |
| Cross-check within the sector and internationally | None (ECM gap is ADEETIE only) | Gap |
| Calibration and maintenance of meters (A.2.6.1 h) | ADEETIE rule AD-CAL001 | Gap for CCTS |
| Uncertainty (A.2.6.1 f, g) | None | Gap |
| Start-up, shutdown, emergencies (A.2.6.2.4) | None | Gap |
| Table A.2 information per category (fuel type and quantity, oxidation factor, GWPs, lab methods, kWh and T&D losses) | Pack bindings cover quantity, NCV and factors | Partial |

**Change**: record a test per sampled item (from 4.4.3) with its type (vouching, retracing,
recomputation, confirmation, observation, inquiry); add an interview record (who, role, date,
topic, what was said, linked documents); add a prior-year comparison from the baseline year and
the previous compliance year with an expected range and a required explanation outside it; add a
CCTS calibration check against the monitoring plan's meter list; add an operating-conditions
question per source (shutdowns, start-ups, trials) in the plan.

### 4.7 and A.2.7: against the criteria

ISO asks whether the entity is eligible, used approved methods, met its targets, reported
completely and transparently, and justified any boundary change since the last period.

VerifyStack checks methods through pack rules. It does not check the rest:

- The **GEI target** is a number typed when the engagement is created. It should come from the
  notified schedule of the GEI Target Rules 2025 (registration number, baseline output, baseline
  GEI, two annual targets), with its source.
- **Eligibility**: the entity's registration number and presence in the notified schedule.
- **Monitoring plan approval**: the version BEE approved, against the version the entity
  followed.
- **Boundary changes** since the baseline, which need BEE approval (CCTS 5(1)).

**Change**: a criteria checklist per engagement with these items, each with evidence, and the
target taken from a reference table of the notified schedule rather than typed.

### 4.8 and A.2.8: evaluation of the assertion

Built in ADR 0028: the statement against the recalculation, open misstatements netted within a
category, the threshold on the total and each category, and an opinion bound to the assessment.
Remaining:

- **Initial and final statement**. CCTS 6(14)(ii) asks for the reasons for differences between
  the entity's initial and final data, and ISO A.2.10.3(o) asks for the reasons when the client
  changes its assertion. `declared_values` is an upsert, so a revised figure overwrites the first
  one. The statement needs versions (initial submission, each revision) with the finding that
  caused each change.
- **Projected sample errors** from 4.4.3 are not added to the misstatements.
- **Sufficiency of evidence** per material source is not judged anywhere; an unsampled or
  untested material source should stop an unmodified opinion.
- **Changes in risk during the engagement** are not compared with the plan.

### 4.9 and A.2.9: the statement

ISO lists the statement's contents (A.2.9.1.1): the responsible party and client, a statement
that the work followed ISO 14064-3, the assertion verified, the responsibilities of each side,
the criteria and scope, a description of the work done, the conclusion with the level of
assurance and any qualification, the date, the verifier's details and an authorised signature.
A qualification goes in its own paragraph between scope and opinion, with reasons and the effect
on the assertion where it can be determined (A.2.9.2.4). A **draft goes to the responsible party
for factual review** before the final is released (A.2.9.1.3). CCTS 6(16) sets the report's
contents and 6(17) has the entity correct material issues before the report.

VerifyStack signs an opinion and a free-text statement. The report it renders is a one-page stub.
`CctsVerificationReport.tsx` exists but only the offline script uses it.

**Change**: wire the CCTS report to the engagement (terms, team, plan, sampling and tests,
findings with magnitudes, materiality, opinion with qualification paragraph). Add a draft stage:
the draft report is issued to the entity through the response-link mechanism, its factual
comments are recorded, and only then can the final be signed. Form B (CCTS 6(20)) is generated
from the same record.

### 4.10 and A.2.10: records

ISO expects three kinds of records: background (the assertion, process flow diagram, mass and
energy balance, contracts), process (plan and its changes, sampling plan with reasons, risk and
materiality analysis, ratio and trend analysis, who did each activity and when, the reasoning on
every significant judgement) and communication (written and verbal communications with the
client, non-conformities and their corrective actions, the statement).

VerifyStack's audit log records who did what and when, and every decision is append-only. Gaps:

- No **communication record**: opening and closing meetings, interviews, calls and emails with
  the entity (CCTS 6(16)(iii) wants a record of interactions in the report).
- No index of **significant judgements** with their reasoning.
- No **process flow diagram or mass and energy balance** slot in the background record.
- Retention: CCTS keeps records three years from completion; purge has no guard (register).

**Change**: a communications log (meeting, interview, call, email; attendees; minutes; linked
findings and documents), a judgements index that collects every decision carrying a reason
(overrides, waivers, classifications, opinion), background slots for the process flow diagram and
balances, and a purge guard for three years after sign-off.

### 4.11: facts discovered after

ISO asks the verifier to consider action when facts that could materially affect the statement
emerge after it is issued. `submitted` is terminal.

**Change**: a post-issue record: a new fact with its source, an assessment of its effect against
materiality, and an outcome (no effect, addendum, withdrawn and reissued opinion), with
notification to the entity and to BEE recorded. Reissuing opens a new pass; it does not edit the
signed one.

### Principles (clause 3)

- **Fair presentation** (3.4) asks the verifier to report significant obstacles and unresolved
  disagreements between verifiers, the responsible party and the client. Nothing records a
  disagreement that stayed unresolved; the report should list them.
- **Independence** (3.2) is covered per engagement by the acceptance declaration. A firm-level
  register of advisory work for each entity would let the acceptance check be automatic
  (accreditation 5.5.9).

## 4. Target workflow, Level 1

The same stores as `data-flow.md`, with new or changed processes marked **[new]** or
**[changed]**. Order follows ISO Figure 2.

```mermaid
flowchart TB
    VT["Verification team"]
    IR["Independent reviewer"]
    EN["Obligated entity"]

    A1("A1 Agreement<br/>terms, acceptance, team and competence [changed]")
    A2("A2 Readiness review [new]<br/>assertion, pro forma, approved MP, SOPs present")
    A3("A3 Risk assessment per source [changed]<br/>inherent, control, detection")
    A4("A4 Plans [changed]<br/>verification plan, sampling plan per source,<br/>issued to the entity")
    A5a("A5a Controls assessment [new]<br/>controls register, tests, deviations")
    A5b("A5b Data assessment [changed]<br/>intake, extraction, facts, recalculation,<br/>desk review, sampled tests, interviews, site visit")
    A6("A6 Criteria checks [new]<br/>eligibility, notified target, MP approval, boundary")
    A7("A7 Evaluation<br/>statement versions, materiality incl. projected errors,<br/>evidence sufficiency, opinion [changed]")
    A8("A8 Independent review<br/>checklist, concerns linked to resolutions [changed]")
    A9("A9 Statement [changed]<br/>draft to entity, factual comments, final report, Form B, sign-off")
    A10("A10 After issue [new]<br/>new facts, effect, addendum or reissue")

    R[("Records<br/>audit log, communications log [new], judgements index [new]")]

    VT --> A1 --> A2 --> A3 --> A4
    A4 --> A5a
    A4 --> A5b
    A5a -->|"control risk"| A3
    A5b -->|"new risks, sample changes"| A4
    A5a --> A6
    A5b --> A6
    A6 --> A7 --> A8 --> A9 --> A10
    IR -.->|"appointed at A1, reviews from A4"| A8
    A4 -->|"plan, team"| EN
    A5b <-->|"requests, answers, interviews"| EN
    A9 <-->|"draft and factual comments"| EN
    A1 & A2 & A3 & A4 & A5a & A5b & A6 & A7 & A8 & A9 & A10 -.-> R
```

## 5. What to build, in order

The first group is what an ACVA needs to run a real CCTS engagement in VerifyStack and defend it
to a BEE witness audit. Each item names the CCTS clause that makes it mandatory, where there is
one.

| # | Change | ISO | CCTS | Size |
| - | ------ | --- | ---- | ---- |
| 1 | Engagement team with competence records; team of four; reviewer appointed at the start | 4.1, A.2.2 | 6(7), accreditation 4.3, 5.4 | Migration, form, capability change |
| 2 | Reported statement with provenance to the entity's document, versioned initial to final with reasons | A.2.3.2, A.2.10.3 o | 6(14)(ii), 6(16)(iii) | Migration, change to 9.1 |
| 3 | Risk per source stream (inherent, control, detection) and a readiness gate | 4.4.1 | 6(5), 6(6) | Extends the plan |
| 4 | Sampling plan per source: population, size, selection, tests, results, projection into materiality | 4.4.3, A.2.4.6, A.2.6.2 | 6(8) data sampling plan, 6(10) | Largest; new tables and UI |
| 5 | Controls register with tests and deviations, fed by the monitoring plan | 4.5, A.2.5 | 5(20), 6(8) control testing plan, 6(10)(i) | New tables and UI |
| 6 | Plan contents (activities, schedule, interview plan) and issue to the entity | 4.4.2 | 6(8) | Extends the plan |
| 7 | Communications log (meetings, interviews, calls) and judgements index | 4.10, A.2.10.4 | 6(8) interview plan, 6(9), 6(16)(iii) | Small |
| 8 | CCTS report wired to the engagement; draft to the entity; Form B | 4.9, A.2.9 | 6(16), 6(17), 6(20) | UI on existing template |

Second group, needed soon after:

| # | Change | ISO | CCTS | Size |
| - | ------ | --- | ---- | ---- |
| 9 | Criteria checks: eligibility, target from the notified schedule, MP approval, boundary changes | 4.7, A.2.7 | 5(1), GEI Target Rules 2025 | Reference table and checklist |
| 10 | Independent review checklist, concerns linked to resolutions | A.2.2.5 (2019 clause 8) | 6(15) | Small |
| 11 | Facts discovered after: post-issue record, addendum or reissue | 4.11 | — | Status machine; ADR |
| 12 | Prior-year and baseline comparison with expected range | A.2.6.3 | 6(10) analytical procedures | Small |
| 13 | CCTS meter calibration check against the monitoring plan | A.2.6.1 h | 5(6) | Pack rule |
| 14 | Unresolved disagreements and obstacles listed in the report | 3.4 | 6(16) | Small |

Later: uncertainty assessment, operating conditions (start-up, shutdown), third-party
confirmations, sector and international cross-checks, source-level materiality, intentional
misstatement flag, three-year purge guard.

Items 2 and 4 change existing behaviour (the statement upsert and the meaning of the sample
rate). Both need an ADR. Item 1 changes who can act on an engagement and needs an ADR and a
capability review, since AGENTS.md rule 4 forbids widening a capability to make a page work.

## 6. Open questions

- Which edition does BEE expect ACVAs to follow? The accreditation procedure names ISO 14065:2020
  (paired with 14064-3:2019) and "ISO 14064-1/2/3" for lead verifier certificates without an
  edition. Logged in the regulatory register.
- Does BEE expect sampling to follow a stated method (statistical, or a fixed count per source as
  in PAT practice)? CCTS 6(8) asks for a data sampling plan but sets no size.
- Is the draft report shared with the entity before issue (ISO A.2.9.1.3), or does CCTS 6(17)
  replace that with the entity correcting material issues first?
- Does an ACVA need a separate controls testing record, or will BEE accept controls assessed
  inside the data sampling plan?
