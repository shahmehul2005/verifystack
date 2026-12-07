# Regulatory register

Every regulatory reference and threshold the product relies on, with its verification status
and the code that holds it. Nothing in the code is marked verified until a named person has read
it against the operative published source.

**How to verify an entry**

1. The domain reviewer reads the item against the current official document.
2. They fill in *Source*, *Verified by* and *Date* here, or correct the value.
3. An engineer updates the code location in the same pull request: remove the `TO VERIFY`
   marker, put the exact document and section in the clause string, and change the value if it
   was wrong. Update any test that asserts the unverified state.
4. Factor values are different: the platform steward cites them in the app at `/factors`. See
   [`../guides/platform-steward-checklist.md`](../guides/platform-steward-checklist.md).

Status key: **Unverified** (compiled, not read back) · **Verified** (read back; source recorded) ·
**Internal** (a product control, not a regulatory claim).

---

## 1. ADEETIE scheme parameters

These decide whether an enterprise gets money. They are hard gates.
Code: `backend/domain/packs/adeetie/scheme.ts`.

| Parameter                                | Value in code                         | Used by                  | Status     | Source | Verified by | Date |
| ---------------------------------------- | ------------------------------------- | ------------------------ | ---------- | ------ | ----------- | ---- |
| Minimum energy savings                   | 10%, achieved and sustained           | `AD-SAV001`, DPR exit    | Unverified |        |             |      |
| "Sustained" measurement window           | Not encoded                           | `AD-SAV001`              | Open       |        |             |      |
| Eligible loan size                       | ₹10 lakh – ₹15 crore                  | `AD-ELG003`              | Unverified |        |             |      |
| Maximum debt share of project cost       | 75%                                   | `AD-ELG004`              | Unverified |        |             |      |
| Interest subvention                      | 5% Micro/Small, 3% Medium             | `AD-ELG005`              | Unverified |        |             |      |
| Minimum net borrowing rate               | 2%                                    | `AD-ELG005`              | Unverified |        |             |      |
| IGEA/DPR cost reimbursement cap          | ₹75,000 Micro/Small, ₹1 lakh Medium   | DPR report               | Unverified |        |             |      |
| Cluster proximity provision              | 200 km from a notified cluster boundary | `AD-ELG002`            | Unverified |        |             |      |
| Udyam registration required              | Yes; format `UDYAM-XX-00-0000000`     | `AD-ELG001`              | Unverified |        |             |      |
| IGEA by empanelled auditor firm          | Yes                                   | Phase spec               | Unverified |        |             |      |
| DPR on the BEE template                  | Yes                                   | Phase spec               | Unverified |        |             |      |
| Implementation period                    | FY2025-26 to FY2027-28                | Scheme metadata          | Unverified |        |             |      |
| Outlay                                   | ₹1,000 crore                          | Scheme metadata          | Unverified |        |             |      |

## 2. ADEETIE notified clusters

Code: `backend/domain/packs/adeetie/clusters.ts` (`NOTIFIED_CLUSTERS`, 60 rows across 14 sectors).
Official list: <https://adeetie.beeindia.gov.in/list-of-eligible-clusters-under-adeetie-scheme>.

| Item                         | Status     | Notes                                                                 |
| ---------------------------- | ---------- | --------------------------------------------------------------------- |
| 14 Phase 1 sectors           | Unverified | `ADEETIE_SECTORS`                                                     |
| 60 cluster rows              | Unverified | Some rows came from a secondary source; the official page returned HTTP 500 when compiled |
| `CLUSTERS_VERIFIED` flag     | `false`    | Drives the "unverified" notice in the new-engagement wizard           |

To mark the list verified: correct every row against the official page, set
`CLUSTERS_VERIFIED = true`, rewrite `CLUSTER_SOURCE_NOTE`, and update the assertions in
`backend/domain/rules/adeetie.test.ts` and `backend/domain/packs/loader.test.ts`. Also change the
`info` finding text in `AD-ELG002` (`backend/domain/rules/adeetie.ts`), which says the list is
unverified regardless of the flag.

## 3. ADEETIE rule clause references

Code: `backend/domain/rules/adeetie.ts`, `ADEETIE_CLAUSE_REFS` in `scheme.ts`, citations in
`backend/domain/packs/adeetie/index.ts`.

| Rule        | Checks                                                   | Clause reference in code                                                    | Status     |
| ----------- | -------------------------------------------------------- | --------------------------------------------------------------------------- | ---------- |
| `AD-EB001`  | Billed vs metered energy within 3% (block above 9%)      | BEE General Guidelines for Energy Audit — energy balance closure            | Unverified |
| `AD-TS001`  | Baseline year has all 12 months                          | BEE General Guidelines for Energy Audit — a baseline year must be complete  | Unverified |
| `AD-CAL001` | Meter calibration valid over the reading period          | Legal Metrology / BEE audit guidelines — calibration validity               | Unverified |
| `AD-SEC001` | SEC within the plausible range for the sector            | Physical plausibility gate                                                  | Internal   |
| `AD-SAV001` | Savings meet the scheme minimum; periods comparable      | ADEETIE — minimum 10% savings, achieved and sustained                       | Unverified |
| `AD-ELG001` | Udyam number present and well-formed                     | ADEETIE — MSME must hold a valid Udyam Registration                         | Unverified |
| `AD-ELG002` | Notified cluster, or claimed ≤ 200 km                    | ADEETIE — notified cluster or within 200 km                                 | Unverified |
| `AD-ELG003` | Loan within ₹10 lakh – ₹15 crore                         | ADEETIE — eligible loan size                                                | Unverified |
| `AD-ELG004` | Debt ≤ 75% of project cost                               | ADEETIE — up to 75% debt funding                                            | Unverified |
| `AD-ELG005` | Claimed subvention matches category; net rate ≥ 2%       | ADEETIE — interest subvention and minimum net rate                          | Unverified |

## 4. CCTS rule clause references

Code: `backend/domain/rules/rules.ts`, pack citations in `backend/domain/packs/ccts/shared.ts`,
`cement.ts`, `ironSteel.ts`, `aluminium.ts`. The same string appears in the rule and in each pack;
change both. The desk review cites these same strings from one place,
`backend/domain/deskreview/clauses.ts`.

The project owner reported on 30 October 2026 that these references were confirmed against the
government source. The register records that statement; it does not name a verifier. A desk-review
check with no clause of its own is cited to the procedure as a whole and is not listed here.

| Rule    | Checks                                                       | Clause reference in code                                              | Status     |
| ------- | ------------------------------------------------------------ | --------------------------------------------------------------------- | ---------- |
| `MB001` | Opening + receipts − moved out − closing stock = consumption (0.5% warn, 2% block); formula per Detailed Procedure 5(8)(ii), bands are product policy (section 10) | BEE CCTS Detailed Procedure Clause 4(5)(ii) & Section 5.20 — Fuel stock balance reconciliation and data control activities | Verified   |
| `CV001` | NCV used where NCV is required, not GCV                      | BEE CCTS Detailed Procedure Clause 4(6) & Annexure III — Mandatory NCV basis (5% solid/liquid default if lab unavailable) | Verified   |
| `CV002` | Calorific value within the plausible range for the fuel      | Physical plausibility gate                                            | Internal   |
| `LB001` | NABL accreditation valid on the test date                    | BEE CCTS Detailed Procedure Clause 4(8)–(10) & Section 5.14 — NABL accredited lab testing and valid accreditation | Verified   |
| `TS001` | No gaps in the monthly data series                           | BEE CCTS Detailed Procedure Clause 4(5)(i)(b) & Section 5.6 — Completeness of monthly monitored data series | Verified   |
| `EF001` | Grid factor vintage matches baseline compliance freeze       | BEE CCTS Detailed Procedure Clause 4(4)(vii) & Section 5.10(vi) — CEA grid emission factor frozen at baseline year | Verified   |
| `SM001` | Sampling: coal monthly or per 20,000 t; raw material monthly or per 50,000 t | BEE CCTS Detailed Procedure Clause 4(8)(iii) & Section 5.13 — Mandatory sampling frequency (coal monthly or per 20,000 t; raw material monthly or per 50,000 t) | Verified   |
| `MT001` | Aggregated discrepancies vs 2% statutory materiality         | BEE CCTS Detailed Procedure Section 6.12 & ISO 14064-3 — 2% statutory materiality threshold on aggregate discrepancies | Verified   |
| `DEV001`| External NABL vs internal lab deviation limit                | BEE CCTS Detailed Procedure Clause 4(10)(ii)–(iii) — NABL external vs internal lab deviation limit (±71.7 kcal/kg for coal per ISO 1928, ±2% for material) | Verified   |
| `REC001`| Renewable energy claims exclusion for RECs                   | BEE CCTS Detailed Procedure Clause 4(12)(iii) — Exclusion of Renewable Energy Certificates (RECs) from renewable energy claims | Verified   |
| `BIO001`| Exclusion of biogenic CO2 emissions from compliance total    | BEE CCTS Detailed Procedure Section 5.17 — Exclusion of biogenic CO2 emissions from compliance total | Verified   |
| `EXP001`| Power export emissions deduction                             | BEE CCTS Detailed Procedure Clause 4(11) / Section 5.16 — Net power export emissions deduction | Verified   |

## 5. CCTS sector definitions

Code: `backend/domain/packs/ccts/remaining.ts`. Each item changes the GEI denominator or which
emissions are counted, so a wrong definition silently misstates intensity.

| Sector             | Item to confirm                                                                    | Status     |
| ------------------ | ---------------------------------------------------------------------------------- | ---------- |
| Chlor-Alkali       | Equivalent product (NaOH equivalent); process emissions supplied as tCO2e          | Unverified |
| Pulp & Paper       | Equivalent paper sub-grade weighting; biogenic treatment of black liquor           | Unverified |
| Fertilizer         | Urea equivalent weighting; ammonia feedstock as mass-balance tCO2e                 | Unverified |
| Petrochemicals     | Sub-sector equivalent product (olefins, polymers, aromatics, fibre)                | Unverified |
| Petroleum Refining | Crude throughput vs CWT denominator; hydrogen production emissions                 | Unverified |
| Textiles           | Spinning / composite / processing weighting                                        | Unverified |

ADEETIE sector packs (`packs/adeetie/index.ts`) carry similar notes for product units in
Ceramics, Chemicals, Fisheries, Food Processing, Glass & Refractory, Pharma and Textiles.

## 6. Reference factors

Code: `backend/domain/factors/index.ts`. Every factor ships with `verified: false`. The platform
steward cites or corrects them in the app; verification is stored per organisation in
`factor_verifications`.

| Group                   | Factor IDs                                                                                     | Source in code                         |
| ----------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------- |
| Grid electricity        | `cea_grid_ef` (FY2024-25, FY2025-26)                                                           | CEA CO2 Baseline Database              |
| Fuel combustion         | `ef_coal_bituminous`, `ef_coal_subbituminous`, `ef_lignite`, `ef_natural_gas`, `ef_furnace_oil`, `ef_diesel`, `ef_petcoke`, `ef_coal_coking`, `ef_coke_oven_coke`, `ef_lpg`, `ef_naphtha`, `ef_refinery_gas`, `ef_charcoal` | IPCC 2006 GL Vol.2 Table 2.2 |
| Process emissions       | `ef_prebaked_anode`, `ef_pfc_anode_effect`, `ef_clinker_calcination`, `ef_steel_reductant_carbon`, `ef_ammonia_feedstock`, `ef_hydrogen_process` | IPCC 2006 Vol.3, CCTS Detailed Procedure |
| Energy content (ADEETIE)| `ec_coal_indian`, `ec_coke`, `ec_png`, `ec_lpg`, `ec_furnace_oil`, `ec_furnace_oil_volume`, `ec_diesel`, `ec_biomass_briquette` | BEE General Guidelines for Energy Audit; supplier GCV declarations |

Plausibility ranges (`NCV_PLAUSIBLE_RANGE`) and the 5% default materiality are internal controls,
not regulatory values.

## 7. Regulatory citation corpus

Tables: `regulatory_documents`, `regulatory_chunks`. The only corpus ingested so far is the
synthetic Foundry and Cement set from `backend/domain/citations/corpus.ts` (titles contain
`[SYNTHETIC]`, URLs use `example.invalid`). It must be deleted before any client sees a citation.

| Document to ingest                                   | Scheme  | Sector       | Status    |
| ---------------------------------------------------- | ------- | ------------ | --------- |
| ADEETIE operational guidelines (current edition)     | ADEETIE | General      | Not held  |
| CCTS Detailed Procedure for Compliance Mechanism     | CCTS    | General      | Not held  |
| Cement sector methodology                            | CCTS    | Cement       | Not held  |
| Foundry sector notes                                 | ADEETIE | Foundry      | Not held  |
| ADEETIE notified cluster annex                       | ADEETIE | General      | Not held  |

The retrieval threshold `MIN_RETRIEVAL_COSINE = 0.28` (`citations/types.ts`) is a starting
guess. Tune it against 15–20 labelled rule → clause pairs once real documents are in.

## 8. ECM library

Table: `ecm_library`. Empty. Rows come only from a published BEE sector ECM guide, reviewed and
signed by the domain reviewer. Format: [`../guides/auditor-onboarding.md`](../guides/auditor-onboarding.md) §4.

| Source guide | Sector | Rows | Reviewed by | Date |
| ------------ | ------ | ---- | ----------- | ---- |
|              |        |      |             |      |

## 9. Open items from DFD v3.1

Each of these was left unbuilt or conservative because the source is not in hand. Do not fill
them in from memory.

| Item | What the product does now | Needed to close | Status |
| ---- | ------------------------- | --------------- | ------ |
| Which schemes require an independent technical review | CCTS packs: on, citing the BEE ACVA accreditation procedure (v1.0, July 2024) 4.4.3, 4.4.4 and 5.4.3 (each validation or verification is reviewed by someone outside the team). ADEETIE packs: off, no source yet. The loader refuses to switch it on without `technical_review_source`. A reviewer's request for changes blocks sign-off whether or not the pack requires review. | ADEETIE: the scheme document and clause. CCTS: confirm the accreditation procedure applies to every CCTS engagement, not only first accreditation | Partly resolved |
| CCTS cement sampling frequency | `SM001` and the `sampling_plan` slot use coal monthly or per 20,000 t, raw material monthly or per 50,000 t (Detailed Procedure 5.13). The monitoring plan compliance tracker, read from a small screenshot, shows coal daily or per shift, liquid quarterly, gaseous monthly. The two may describe different things (sampling versus analysis). | The Detailed Procedure text for 5.13, read against the tracker row | Open |
| Monitoring plan template sector list omits Fertilizer | The BEE template deck lists eight sectors; the accreditation procedure lists Fertilizer. `CCTS-FERTILIZER-v1` exists. A Fertilizer plant may have no matching BEE monitoring plan template. | BEE confirmation that the template covers Fertilizer | Open |
| Engagement acceptance declaration (CCTS) | `engagement_acceptances` holds a versioned declaration: advised on the monitoring plan (5.5.9, decline), consultancy ownership link (5.5.10, decline), other relationship or threat (5.5.8, 5.5.5, allowed only with written safeguards), contract in the agency's name (6.6.2), contract review justification (6.6.3), sector in accredited scope (3.5). CCTS sign-off is refused until the latest version is cleared. The product records the declaration and checks that safeguards are written; it does not judge them. Wording of 5.5.9 is "should not", treated here as a stop. | Confirm with an ACVA that "should not" is a bar and not a flag, and which relationships beyond those listed count under 5.5.8 | Open |
| Grid factor frozen at the baseline year (EF001) | The CEA grid factor is fixed at the entity's BEE-approved baseline year (Detailed Procedure 5.10(vi); monitoring plan template "fixed at baseline year; no normalization"). `EF001` now compares the factor vintage with the engagement's `baseline_year` (migration 0029, optional on the wizard) and is silent when none is recorded. It used to compare with the compliance year, which warned on a correct factor. Pack vintages are still hard-coded: cement `FY2024-25`, every other CCTS pack `FY2025-26`. | Which vintage each sector pack should price at, or a pack that takes the vintage from the baseline year; the CEA database vintages that exist | Open |
| Cement biomass and alternative fuel stream (`afr-biomass`) | Counted in the total with the placeholder charcoal factor (`ef_charcoal`, 112 tCO2/TJ, unverified). The pack's own BIO001 clause (5.17) excludes biogenic CO2, and the monitoring plan template reports biomass separately and treats alternate fuels as excluded only where CPCB or SPCB rules are met (petcoke is not an alternate fuel). Tyre chips and RDF are partly fossil. The run now warns when the stream is bound (`reviewNote`); no number changes. | A domain decision per fuel: biogenic share, fossil share, and whether the exclusion applies | Open |
| Type II (measured) emission factors and uncertainty | The engine prices every fuel with Type I IPCC defaults. The BEE monitoring plan lets an entity declare Type II (actual carbon content or factor, with analysis, sampling and frequency) and records measurement uncertainty per instrument. A plant on Type II is on a different basis from the run, and the desk review does not compare the plan's declared factor type with the pro forma. | The Detailed Procedure rules for Type II factors, and a way to read the plan's declared type | Open |
| Record retention | An ACVA keeps records of verification, competence and impartiality for at least 3 years from completion (accreditation procedure 6.2.1). Audit events, facts, runs, sign-offs, reviews, plans and acceptances are append-only. Operational purge (`verifystack.allow_purge`) has no guard against removing an engagement less than 3 years after sign-off, and the privacy page promises no period. | A retention rule for purge and offboarding, and the wording the privacy page should carry | Open |
| Clinker factor range (desk review `clinker_factor_range`) | Fails a clinker factor of 0 or above 1: a physical bound taken from the PAT pro forma definition (clinker used per tonne of that cement). Not a scheme threshold. | None for the bound. The CCTS pro forma's own factor definition to confirm | Internal |
| Monitoring plan approval before verification | The cement pack asks for the approved monitoring plan as a submission-gate evidence slot. The tracker row that says approval must precede verification (s.5(5)) was read from a screenshot. | The Detailed Procedure s.5 text | Open |
| DPR financial ratios and thresholds (NPV, IRR, DSCR, debt-equity) | Not computed. `SAVINGS_DPR` reports savings and simple payback from recorded rupee savings, and says what it does not compute. | The BEE DPR template and the thresholds it uses | Open |
| CCTS annual-cycle stage list | No stage list on CCTS packs; the tracker does not appear. An 11-stage candidate drawn from a real PAT M&V audit is in `docs/product/ccts-workflow-alignment.md` section 2. | The CCTS process, to define with a domain reviewer | Open |
| Which Detailed Procedure is the source | `pdfs/7772386525993811.pdf` (45 pages, sections 1-11, "Form 1") is the November 2023 consultation draft, the same text ACMA hosts as a draft. The published procedure is 53 pages, "Version 1.0 - July 2024", sections 1-13, E2 form (copy read from developmentaid.org). Code cites both numbering schemes; `clauses.ts` marks all as verified. Differences that change code are listed in `docs/product/ccts-workflow-alignment.md` section 0 and `.kiro/steering/ccts-detailed-procedure-core.md`. | The official BEE file in `pdfs/`, and a re-citation pass | Open |
| GHGs covered and GWP | No GWP table in `factors/`. Published procedure: CO2 and PFCs only (4.2(1)); AR5 GWP, CF4 6630, C2F6 11100, C4F10 9200, C6F14 7910 (Annexure I). The draft had CO2e with AR2 (CH4 21, N2O 310); the training sheet's NG boiler example still adds CH4 and N2O. | Confirm against the official file | Open |
| Process emissions in FY2024-25 to FY2026-27 | Waiver removed (ADR 0027): calcination is required in every year in the cement pack and the desk review. The published procedure (4.4(1)) includes process emissions, and the GEI Target Rules 2025 schedule baselines include them (the schedule's cement baselines are of a size that only includes calcination). Supersedes the "Process (calcination) CO2 and the 2024-27 intensity basis" row below. | Confirm against the official BEE file | Resolved in code, pending source check |
| Exported electricity deduction | `electricity_export` stream in kWh, subtracted at the factor of own generation (`exportedElectricity.generationFactor`, 5(16)(ii)) or the CEA factor (5(16)(iii)) with a warning that WHR export is overstated at the grid factor. The old tCO2e path `process.exportedPowerDeduction` is retired and stops a run. The factor from net heat rate and fuel is supplied as a fact, not computed. | A method to compute the generation factor from net heat rate and the fuel mix | Open |
| Grid factor vintage for cement | Cement pack now prices grid power at FY2023-24, the GEI Target Rules 2025 baseline year (5(7)(vi)): CEA CO2 Baseline Database v20.0 (Dec 2024) Table S weighted average 0.727 t/MWh, read from a mirror copy, `verified: false`. Other CCTS packs still use FY2025-26. | Steward to verify 0.727 against the CEA original and move the other packs | Open |
| Site visit in a CCTS verification (resolved) | Plans for CCTS engagements require at least one visit; the waiver is not accepted or offered (`planOptionsForScheme`, ADR 0027). | None | Resolved in code |
| Type II emission factors required | Published 5(10)(iii): Type II for solid fuel, gaseous fuel and process emissions; Type I only for unreasonable cost or technical infeasibility; liquid and gas under 10% may use actual NCV with Type I (5(10)(vi)). The engine has Type I only. | Engine support for carbon content, and the plan's declared type | Open |
| Annexure IV coal rows | BEE's table prints Other Bituminous 96.10, Sub-Bituminous 101.00, Lignite 107.00 tCO2/TJ (both versions). IPCC 2006 Table 2.2 gives 94.6, 96.1, 101.0. `ef_coal_subbituminous` is 96.1. | Which column the procedure intends | Open |
| Process factors marked verified | `ef_clinker_calcination` (0.525, IPCC2006) and `ef_raw_meal_calcination` (0.440, cited to "BEE Cement PAT-2 Normalization Rules") are `verified: true`. PAT normalisation has no CO2 factor; 0.44 is the CaCO3 factor in Annexure IV, which applies to carbonate mass. | A steward to re-verify or revert to `verified: false` | Open |
| External lab frequency and the 71.7 band | Published 5(15)(iii)-(v): monthly NABL comparison, under 300 J/g or 71.7 kcal/kg per IS 1350 Part 2:2022, excess added "for that period". Supersedes the quarterly reading in the 71.7 rows below. Internal lab must be NABL or show competence, NABL within 3 years (5(14)). | Update `clauses.ts` and the open sign question | Open |
| Submission deadline | Published 6(1) and 5(22)(i): Form A, Form B, verified GHG report and pro forma within four months of year end. Draft said three. | None for the number | Confirmed (published text) |
| Verification materiality and assurance | Published 6(3): reasonable assurance; 6(12): materiality 2% of total reported emissions. Matches `CCTS_MATERIALITY_PCT`, which cites "Section 6.12". | Supersedes the 2% row below once the official file is in `pdfs/` | Confirmed (published text) |
| Finding classification | Published 6(13)-(16): misstatements (material or not, corrected or not), non-conformities, scope limitation (entity has 15 days). The product has three finding producers with different severities and no misstatement/non-conformity distinction. CAR/CL/FAR are ISO 14064-3 practice, not in the procedure. | Domain decision on one finding model and the request names an ACVA uses | Open |
| ISO 14064-3:2019 conformance | Gap analysis in `docs/product/iso-14064-3-gap-analysis.md`, built from ISO's preview (clause list) and two programmes that restate the standard (TCR GVP 3.0 draft, ICR V&V spec). Main gaps: no level of assurance, objectives, criteria or materiality on the engagement; risk not split into inherent, control and detection; no finding types or aggregate misstatement against the entity's statement; no opinion type; nothing after sign-off. | A purchased copy of ISO 14064-3:2019 and ISO 14065:2020 to confirm sub-clauses | Open |
| ISO 14064-3 edition an ACVA follows | The text held is IS/ISO 14064-3:2006 (BIS adoption, 2009). ISO lists the 2006 edition as withdrawn and revised by 14064-3:2019. The accreditation procedure requires ISO 14065:2020 (paired with 2019) and "ISO 14064-1/2/3" lead verifier certificates with no edition. Workflow alignment against the 2006 text and its Annex A: `docs/product/iso-14064-3-workflow-alignment.md`. | BEE or NABCB confirmation of the edition; a copy of 14064-3:2019 | Open |
| CCTS data sampling plan method | Published 6(8) asks for a data sampling plan and a data control sampling and testing plan but sets no method or size. ISO 14064-3:2006 A.2.4.6 describes a risk-based approach; PAT M&V practice traced a fixed count of records to primary source. Built (ADR 0029): per source, inherent and control risk combine to low/medium/high; sample = 10/20/40% of the population, at least 3, overridable with a reason. Errors are projected by ratio estimate (net error over reported value in the tested records, times the source's recalculated emissions). Both are product policy. | ACVA or BEE view on an expected method and size | Internal, open |
| CCTS engagement team checks | Built from the accreditation procedure: team of at least four not counting the reviewer (5.4.6); lead verifier AEA + ISO 14064 LV (Table 3); verifiers CEA + ISO 14064 LV; sector expert with at least 10 years, may be a member (Table 3, 5.4.6); reviewer off the team with the lead's credentials (4.3.3, 4.4.3-4.4.4); external experts need a written agreement (5.4.2). Table 3 sets agency minimums; applying the credential rules per engagement is our reading. | ACVA confirmation that the per-engagement reading is right | Internal, open |
| CCTS sign-off conduct checks | Team roles sent to the entity before work starts (6(7)) and at least one site visit completed (6(9)) must be on record before sign-off. A draft report for factual review (ISO A.2.9.1.3) is recorded but not required, because 6(17) has its own route. | — | Built |
| CCTS materiality on total or per category | Desk review applies 2% to total direct plus indirect, as the published 6(12) reads ("total reported emissions"). ISO 14064-3 programmes such as TCR apply the threshold separately to direct and indirect and never net across them. Decision (product owner): the opinion's materiality assessment always tests the total and, by default, also tests direct and indirect each at the same percentage (ADR 0028). This is stricter than 6(12), never looser. The desk review still tests the total only. | BEE view on whether per-category testing is expected | Decided in-app, BEE confirmation open |
| Entity acceptance of the verification report | The PAT M&V report annexes an acceptance letter from the plant. The published procedure asks for the record of interactions (6(16)(iii)) and documented reasons for differences between initial and final data (6(14)(ii)), and names no acceptance letter. | An ACVA's view | Open |
| ADEETIE stage list | Taken from the DFD (EOI, IGEA, DPR draft, review, final, loan, M&V, closed). Moving a stage unlocks nothing. | Confirm against scheme operating guidance | Unverified |
| Sampling regime for low-risk values | Firm policy: 0.1 / 0.2 / 0.4 by plan risk, 0.2 default, minimum of three values. | If a scheme prescribes a sampling method, it replaces this | Internal |
| Scheme or portal submission templates (Form B, ICM, BEE) | One generic package, flagged `layoutUnverified`, stated in its README. | A real template and a sample accepted by the portal | Open |
| CBAM embedded emissions method | Structure only (`EMBEDDED_EMISSIONS`). No engagement can be opened. | The method, default values and the verification rules | Open |
| Green hydrogen intensity method | Structure only (`H2_INTENSITY`). No engagement can be opened. | The scheme's boundary, intensity definition and threshold | Open |
| Third-party evidence formats | Only VerifyStack's own evidence-pack format is imported. | A real sample from each external system | Open |
| Offline capture for fieldwork | A small browser queue with idempotent sync. | Confirm with verifiers that they need it | Open (user validation) |
| Entity response period | 14-day default, editable per issue. A firm default, not a scheme period. | Scheme period, if one exists | Internal |
| Coal GCV band, internal lab vs NABL (71.7 kcal/kg) | Enforced by `gcv_nabl_corroboration` as a pass/fail band, cited to Clause 4(10)(ii)-(iii) (rule `DEV001`, section 4). See the 71.7 rows below for what stays open. | Superseded. The clause is now in section 4 | Closed |
| Desk review cell band (0.5%) | Used only to compare one rounded cell with another, such as OPC 0.1 t. The opinion uses the 2% aggregate, not this band. | A band the scheme sets, per quantity | Internal |
| Equivalent product includes a clinker-export term (`B7/B13`) | The pro forma and Form 1 include it; the desk review recomputes it as the workbook defines it. | Confirm the term against the sector procedure | Open |
| Fuel oil in the cement pack | `furnace-oil` stream added, bound to `furnaceOil.quantity` and `furnaceOil.calorificValue` from the pro forma's GHG sheet. The engine prices it with `ef_furnace_oil` (IPCC 2006, 77.4 tCO2e/TJ, `verified:false`). The Shyamrock workbook uses 77.649 ("Annexure IV + GWP"), so the run's fuel-oil CO2 differs from the workbook's by about 0.3%. Same pattern as coal (96.1 against 96.586). | Confirm which factor CCTS requires for fuel oil, and whether the engine should use the workbook's own | Open |
| Petcoke and other fuels with no pro forma cell | A run leaves them out. Desk review reports `petcoke_cell` and `source_profile` until the plant states the quantity and factor. | Domain decision: add a petcoke stream, or state the pro forma does not carry it | Open |
| Desk review resolution states (resolved, accepted with explanation, unresolved immaterial, unresolved material, scope limitation) | `desk_resolutions` records the verifier's choice. Material and scope limitation hold sign-off through a block finding; accepted with explanation closes the finding with the reason logged; immaterial leaves it open without holding sign-off. The five names come from the cross-check DFD (CCTS 6.12, 6.13, 6.15), not from text this repo holds. | Confirm the names and the sign-off effect of each state with an energy auditor | Open |
| Annual figures resting on one month of evidence | Desk review reports `coverage_*` failures; it does not decide whether annualising is acceptable. | The scheme's rule on data coverage per parameter | Open |
| CCTS verification materiality, 2% of reported emissions | Desk review `materiality_aggregate` uses 2% of total reported direct and indirect GHG, taken from the ICAI-hosted copy of the CCTS Detailed Procedure. The 5% ISO 14064-3 figure recorded against MT001 in this register is not this threshold. | Confirm the 2% threshold against the BEE original | Open |
| Coal GCV ±71.7 kcal/kg as a pass/fail band | `gcv_nabl_corroboration` fails when the NABL and internal results differ by 71.7 kcal/kg or more, cites p. 14 of the Detailed Procedure, and does not replace the sample-frequency rule. It states the clause remedy (the excess is added to the internal lab parameter for that quarter) and does not apply it. | Three readings the text leaves open: the sign of the "difference" added back; whether the test is per quarter (clause 4(10)(i) and (v) disagree on quarterly and monthly samples); and what is compared when the NABL certificate covers a different period from the internal log | Open |
| Process (calcination) CO2 and the 2024-27 intensity basis | The Detailed Procedure, Section 3.4(1) Note, p. 7, sets the first targets on direct energy and indirect emissions and defers process emissions. A cement run therefore does not require a calcination figure when the compliance year falls in FY2024-25 to FY2026-27 (`FIRST_TRAJECTORY_PROCESS_BASIS`). It still counts a figure the plant supplies, adds a warning that says so, and changes no number. A year outside the window, or one that cannot be read, requires calcination as before. | Reading of "2024-27" as FY2024-25, FY2025-26 and FY2026-27; whether the achieved intensity should also exclude process emissions in those years, not only the requirement to supply them; the basis for the baseline year FY2023-24 | Open |
| Calcination methods are alternatives | The pack binds two calcination methods (clinker-based and raw-meal-based, Annexure II.G Eq. VIII-XIII, pp. 27-29) as `requiredGroup: "calcination"`. A run needs exactly one, and refuses a run that supplies both, since counting both would double the process CO2. | Confirm that one method must be chosen per plant and per year, and not used side by side | Open |
| The Note applied to other sectors | Applied to cement calcination only. Other sectors' `process_direct` streams are unchanged and stay required. | Whether the Note covers every sector's process emissions, or only those the cement pack lists | Open |
| Desk review evidence-period check | `evidence_period` compares the first and last dates of each dated series (SCADA, CPP, petcoke and coal log, lab samples) with 1 April to 31 March of the compliance year, and fails when any series reaches outside it. A free-text compliance year that cannot be read as a financial year makes the check not applicable. | Whether the scheme accepts evidence from an adjacent period, and under what conditions | Open |
| Desk review formula integrity | Compares the formulas in the plant's workbook with the templates this repo holds (`CEMENT_PROFORMA_FORMULAS`), and checks a cell against the template for the layout it matches. It reports an overwritten or missing formula; it does not decide whether an altered formula is wrong. | Sample pro formas from other plants, to extend the layout templates | Open |
| Canonical registry, cement first cut (clinker production, coal GCV, grid electricity import) | `backend/domain/registry/cement.ts` defines each quantity once, with the span, unit and basis each name carries, status `provisional`. It sets no numeric range and changes no calculation. | A domain reviewer to confirm each entry's scope and basis against the Detailed Procedure and the sector pro forma instructions | Open |
| Clinker production, annual pro forma cell | Registered as clinker produced, in tonnes. The pack has no clinker input; its `production` binding is equivalent product. Whether the Clinker Production cell is clinker produced or consumed is not stated by the workbook. | The pro forma instructions for that row | Open |
| Coal GCV, pro forma cell basis | The cell states no basis. Desk review compares it with an internal log on the as-fired basis and a NABL certificate that may be on another. The pack's kiln-coal stream defaults to MJ/kg; the pro forma states kcal/kg. | The basis the procedure requires the annual GCV on, and which unit the stream should take | Open |
| Evidence comparison band (typed reading against Workbench fact) | `evidence_nabl_gcv` reuses desk review's 0.5% cell band, compares a typed figure with a fact read from the same document, and warns. A firm default, not a scheme figure. Different spans are never compared. | If the scheme sets a tolerance between two readings of one document, it replaces this | Internal |
| Quarters of the compliance year | The normaliser reads "Q3 2023-24" as October to December 2023, a quarter of the Indian financial year (April to March), and refuses a quarter with no year. Clause 4(10)(i) speaks of quarterly external tests without defining the quarters. | The procedure's definition of a quarter for sampling and for the NABL reconciliation | Open |
| Grid import, gross or net of export; kWh or kVAh | Registered as active energy in kWh. Sheet 2 carries export separately and `sheet2_export` checks it is deducted. A bill may print kVAh, which is not active energy. | Whether the Grid Import cell is gross or net of export, and what a bill printing kVAh may be converted from | Open |
| Extractor regulatory label list (`regulatory_value`) | `services/extractor/pipeline.py` (`_REGULATORY_RE`) flags a reading `needs_review` and `regulatory` when its label or field path names an emission factor, `EF`, GWP, global warming potential, an NCV/GCV conversion factor, a conversion factor, a default value, a target, a trajectory or a threshold. The web app lowers a flagged field's confidence below the review threshold, so it goes to human review. The list is a working guess, not read from a scheme document. | A named domain reviewer to confirm which labels count as regulatory values, and to add any the procedure uses that are missing | Open |
| Real BEE PAT Form-Sb workbook (extractor pro forma parser) | The repository holds no copy of the workbook. `services/extractor/proforma.py` finds the Baseline and Assessment columns with header patterns in one constant. The wording is assumed and the tests use a two-column workbook generated with openpyxl. | A real Form-Sb sample, to confirm the header wording and add a fixture | Open |

## 10. Internal controls added with DFD v3.1

Product controls, not regulatory claims. They can be changed without a regulatory review, and any
change is a code change with a test.

| Control | Value | Code |
| ------- | ----- | ---- |
| Bulk-accept confidence floor (the same `CONFIDENCE_POLICY.reviewBelow` extraction already uses) | 0.9 | `domain/extraction/schemas.ts` |
| Bulk-accept batch limit | 500 values | `domain/triage/risk.ts` (`MAX_BULK_BATCH`) |
| Comparison tolerance (declared vs extracted) | 0.5% | `domain/compare/declared.ts` (`DEFAULT_TOLERANCE`) |
| Response link limits | 5 files of 10 MB; 20 requests per IP per 15 min; 30 per link per hour | `app/api/respond`, `lib/rateLimit.ts` |
| Fieldwork rate limit | 300 per 10 min per user | `lib/rateLimit.ts` |
| Evidence bundle cap in the package | 120 MB, beyond which files are indexed only | `lib/data/submissionPackage.ts` |
### Desk review controls

Working defaults the desk review uses where the procedure sets no band. None is a regulatory
claim and none is verified. The regulatory thresholds the desk review also uses (2% materiality,
coal GCV sample frequency) stay open in section 9 until a named person
confirms them.

| Control | Value | Code |
| ------- | ----- | ---- |
| Band for cross-document ties (DPR vs SCADA, SCADA vs monthly report, Form 1 recompute, evidenced total vs annual cell), reused from the declared-vs-extracted tolerance | 0.5% | `domain/deskreview/cement.ts` (`T`) |
| Rounding bands on tonnes and kWh ties | 0.5 t, 1 kWh | `domain/deskreview/cement.ts` (`TONNE_BAND`, `KWH_BAND`) |
| A month is thin when it has under half the rows of the series' typical month, on a series with at least 10 rows in a typical month | 50%, 10 rows | `domain/deskreview/engine.ts` (`THIN_MONTH_SHARE`, `DAILY_SERIES_MIN_ROWS`) |
| Slashed dates in a workbook are read day-first | dd/mm/yyyy | `domain/deskreview/engine.ts` (`isoDate`) |
| A figure typed from a PDF needs its source document and page | required | `app/api/desk-review/readings/route.ts` |
| GCV cell rounding band, when a caller passes one | 0 by default; not used by the desk review | `domain/crosscheck/tieout.ts` (`checkGcvRule`) |
| The smallest box a snip may have, as a share of the page | 0.5% of the page in each direction | `domain/deskreview/snip.ts` (`MIN_SIDE`) |
| Cited pages bound into a binder, and the largest cited file bound in | 60 pages; 30 MB | `domain/submission/binder.ts` (`maxEvidencePages`), `app/api/desk-review/binder/route.ts` |
| Calendar desk review and its binder: a stream's 12-month roll-up agrees with the pro forma annual figure within this share (advisory above 1% on the page) | 5% | `domain/calendar/binderSchedule.ts` (`CALENDAR_INQUIRY_PCT`), `desk-review/calendar-desk-review.tsx` |
| Fuel stock balance bands (calendar desk review and `MB001`): residual against implied consumption. The formula is Detailed Procedure 5(8)(ii); the bands are not BEE text | within 0.5% reconciles, up to 2% advisory, above 2% inquiry | `domain/calendar/stockBalance.ts` (`STOCK_RECONCILED_PCT`, `STOCK_ADVISORY_PCT`), `domain/rules/rules.ts` (`stockBalanceRule`) |
| Moved out with no reading counts as zero in the stock balance, and the page says "none recorded" | 0 t | `domain/calendar/stockBalance.ts`, `domain/rules/fromFacts.ts` |
| A month's opening stock must equal the previous month's closing stock; a difference is shown for a stock adjustment record | 0.001 t | `domain/calendar/stockBalance.ts` (`continuityBreaks`) |
| Stock streams exist for coal, imported coal and petcoke only. Biomass/AFR, FO, HSD and gas stock labels are left unmapped rather than placed in consumption | 3 fuels | `domain/calendar/streams.ts` (`STOCK_FUELS`), `services/extractor/streams.py` |
