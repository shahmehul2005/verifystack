# Aligning the CCTS workflow with a real PAT M&V audit

Status: third pass. Items C1 to C5, the clause id mismatch, the mandatory site visit and the
baseline-year grid factor are fixed in code (ADR 0027); the rest is open. A CCTS-format report of
the PAT audit is generated as described in section 7.

## 0. The source problem found on recheck

The CCTS procedure held in `pdfs/7772386525993811.pdf` (45 pages, sections 1-11, "Form 1") is the
**November 2023 consultation draft**. It is the same text ACMA hosts as
`Draft_Detailed_Procedure_for_Compliance_Mechanism_under_CCTS.pdf`. The published procedure is
53 pages, "Version 1.0 - July 2024", sections 1-13, with an E2 form. A copy was read from
developmentaid.org; the official file should be fetched from beeindia.gov.in and added to `pdfs/`.

The repo cites both. "Clause 4(8)", "4(10)(ii)-(iii), p. 14" and "3.4(1) Note, p. 7" are draft
numbers. "Section 5.13", "5.16", "5.20" and "6.12" are published numbers. The 2% materiality figure
the desk review uses is real (published 6(12)) but is not in the PDF the repo holds.

Several rules changed between the two. Each is listed in
`.kiro/steering/ccts-detailed-procedure-core.md`. The ones that change code are in section 1.

Sources:

- Published procedure, 53 pages: [developmentaid.org copy](https://www.developmentaid.org/api/frontend/cms/file/2025/05/Detailed-Procedure-for-Compliance-Procedure-under-CCTS.pdf).
- Consultation draft: [ACMA copy](https://www.acma.in/uploads/otherdocmanager/Draft_Detailed_Procedure_for_Compliance_Mechanism_under_CCTS.pdf).
- GEI Target Rules 2025, draft G.S.R. 234(E), 16 April 2025: [LKS copy](https://sustainability.lkslaw.com/docs/ghg-emission-intensity-target-rules.pdf). Final rules notified 8 October 2025 ([Times of India](https://timesofindia.indiatimes.com/india/cement-pulp-paper-industries-will-need-to-cut-ghg-emissions/articleshow/124465730.cms)).

## 1. Calculations: what is wrong

Checked by running a real cement plant's assessment-year figures (a confidential PAT M&V draft) through `executeRun` on `CCTS-CEMENT-v1`
(scratch test, deleted).

| # | Problem | Evidence | Severity |
| - | ------- | -------- | -------- |
| C1 | **Exported power is counted as emissions in kWh.** The calendar commits `power_export` (kWh) to `process.exportedPowerDeduction`. The binding accepts only tCO2e or kgCO2e, so `resolveQuantity` relabels the exported kWh as the same number of tCO2e. The engine then **adds** it. | The plant's run total more than doubled and its GEI rose from 0.14 to 0.32 | Wrong number reaches a result |
| C2 | **No deduction is possible.** `process_direct` sums into scope 1 with its sign; nothing makes an export negative, and no stream converts kWh with a net heat rate or CEA factor (published 5(16)). | `engine.ts` `computeProcess` | Rule not implemented |
| C3 | **Gas calorific value per SCM is read as per kg.** `natural_gas_quantity` is "Million SCM" and `natural_gas_gcv` "kcal/SCM"; the binding allows only kg/t and kcal/kg, MJ/kg. 1.5 Million SCM became 1,500 kg, 8,500 kcal/SCM became 8,500 MJ/kg. | Scratch run derivation | Wrong number reaches a result |
| C4 | **Calendar streams with no pack binding are dropped.** `importedCoal.*`, `hsd.*`, `clinker.production`, `cpp.generation`, `whrs.generation` are committed as facts but no cement stream binds them. The plant's main fuel (imported coal) and HSD were silently absent. | Scratch run: only coal-kiln and grid-ht streams | Under-counted total |
| C5 | **Calcination is required, as the published procedure intends, but for the wrong reason.** The pack waives it for FY2024-25 to FY2026-27 on the draft's 3.4(1) Note. The published procedure includes process emissions (4.4(1)) and the notified cement baselines are of a size that only includes them. The waiver lets a 2025-26 run omit ~60% of a cement plant's CO2. | `FIRST_TRAJECTORY_PROCESS_BASIS`, `emissionBasis.ts` | Wrong basis |
| C6 | **Type I factors are hard-wired.** The published procedure requires Type II (measured carbon and NCV) for solid fuel and process emissions unless infeasible (5(10)(iii)). The engine has no carbon-content input. | `factors/index.ts` | Missing method |
| C7 | **Coal factor rows differ from the procedure.** Annexure IV prints Other Bituminous 96.10, Sub-Bituminous 101.00, Lignite 107.00 tCO2/TJ. The repo uses IPCC 2006 Table 2.2 (sub-bituminous 96.1, lignite 101.0) and labels kiln coal "sub-bituminous" at 96.1. Either BEE shifted its rows or the repo did. | Annexure IV, both versions | Escalate |
| C8 | **Process factors marked verified with doubtful sources.** `ef_clinker_calcination` (0.525, IPCC2006) and `ef_raw_meal_calcination` (0.440, "BEE Cement PAT-2 Normalization Rules") are `verified: true`. PAT normalisation has no CO2 factors; 0.44 is the CaCO3 stoichiometric factor, which applies to carbonate mass, not raw meal. A duplicate `ef_clinker_calcination` with vintage TO-VERIFY is `verified: false`. | `factors/index.ts` | Violates ADR 0005 |
| C9 | GCV to NCV defaults (0.95 and 0.90) and the CCC formula match the published text and Target Rules rule 6. OF default 1 matches. | | Correct |
| C10 | kcal to kJ uses 4.1868; the procedure's 300 J/g = 71.7 kcal/kg implies 4.184. 0.07% gap. | `units/index.ts` | Note in golden tests |
| C11 | Equivalent product: the published procedure uses the PAT Rules method (4.4(4)), so the PAT equivalent cement is the right kind of denominator, and the clinker import/export treatment becomes notional emissions (4.4(2)(vi)). The pack takes `production` as a typed number and does not compute it. | | Gap |

Training sheet against the engine: the sheet's EF derivation (carbon x 44/12 / NCV) is the Type II
method the engine lacks; its NG boiler CH4/N2O should not be added (published 4.2(1) covers CO2 and
PFCs only); its cement case double counts clinker and cement. Detail in
`.kiro/steering/ccts-ghg-training-calc-sheet.md`.

## 2. Desk review and cross-check

The desk review (`domain/deskreview/cement.ts`, 31 checks) is a cross-check of the BEE pro forma
against evidence. It is closer to the PAT M&V "pro forma verification" chapter than to anything else
in the product, and it is the strongest part. Gaps found:

- **Clause citations are mixed.** `clauses.ts` cites draft and published numbers together and marks
  them all `verified`. The 71.7 kcal/kg check cites "Clause 4(10)(ii)-(iii), p. 14" (draft) and says
  the test may be quarterly; the published 5(15)(iv) says monthly and "for that period".
- **Id mismatch.** Checks emit `cov_clinker`, `cov_coal`, `cov_cpp`, `cov_grid` and `petcoke`;
  `clauses.ts` and `RESPONSE_BY_CHECK` key `coverage_*` and `petcoke_cell`. Those failures get the
  "procedure as a whole" clause and the default response.
- **Source-profile and materiality checks follow the draft's process waiver** (C5). In a
  2025-26 year a missing calcination figure is "not a gap"; under the published text it is.
- **Not covered**, though the published 6(10) asks for it: monitoring plan implementation, outliers
  and gap-filling methods, internal lab competence or NABL status (5(14)), Type I vs Type II
  declared in the plan vs used, baseline-year pro forma (6(5)(i)).
- **New checks from the PAT draft** (none needs a scheme figure): value identical across years
  (copy-forward); unit label vs magnitude; same quantity, different value in two tables;
  narrative contradicting the result; authority or utility from another state.

## 3. Findings: same origin and format?

No. There are three producers and they do not share a format or a judgement.

| Producer | Id | Severity | Material? | Clause |
| -------- | -- | -------- | --------- | ------ |
| Reconciliation rules (`rules/rules.ts`) | `MB001`... | block/warn/info by rule | MT001 only | pack citation |
| Desk review (`toFindings.ts`) | `DESK-<check>` | block for 2 checks, else warn | per check | `clauses.ts` |
| Issue lifecycle (ADR 0018) | linked to a finding | inherits | | |

`DEV001`, `REC001`, `BIO001` and `EXP001` are listed on the cement pack with clauses but have no
implementation in `rules.ts`; they exist only as desk checks or warnings. CARs are drafted from a
template headed "CAR" for every finding.

What the published procedure asks for (6(12)-(16)) is one classification:

- **Misstatement**: a quantified error in reported emissions or production. Summed against 2% of
  total reported emissions. Corrected or not corrected.
- **Non-conformity**: a breach of the procedure or the monitoring plan (sampling frequency, lab
  accreditation, missing SOP), whether or not it has a number.
- **Scope limitation**: data or evidence not provided; the entity has 15 days.
- Each closes with the entity's explanation and evidence, and the report records the difference
  between initial and final data and the record of interactions.

ISO 14064-3 practice (which the ACVA accreditation requires through ISO 14065) uses CAR for a
non-conformity or misstatement that must be fixed before the opinion, CL (clarification request)
for missing information, and FAR (forward action request) for next year. The procedure does not
name these; confirm the terms an ACVA uses before adopting them.

The PAT report raises nothing in this form: its discrepancy sections say "Nil" while the document
contains the errors listed in `pat-mv-report-cement-draft.md`. That is the failure the product
should prevent.

Proposal: one `Finding` type for all producers, with `kind` (misstatement, non-conformity,
scope limitation, observation), `magnitude` in tCO2e where quantified, `corrected` flag, request
type (CAR, CL, FAR), clause from one registry of published clause numbers, and the materiality sum
computed over quantified uncorrected misstatements from every producer.

## 4. PAT M&V report: what to drop, change, keep for CCTS

| Chapter in the PAT report | CCTS action |
| --------------------- | ----------- |
| Executive summary in SEC, TOE, ESCerts | **Change**: GEI baseline, achieved, target, CCC issued or surrendered, opinion with reasonable assurance |
| EmAEA introduction, AEA numbers, MEA independence undertaking | **Change**: ACVA accreditation and sector scope, team roles, independent technical reviewer (lead verifier off the team), impartiality |
| Approach steps 1-4 (baseline review, Forms 2 and 3, ECM savings, Form A/B) | **Change** to 6(4)-6(20): pre-contract review, strategic analysis, plan, site visit, assessment, close-out, technical review, report |
| Checklist sent to DC | **Keep**, as the 6(5) document list: baseline and compliance-year pro forma, GHG report, latest approved monitoring plan, SOPs |
| Activities chart, minutes, closing presentation | **Keep**, inside the verification plan (6(8)) and the record of interactions (6(16)(iii)) |
| Capacity, production, stocks, clinker factors, equivalent product | **Keep**; equivalent product still follows the PAT Rules |
| Clinker import/export energy adjustment | **Change** to notional emissions per sector guidelines (4.4(2)(vi)) |
| Fuel tables in GCV, Million kcal | **Change** to quantity, NCV, EF type and value, OF, tCO2 per stream; GCV only as input to NCV |
| Fuel analysis internal and NABL, bomb calorimeter | **Keep and extend**: monthly NABL comparison, 71.7 kcal/kg, ultimate analysis for total carbon, internal lab NABL status |
| Meter list and calibration | **Keep**; add range and uncertainty from the monitoring plan (5(6)(xi)), assess uncertainty |
| Kiln heat balance, thermal and electrical SEC, section-wise kWh | **Drop** as results; keep as plausibility checks only |
| WHR/CPP heat rate, PAF, PLF | **Drop**, except net heat rate where power is exported (5(16)) |
| Weighted heat rate, power mix | **Drop**; grid EF fixed at baseline year, no normalisation (5(7)(vi)) |
| Chapter 13 normalisation (capacity, PLF, power mix, product mix, Bond index, others) | **Drop entirely** |
| Gate-to-gate boundary diagram, colony exclusion | **Keep**; boundary fixed for the trajectory; add CCTS exclusions (biomass memo, RE, AFR per CPCB, CCUS) |
| Calcination | **Add**: not in a PAT report at all; largest source for cement |
| Grid electricity in Lakh kWh x 860 | **Change** to MWh x CEA baseline-year EF; RE claims with undertaking, RECs excluded |
| ECM list with photos | **Keep**, as Form A item 10: year, GHG before and after, investment |
| "Discrepancies: Nil" sections | **Change** to the finding register of section 3 with the 2% sum |
| Data sampling, "15 samples" | **Change** to the risk-based data sampling plan and control testing plan |
| DC acceptance letter | **Drop or optional**; replaced by documented differences between initial and final data (6(14)(ii)) |
| Annexures: Form 1, pro forma, Form A, Form B | **Change** to E2 form, pro forma, GHG emissions report, Form A, Form B (a)-(f) |

## 5. Audit sequence and where each step lives

| # | PAT M&V step | Published CCTS clause | VerifyStack today | Gap |
| - | ------------ | --------------------- | ----------------- | --- |
| 1 | Work order, independence undertaking | Pre-contractual review (6(4)); accreditation 5.5 | Engagement acceptance (0028) | Add competence and time allocation (6(4)(ii), (iv)) |
| 2 | BEE-locked baseline pro forma | Baseline and compliance pro forma, GHG report, MP (6(5)) | `proforma_workbook`, `monitoring_plan` slots, `baseline_year` | No baseline pro forma slot, GHG report slot, baseline GEI |
| 3 | Team, activities chart | Team to entity before starting (6(7)); plan (6(8)) | Firm roles only | Per-engagement team, team of 4 |
| 4 | Checklist to DC | 6(5) | Evidence slots | No request list sent with dates |
| 5 | Meetings, interviews, minutes | Interview plan; record of interactions (6(16)(iii)) | Issues, response links | No interaction log in the report |
| 6 | Site visit | Mandatory (6(9)) | Fieldwork; plan allows a waiver | Waiver must go for CCTS |
| 7 | "15 samples" | Data sampling, risk and control testing plans; materiality (6(6), 6(8)) | Plan risk factors, sample rate | No control testing plan, no materiality in the plan |
| 8 | Documents per parameter | Primary and secondary sources (6(10)(x)) | Facts with provenance | Baseline year missing |
| 9 | Meter list | Uncertainty (5(6)(xi)), data control (6(10)(i)) | MP as an unread file | No meter register |
| 10 | Fuel analysis | 5(13)-(15) | SM001, LB001, desk checks | Internal lab NABL status; monthly reading |
| 11 | Pro forma errors | 6(10)(xviii) | Formula integrity, tie-outs | Good |
| 12 | ECM review | 6(10)(xv); Form A item 10 | ECM library (suggests, does not verify) | Claimed-measure verification |
| 13 | Normalisation | None | Excluded | Keep out |
| 14 | SEC, ESCerts | GEI, CCC (Target Rules rule 6) | `creditPositionTCO2e` | Engine bugs C1-C5 first |
| 15 | Report, acceptance letter | 6(14)-(16) | Technical review; report is a stub | Report content |
| 16 | Form A, B | 6(20); Form B (a)-(f) | Generic package | Form B items, E2 |

## 6. Suggested order of work

| Priority | Item | Why |
| -------- | ---- | --- |
| 1 | Fix C1, C3: refuse a fact whose unit is not in the binding's dimension instead of relabelling it | Wrong numbers reach a result today |
| 2 | Fix C4: bind imported coal, HSD, clinker, CPP and WHR in the cement pack, or refuse a committed fact with no binding | Under-counted totals |
| 3 | Fix C2: an export stream in kWh with a net heat rate or CEA factor, subtracted | Published 5(16) |
| 4 | C5: remove the draft's process waiver; require calcination for every year | Published 4.4(1), notified targets |
| 5 | Add the published procedure to `pdfs/`; re-cite every clause; fix the `cov_*` and `petcoke` id mismatch | Citations reach regulators |
| 6 | One finding model (section 3) with the 2% sum across producers | Published 6(12)-(16) |
| 7 | Mandatory site visit; per-engagement team; plan fields incl. materiality and control testing | 6(6)-(9) |
| 8 | Type II factors from ultimate analysis | 5(10)-(11) |
| 9 | Report template and Form B from the run | 6(16), 6(20) |
| 10 | Escalate C7 and C8 to the factor steward | AGENTS rule 6 |

Done (ADR 0027, engine 0.2.0): items 1 to 4, the `cov_*` and `petcoke` clause mapping in item 5,
and the mandatory site visit in item 7. The cement grid factor moved to the FY2023-24 baseline year.
Open: the published procedure in `pdfs/` and the clause re-citation (item 5), the finding model
(6), team and plan fields (7), Type II factors (8), wiring the new report template into the app
(9), and C7, C8 (10).

## 7. The PAT audit restated in CCTS format

`pdfs/cement-pat-mv-ccts-format-report.pdf` (13 pages) is built from the PAT report
by code. The real plant data stays in `pdfs/`, which git ignores.

```powershell
python scripts/docx-table-cells.py pdfs/cement-pat-mv-draft.docx pdfs/pat-mv-ccts/cells.spec.json pdfs/pat-mv-ccts/cells.json
npx tsx --tsconfig backend/tsconfig.json backend/scripts/patMvToCctsReport.tsx pdfs/pat-mv-ccts/cells.json pdfs/pat-mv-ccts/narrative.json pdfs/cement-pat-mv-ccts-format-report.pdf
```

- `docx-table-cells.py` reads each figure by Word table and cell, checks the row label, and stops
  on a mismatch. `cells.spec.json` names the 37 cells.
- `patMvToCctsReport.tsx` runs the cement pack on those cells. The as-reported run is blocked (no
  calcination). An indicative run adds calcination at the register's unverified 0.525 t/t. Each
  conflicting table is run as a variant to size the misstatements, all in code.
- `narrative.json` holds the draft text and findings; it holds no computed numbers.
- Result: an indicative GEI close to the plant's notified baseline, quantified potential misstatements more
  than ten times the 2% threshold, and no opinion.
- Do not run it with `--conditions=react-server`: React's server build cannot drive react-pdf.
