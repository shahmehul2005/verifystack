# VerifyStack data flow diagrams, as built (Level 0, 1 and 2)

Status: 2026-12-02, branch `feat/calendar-stream-v3` at migration 0031. These diagrams show what
the code does today, read from the route handlers in `frontend/app/api/`, the domain modules in
`backend/domain/` and the migrations. They replace the 2025 design diagrams that were in this
file (a "physical plausibility gate" and a deterministic PDF route that is never taken, and no
planning, desk review, issues, conclusion or review). Gaps against ISO 14064-3 are in
[`../product/iso-14064-3-workflow-alignment.md`](../product/iso-14064-3-workflow-alignment.md).

## Notation

- `["..."]` rectangle: external entity (a person or a system outside VerifyStack).
- `("N.N ...")` rounded: process, numbered by level.
- `[("Dn ...")]` cylinder: data store. Table names are in the store list below.
- Every write also appends to D13 (audit log). Those arrows are left out after Level 1 so the
  diagrams stay readable.

Paste a block into draw.io (Extras, Edit Diagram) or any Mermaid viewer, one diagram at a time.

## Data stores

| Store | Holds | Tables or location |
| ----- | ----- | ------------------ |
| D1 Engagements | Engagement, pack binding (cannot be rebound), status, stage, ADEETIE phase, GEI target | `engagements`, `engagement_stage_events` |
| D2 Methodology packs | Document taxonomy, evidence slots, field schemas, stream bindings, method, rules and clause citations, retired fact paths | code registry `backend/domain/packs/`, `methodology_packs` |
| D3 Engagement terms and plans | Acceptance declarations, engagement terms (ISO 5.1), verification plans, planned site visits; all versioned and immutable | `engagement_acceptances`, `engagement_terms`, `verification_plans`, `site_visits` |
| D4 Evidence | Files stored under their SHA-256, pages, parsed spreadsheets, slot and type per document | bucket `evidence`, `documents`, `document_pages`, `tabular_datasets` |
| D5 Proposals and readings | Values not yet decided: model extractions, spreadsheet proposals, calendar ledger rows, desk-review readings, site observations | `extraction_jobs`, `extracted_fields`, `canonical_evidence_values`, `desk_readings`, `desk_reading_history`, `site_observations` |
| D6 Facts ledger | Accepted values with provenance (page box, cell, range or observation); withdrawals; bulk-accept batches | `facts`, `fact_withdrawals`, `bulk_accept_batches` (append-only) |
| D7 Declared values | What the entity declared, compared with the evidence (the reported GHG statement is D16) | `declared_values` |
| D8 Calculation runs | Engine and pack version, input hash, previous run hash, result, warnings | `calculation_runs`, `savings_dpr_runs` (append-only) |
| D9 Findings and responses | Findings from three producers, their classification, issue state, citation, entity responses; desk-review runs and decisions | `findings`, `issue_responses`, `desk_reviews`, `desk_resolutions` |
| D10 Reference data | Emission and energy factors with verification state, regulatory corpus, ECM library, ADEETIE clusters | `factor_records`, `factor_verifications`, `factor_verification_state`, `regulatory_documents`, `regulatory_chunks`, `ecm_library`, `adeetie_clusters` |
| D11 Opinions | Opinion type, reasons, conclusion, assessment and its hash | `opinions` |
| D12 Reviews and sign-offs | Technical reviews bound to a snapshot hash; signatures with report and opinion hash | `technical_reviews`, `signoffs` (append-only) |
| D13 Audit log | Every decision and write; AI calls | `audit_events`, `ai_action_logs` (append-only) |
| D14 Firm | Organisations, memberships and roles | `organizations`, `memberships` |
| D15 Engagement team | Leader, members, sector expert, reviewer, credentials; versioned (ADR 0029) | `engagement_teams` |
| D16 Reported statement | The entity's statement in versions, each with its source document and, after v1, a reason | `reported_statements` |
| D17 Tests | Control tests and sampled-record tests; latest per key | `control_tests`, `sample_tests` |
| D18 Communications | Team notice, plan issue, meetings, interviews, draft report and comments | `engagement_communications` |

## Level 0: context

```mermaid
flowchart LR
    VT["Verification team<br/>lead verifier, verifiers"]
    IR["Independent reviewer"]
    FA["Firm admin"]
    EN["Obligated entity<br/>responsible party"]
    ST["Platform steward"]
    EX["Extractor service and Gemini"]
    MAIL["Resend email"]
    BEE["BEE and SDA"]

    VS(("0 VerifyStack"))

    VT -->|"engagement details, evidence files, decisions, plan, terms, opinion, signature"| VS
    VS -->|"proposals, findings, materiality, report, package"| VT
    IR -->|"review decision, reviewer signature"| VS
    VS -->|"snapshot to review"| IR
    FA -->|"team invites, roles"| VS
    VS -->|"invite and signup links"| MAIL
    EN -->|"answers and files, through a one-time link"| VS
    VS -->|"issue to answer"| EN
    ST -->|"factor verification"| VS
    VS -->|"pages, spreadsheets, prompts"| EX
    EX -->|"fields with source boxes, embeddings, wording"| VS
    VT -.->|"package and report, submitted outside the system"| BEE
```

The entity never logs in. Its evidence reaches VerifyStack through the verification team, and its
answers through a signed, single-use response link. Submission to BEE happens outside the system.

## Level 1: whole system

```mermaid
flowchart TB
    VT["Verification team"]
    IR["Independent reviewer"]
    EN["Obligated entity"]
    EX["Extractor service and Gemini"]
    ST["Platform steward"]

    P1("1.0 Engagement setup<br/>and acceptance")
    P2("2.0 Verification planning")
    P3("3.0 Evidence intake")
    P4("4.0 Extraction and readings")
    P5("5.0 Review and fact commitment")
    P6("6.0 Recalculation and rule checks")
    P7("7.0 Desk review and cross-checks")
    P8("8.0 Findings and entity communication")
    P9("9.0 Materiality and opinion")
    P10("10.0 Independent review, sign-off<br/>and release")

    D1[("D1 Engagements")]
    D2[("D2 Methodology packs")]
    D3[("D3 Terms and plans")]
    D4[("D4 Evidence")]
    D5[("D5 Proposals and readings")]
    D6[("D6 Facts ledger")]
    D7[("D7 Declared values")]
    D8[("D8 Calculation runs")]
    D9[("D9 Findings and responses")]
    D10[("D10 Reference data")]
    D11[("D11 Opinions")]
    D12[("D12 Reviews and sign-offs")]
    D13[("D13 Audit log")]

    VT -->|"client, plant, year, pack, target"| P1
    VT -->|"impartiality, contract, scope; terms"| P1
    D2 -->|"pack"| P1
    P1 --> D1
    P1 -->|"acceptance, terms versions"| D3

    VT -->|"risk ratings, sample override, visits"| P2
    D7 -->|"declared vs extracted disagreements"| P2
    D10 -->|"unverified factors in use"| P2
    P2 -->|"plan versions, visits"| D3

    VT -->|"files, evidence pack, slot and type"| P3
    EX -->|"suggested document type"| P3
    D2 -->|"taxonomy, slots"| P3
    P3 -->|"hashed file, pages, sheets"| D4
    P3 -->|"declared values from a pack"| D7

    D4 -->|"pages, sheets, PDF text"| P4
    D2 -->|"field schemas, pro forma map"| P4
    P4 -->|"pages, workbooks"| EX
    EX -->|"fields with boxes"| P4
    VT -->|"snips, typed readings, site observations"| P4
    P4 -->|"proposals"| D5

    D5 -->|"proposals"| P5
    D3 -->|"approved sample rate"| P5
    VT -->|"accept, correct, reject, withdraw"| P5
    P5 -->|"facts with provenance"| D6

    D6 -->|"committed facts"| P6
    D2 -->|"bindings, method, rules"| P6
    D10 -->|"factors"| P6
    D4 -->|"slot checklist"| P6
    P6 -->|"run, hash-chained"| D8
    P6 -->|"rule findings with citation and CAR draft"| D9
    D10 -->|"regulatory chunks"| P6
    ST -->|"factor verification"| D10

    D4 -->|"workbooks in slots"| P7
    D5 -->|"PDF readings"| P7
    D8 -->|"engine result"| P7
    VT -->|"check decisions"| P7
    P7 -->|"desk run, resolutions, findings"| D9

    VT -->|"state, classification, citation decision"| P8
    P8 -->|"issue and one-time link"| EN
    EN -->|"answer and files"| P8
    P8 <-->|"findings, responses"| D9

    D3 -->|"terms: materiality"| P9
    D16[("D16 Reported statement")] -->|"latest version"| P9
    D8 -->|"latest run"| P9
    D9 -->|"classified findings"| P9
    VT -->|"reported statement figures; opinion"| P9
    P9 -->|"statement version"| D16
    P9 -->|"opinion with assessment hash"| D11

    IR -->|"approve or request changes; sign"| P10
    VT -->|"lead signature"| P10
    D9 -->|"open blocks"| P10
    D3 -->|"acceptance, terms"| P10
    D11 -->|"current opinion"| P10
    D6 -->|"facts"| P10
    D8 -->|"run"| P10
    P10 -->|"review, signatures"| D12
    P10 -->|"status submitted"| D1
    P10 -->|"report PDF, package ZIP, desk binder"| VT

    P1 & P2 & P3 & P5 & P6 & P7 & P8 & P9 & P10 -.->|"audit event"| D13
```

## Level 2: 1.0 Engagement setup and acceptance

```mermaid
flowchart TB
    VT["Lead verifier"]
    FA["Firm admin"]
    D1[("D1 Engagements")]
    D2[("D2 Methodology packs")]
    D3[("D3 Terms and plans")]
    D14[("D14 Firm")]

    P11("1.1 Create engagement<br/>wizard or bulk import dry-run")
    P12("1.2 Bind pack<br/>trigger forbids rebinding")
    P13("1.3 Record acceptance<br/>impartiality, contract, sector scope")
    P14("1.4 Record engagement terms<br/>assurance, objectives, criteria, scope, materiality")
    P15("1.5 Track stage<br/>coarse tracker, never moves status")
    P16("1.6 Manage team<br/>firm roles, invites")

    VT -->|"client, plant, year, pack id, GEI target; CSV or XLSX"| P11
    D2 -->|"runnable packs"| P11
    P11 -->|"engagement"| D1
    P11 --> P12
    P12 -->|"pack id, version"| D1
    VT -->|"declaration"| P13
    P13 -->|"version, outcome cleared or blocked"| D3
    D1 -->|"scheme"| P14
    VT -->|"terms; prefilled from the programme"| P14
    P14 -->|"version, content hash, outcome complete or blocked"| D3
    VT -->|"next stage, reason to go back"| P15
    P15 -->|"stage event"| D1
    FA -->|"invite, role"| P16
    P16 --> D14
```

Rules applied here: CCTS terms must be verification at reasonable assurance, no looser than 2%,
with CO2 in scope, or the version is recorded as `blocked`. The default materiality basis tests
the total and direct and indirect each. Roles are firm-wide: there is no per-engagement team.

## Level 2: 2.0 Verification planning

```mermaid
flowchart TB
    VT["Lead verifier"]
    VR["Verifier"]
    D3[("D3 Terms and plans")]
    D7[("D7 Declared values")]
    D5[("D5 Proposals")]
    D10[("D10 Reference data")]

    P21("2.1 Derive automatic risk factors<br/>declared vs extracted, unverified factors")
    P22("2.2 Rate manual risk factors<br/>six factors, low/medium/high with reason")
    P23("2.3 Compute overall risk<br/>highest rating wins")
    P24("2.4 Set sample rate and site visit<br/>policy 10/20/40%, override with reason;<br/>CCTS visit mandatory")
    P25("2.5 Save and approve plan<br/>immutable versions, lead approves")
    P26("2.6 Schedule site visits")

    D7 -->|"declared values"| P21
    D5 -->|"extracted values"| P21
    D10 -->|"factor verification state"| P21
    P21 --> P23
    VT -->|"ratings, rationale"| P22
    P22 --> P23
    P23 --> P24
    VT -->|"override, notes, visits"| P24
    P24 --> P25
    P25 -->|"plan version, sample rate"| D3
    VT -->|"date, location, scope, assignee"| P26
    P26 -->|"site visit"| D3
    D3 -.->|"approved sample rate, to 5.4"| VR
```

## Level 2: 3.0 Evidence intake

```mermaid
flowchart TB
    VT["Verification team"]
    EX["Extractor service and Gemini"]
    D2[("D2 Methodology packs")]
    D4[("D4 Evidence")]
    D7[("D7 Declared values")]
    D5[("D5 Proposals")]
    D6[("D6 Facts ledger")]

    P31("3.1 Hash and de-duplicate<br/>SHA-256; same bytes, same document")
    P32("3.2 Store privately<br/>evidence bucket under the hash")
    P33("3.3 Split and parse<br/>PDF and image pages; XLSX and CSV to datasets;<br/>image header check")
    P34("3.4 Classify and slot<br/>filename inference, AI type suggestion,<br/>manual type and slot")
    P35("3.5 Import evidence pack<br/>files plus declared values")
    P36("3.6 Guarded removal<br/>refused while anything rests on the file")

    VT -->|"file"| P31
    P31 --> P32
    P32 --> D4
    P31 --> P33
    P33 -->|"pages, tabular datasets"| D4
    D2 -->|"taxonomy, evidence slots"| P34
    EX -->|"suggested type"| P34
    VT -->|"type, slot"| P34
    P34 -->|"type, slot"| D4
    VT -->|"evidence pack archive"| P35
    P35 --> P31
    P35 -->|"declared values"| D7
    VT -->|"remove"| P36
    D6 -->|"facts on the file"| P36
    D5 -->|"readings on the file"| P36
    P36 -->|"delete when nothing rests on it"| D4
```

## Level 2: 4.0 Extraction and readings

```mermaid
flowchart TB
    VT["Verification team"]
    EX["Extractor service and Gemini"]
    D2[("D2 Methodology packs")]
    D4[("D4 Evidence")]
    D5[("D5 Proposals and readings")]

    P41("4.1 Model extraction of pages<br/>Python service, Gemini; scanned and digital PDFs<br/>both go to the model")
    P42("4.2 Provenance gate<br/>document, page, box, verbatim text, or rejected")
    P43("4.3 Spreadsheet proposals<br/>cells, ranges, time-series windows; pro forma by label")
    P44("4.4 Calendar ledger<br/>monthly workbook to canonical evidence values;<br/>rules read the layout, else the model proposes<br/>header row and columns only (ADR 0030)")
    P45("4.5 Desk-review readings<br/>PDF text layer, no model; typed readings with history")
    P46("4.6 Manual snip<br/>figure typed from a drawn box")
    P47("4.7 Site observations<br/>offline queue; observer is not the accepter")

    D4 -->|"pages"| P41
    D2 -->|"field schema"| P41
    P41 -->|"page image or text"| EX
    EX -->|"fields, boxes, confidence"| P41
    P41 --> P42
    P42 -->|"suggested fields"| D5
    D4 -->|"spreadsheet datasets"| P43
    D2 -->|"pro forma map"| P43
    VT -->|"cell or range choice"| P43
    P43 -->|"proposals with cell provenance"| D5
    D4 -->|"monthly workbook"| P44
    P44 -->|"workbook"| EX
    EX -->|"readings by month"| P44
    P44 -->|"monthly values"| D5
    D4 -->|"statutory PDF text"| P45
    VT -->|"typed reading"| P45
    P45 -->|"reading, history"| D5
    VT -->|"box and figure"| P46
    P46 -->|"proposal with box"| D5
    VT -->|"observation, photo"| P47
    P47 -->|"observation proposal"| D5
```

## Level 2: 5.0 Review and fact commitment

```mermaid
flowchart TB
    VT["Verifier or lead verifier"]
    D3[("D3 Terms and plans")]
    D5[("D5 Proposals and readings")]
    D6[("D6 Facts ledger")]
    D7[("D7 Declared values")]

    P51("5.1 Compare declared vs extracted")
    P52("5.2 Triage<br/>risk of each proposal")
    P53("5.3 Decide one proposal<br/>accept, correct, reject")
    P54("5.4 Bulk accept low risk<br/>behind a reviewed sample at the plan's rate")
    P55("5.5 Roll up and promote calendar values<br/>monthly to annual, annual to fact")
    P56("5.6 Withdraw a fact<br/>refused once sign-off starts")

    D5 -->|"proposals"| P51
    D7 -->|"declared values"| P51
    P51 --> P52
    P52 -->|"queue"| VT
    VT -->|"decision"| P53
    P53 -->|"fact with provenance"| D6
    D3 -->|"approved sample rate"| P54
    P52 --> P54
    VT -->|"sample reviewed, count seen"| P54
    P54 -->|"facts, batch record"| D6
    D5 -->|"accepted monthly values"| P55
    VT -->|"accept, correct, reject, roll up, promote"| P55
    P55 -->|"annual fact"| D6
    VT -->|"withdraw with reason"| P56
    P56 -->|"withdrawal"| D6
```

## Level 2: 6.0 Recalculation and rule checks

```mermaid
flowchart TB
    VT["Lead verifier"]
    D1[("D1 Engagements")]
    D2[("D2 Methodology packs")]
    D4[("D4 Evidence")]
    D6[("D6 Facts ledger")]
    D8[("D8 Calculation runs")]
    D9[("D9 Findings")]
    D10[("D10 Reference data")]

    P61("6.1 Evidence checklist gate<br/>every run-gated slot holds a document")
    P62("6.2 Bind facts to streams<br/>unit must be readable; retired paths stop the run")
    P63("6.3 Dispatch method<br/>GEI, SEC, SAVINGS_DPR")
    P64("6.4 Compute<br/>pure engine; unverified factors allowed and warned")
    P65("6.5 Hash and chain the run")
    P66("6.6 Run pack rules<br/>MB001 CV001 CV002 LB001 TS001 EF001 SM001 MT001")
    P67("6.7 Cite and draft<br/>retrieval, groundedness gate, CAR template")

    VT -->|"run"| P61
    D2 -->|"evidence slots"| P61
    D4 -->|"slot assignments"| P61
    P61 --> P62
    D6 -->|"committed facts"| P62
    D2 -->|"bindings, retired paths"| P62
    P62 --> P63
    D2 -->|"method"| P63
    P63 --> P64
    D10 -->|"factors, verification state"| P64
    D1 -->|"GEI target"| P64
    P64 -->|"emissions, GEI, headroom, warnings"| P65
    D8 -->|"previous run hash"| P65
    P65 --> D8
    P64 -->|"result and context"| P66
    D2 -->|"rule set, clause ids"| P66
    P66 -->|"rule findings"| P67
    D10 -->|"regulatory chunks"| P67
    P67 -->|"findings, citation suggested, CAR draft"| D9
```

## Level 2: 7.0 Desk review and cross-checks

```mermaid
flowchart TB
    VT["Verifier or lead verifier"]
    D4[("D4 Evidence")]
    D5[("D5 Readings")]
    D8[("D8 Calculation runs")]
    D9[("D9 Findings and desk review")]

    P71("7.1 Read workbooks in slots<br/>pro forma, DPR, CPP report, stock and weighfeeder logs")
    P72("7.2 Run checks<br/>coverage, ties to source, fuel stock balance (5(8)(ii)), GCV vs NABL,<br/>calcination stoichiometry, digit screens, formula integrity,<br/>workbook vs engine, materiality aggregate")
    P73("7.3 Decide each check<br/>explain, raise finding, scope limitation")
    P74("7.4 Build desk binder<br/>PDF of checks, decisions and cited files")

    D4 -->|"workbooks"| P71
    P71 --> P72
    D5 -->|"PDF readings"| P72
    D8 -->|"engine result"| P72
    P72 -->|"desk run"| D9
    VT -->|"decision"| P73
    D9 -->|"latest check status"| P73
    P73 -->|"resolution, finding"| D9
    D9 -->|"checks, decisions"| P74
    D4 -->|"cited files"| P74
    P74 -->|"binder PDF"| VT
```

## Level 2: 8.0 Findings and entity communication

```mermaid
flowchart TB
    VT["Verifier or lead verifier"]
    EN["Obligated entity"]
    EX["Gemini"]
    D9[("D9 Findings and responses")]

    P81("8.1 Decide suggested finding<br/>accept, edit, reject")
    P82("8.2 Decide citation<br/>accept, edit, reject")
    P83("8.3 Classify<br/>kind, CL/CAR/FAR, category, signed tCO2e, corrected")
    P84("8.4 Open with entity<br/>signed one-time link, response period")
    P85("8.5 Receive answer<br/>public route, link is the only credential")
    P86("8.6 Verify and close")
    P87("8.7 Polish CAR wording<br/>optional model call")

    D9 -->|"suggested findings"| P81
    VT -->|"decision"| P81
    P81 --> D9
    VT -->|"citation decision"| P82
    P82 --> D9
    VT -->|"classification"| P83
    P83 -->|"override of the rule default"| D9
    VT -->|"open, new link, revoke"| P84
    P84 -->|"link"| EN
    EN -->|"answer, files"| P85
    P85 -->|"response, state responded"| D9
    VT -->|"verified, closed"| P86
    P86 --> D9
    VT -->|"draft"| P87
    P87 --> EX
    EX --> P87
    P87 -->|"CAR text"| D9
```

## Level 2: 9.0 Materiality and opinion

```mermaid
flowchart TB
    VT["Lead verifier"]
    D3[("D3 Terms")]
    D16[("D16 Reported statement")]
    D8[("D8 Calculation runs")]
    D9[("D9 Findings")]
    D11[("D11 Opinions")]

    P91("9.1 Record reported statement<br/>direct, indirect, deductions, total, output")
    P92("9.2 Compare statement with recalculation<br/>per category and total")
    P93("9.3 Aggregate open misstatements<br/>net within a category only")
    P94("9.4 Test against threshold<br/>total always; direct and indirect each by default")
    P95("9.5 Guide the opinion<br/>which types the record allows, suggested type")
    P96("9.6 Record opinion<br/>type, reasons, conclusion, assessment hash")
    P97("9.7 Staleness check<br/>any change to facts, run, findings or statement")

    VT -->|"figures from E2 or GHG report"| P91
    P91 -->|"version with source, reason after v1"| D16
    D16 --> P92
    D8 -->|"latest GEI run"| P92
    D9 -->|"classified findings"| P93
    P92 --> P94
    P93 --> P94
    D3 -->|"threshold, basis"| P94
    P94 --> P95
    P95 -->|"allowed types, reasons"| VT
    VT -->|"type, reasons, conclusion"| P96
    P95 --> P96
    P96 --> D11
    D11 --> P97
    P94 --> P97
```

## Level 2: 10.0 Independent review, sign-off and release

```mermaid
flowchart TB
    VT["Lead verifier"]
    IR["Independent reviewer"]
    D1[("D1 Engagements")]
    D3[("D3 Acceptance, terms")]
    D6[("D6 Facts ledger")]
    D8[("D8 Calculation runs")]
    D9[("D9 Findings")]
    D11[("D11 Opinions")]
    D12[("D12 Reviews and sign-offs")]

    P101("10.1 Technical review<br/>approve or request changes,<br/>bound to a hash of run and facts")
    P102("10.2 Sign-off gates<br/>open blocks, review, acceptance, terms, current opinion")
    P103("10.3 Maker-checker<br/>lead and reviewer, two different people")
    P104("10.4 Attest and fingerprint<br/>report hash over run, attestor and opinion")
    P105("10.5 Release outputs<br/>report PDF, package ZIP")

    D8 -->|"input hash"| P101
    D6 -->|"facts"| P101
    IR -->|"decision, comment"| P101
    P101 --> D12
    VT -->|"sign"| P102
    IR -->|"sign"| P102
    D9 -->|"open block findings"| P102
    D12 -->|"review state"| P102
    D3 -->|"acceptance, terms state"| P102
    D11 -->|"opinion state"| P102
    P102 --> P103
    D12 -->|"existing signatures"| P103
    P103 --> P104
    P104 -->|"signature"| D12
    P104 -->|"submitted when both signed"| D1
    D12 --> P105
    D8 --> P105
    D6 --> P105
    D9 --> P105
    P105 -->|"verification report stub, ADEETIE reports;<br/>facts, run, findings, signoffs, evidence index"| VT
```

## Level 2: added with ADR 0029 (CCTS first, ISO where silent)

These flows sit across 1.0, 2.0, 9.0 and 10.0. Process numbers extend the parent they belong to.

```mermaid
flowchart TB
    VT["Verification team"]
    IR["Independent reviewer"]
    EN["Obligated entity"]
    D3[("D3 Terms and plans")]
    D4[("D4 Evidence")]
    D8[("D8 Calculation runs")]
    D11[("D11 Opinions")]
    D12[("D12 Reviews and sign-offs")]
    D15[("D15 Engagement team")]
    D16[("D16 Reported statement")]
    D17[("D17 Tests")]
    D18[("D18 Communications")]

    P17("1.7 Record team<br/>CCTS: four, roles, credentials, reviewer off team")
    P27("2.7 Readiness<br/>pro forma, MP, SOP slots; statement with source")
    P28("2.8 Risk and sampling per source<br/>inherent, control; sample size")
    P29("2.9 CCTS 6(8) approval checks")
    P48("4.8 Test controls")
    P49("4.9 Test sampled records")
    P92("9.1 Record statement version<br/>source document; reason after v1")
    P98("9.8 Project sample errors<br/>ratio estimate onto the stream")
    P99("9.9 Evidence sufficiency<br/>untested records, not found, untested controls")
    P106("10.6 Conduct checks<br/>team notice, completed visit, named signers")
    P107("10.7 CCTS report from the records")
    P108("8.8 Record interaction")

    VT -->|"members, credentials"| P17 --> D15
    D4 -->|"slot assignments"| P27
    D16 -->|"latest version"| P27
    VT -->|"risks, population, selection"| P28
    D8 -->|"streams with emissions"| P28
    P27 --> P29
    P28 --> P29
    D15 -->|"team state"| P29
    P29 -->|"approved plan"| D3
    D3 -->|"controls to test"| P48
    D3 -->|"sources, sizes"| P49
    VT -->|"method, result, deviation"| P48 --> D17
    VT -->|"record, test, reported, verified"| P49 --> D17
    VT -->|"figures from the entity's report"| P92 --> D16
    D17 --> P98
    D8 -->|"stream emissions"| P98
    D17 --> P99
    D3 --> P99
    P98 -->|"signed misstatements"| P99
    P99 -->|"to materiality and opinion"| D11
    VT -->|"meeting, interview, notice"| P108 --> D18
    P108 -.-> EN
    D15 --> P106
    D18 --> P106
    P106 -->|"gate"| D12
    IR -->|"review and signature, named only"| P106
    D15 & D16 & D17 & D18 & D11 & D8 --> P107
    P107 -->|"report PDF"| VT
```

## Mapping from older process numbers

`overview.md` and the ADRs use earlier numbers. They map as follows.

| Earlier number | Here |
| -------------- | ---- |
| P1 Engagement setup; 1.0 Bulk import, stage manager | 1.1, 1.2, 1.5 |
| 13.0 Verification planning | 2.0 |
| P2 Intake; 2.4-2.7 non-page evidence | 3.0, 4.3 |
| P3 Extraction | 4.1, 4.2 |
| P4 Review; 4.2 declared vs extracted, triage, bulk accept | 5.0 |
| P5 Calculation; 5.0 method dispatch | 6.1-6.5 |
| P6 Findings | 6.6, 6.7, 8.0 |
| 7.0 Issue lifecycle | 8.4-8.6 |
| 14.0 Fieldwork | 2.6, 4.7 |
| 8.4 Technical review | 10.1 |
| P7 Sign-off; 8.7 Submission package | 10.2-10.5 |
| (none) Desk review | 7.0 |
| (none) Materiality and opinion, ADR 0028 | 9.0 |

## What the diagrams make visible

- Three processes raise findings: 6.6 (pack rules), 7.3 (desk review) and 8.1 (manual). 8.3
  gives them one classification, and 9.0 is the only place they are added up.
- The plan (2.0) drives two samples: the bulk-accept rate in 5.4 (a control on VerifyStack's own
  extraction review) and, since ADR 0029, the per-source data sampling plan tested in 4.9. The
  factor ratings still do not shape what 6.0 or 7.0 test.
- 4.0 sends scanned and digital PDFs alike to the model. The deterministic digital route exists
  in code (`extraction/digital.ts`) but `runDocument.ts` never takes it.
- Since ADR 0029, 10.5 and 10.7 render the CCTS report from the records (`kind=ccts`, the
  default). The one-page working paper it replaced is removed.
- Nothing flows out of D12 after sign-off except outputs. `submitted` is terminal.
