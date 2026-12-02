---
inclusion: auto
name: ccts-detailed-procedure-core
description: Core of BEE "Detailed Procedure for Compliance Mechanism under CCTS" as published (53 pages, "Version 1.0 - July 2024", sections 1-13) and how it differs from the 45-page consultation draft held in pdfs/7772386525993811.pdf. GEI boundary and exclusions, monitoring rules (activity data, NCV, Type I/II, sampling, labs, export, RE, heat, CCUS), verification (reasonable assurance, 2% materiality, plan, site visit, findings, technical review, report), Forms A, B, E2, the GEI Target Rules 2025 and the PAT-to-CCTS mapping. Use for any CCTS calculation, verification workflow, finding, report or clause citation.
---

# CCTS Detailed Procedure, compliance mechanism (memory)

## Two versions exist. Cite the published one
- **Published**: 53 pages, cover "Version 1.0 - July 2024", sections 1 Definitions to 13 Power to Relax, Annexures I-IX (E2 form is Annexure V). Copy read from developmentaid.org (May 2025), same text as the scribd copy "BEE-CCTS". Not yet in `pdfs/`; get the official file from beeindia.gov.in.
- **Draft**: `pdfs/7772386525993811.pdf`, 45 pages, sections 1-11, "Form 1", identical to the November 2023 consultation draft hosted by ACMA. **Do not cite it as the procedure.**
- Repo citations mix both: "Clause 4(8)", "4(10)(ii)-(iii) p. 14", "3.4(1) Note p. 7" are draft numbers; "Section 5.13", "5.16", "5.20", "6.12" are published numbers. Clause references below are the published text, written as section(sub-section).

## Draft to published changes that matter
| Topic | Draft (45 p.) | Published (53 p.) |
| --- | --- | --- |
| Gases | CO2e with AR2 GWP (CH4 21, N2O 310) | **CO2 and PFCs only** (4.2(1)); AR5 GWP (CF4 6630, C2F6 11100, C4F10 9200, C6F14 7910) (Annexure I). Annexure IV lists CO2 only |
| Process emissions in 2024-27 | Excluded from first targets (3.4(1) Note) | **Included**: direct, process and indirect (4.4(1)). The notified cement baselines include calcination (their size is only consistent with it) |
| Emission factor type | Type I in first trajectory | **Type II required** for solid fuel, gaseous fuel and process emissions unless cost or technically infeasible (5(10)(iii)); liquid and gas under 10% of emissions may use actual NCV and Type I (5(10)(vi)) |
| External lab | Quarterly and monthly (conflict) | **Monthly** (5(15)(iv)); deviation under 300 J/g or 71.7 kcal/kg per IS 1350 Part 2:2022, ±2% material (5(15)(iii)); excess added to internal result "for that period" (5(15)(v)) |
| Internal lab | Not required to be accredited | NABL to ISO/IEC 17025:2017, or demonstrate competence and get NABL within 3 years (5(14)) |
| Submission | Form A and B within 3 months | **4 months** (6(1)); E2 form replaces Form 1 |
| Cement process formulas | Annexure II G.1, Eq. IX-XIII | Moved to **sector-specific MRV guidelines** to be published by BEE (5(7)(ix)-(x)); not found online yet |
| Verification | No assurance level or materiality | **Reasonable assurance** (6(3)); **materiality 2% of total reported emissions** (6(12)) |

## Boundary and calculation (published)
- Gate-to-gate, fixed for the trajectory; boundary changes need BEE approval (5(1)).
- Excluded (4.4(3)): biomass/biogenic (reported separately as a memo, 5(7)(iv)); RE; **co-processed alternate fuel per CPCB/SPCB rules** (petcoke, carbon black, petro polymer fuel, peat, dolochar are not alternate fuels); CCUS; **colony, construction, outside transport**; refrigerant leakage; captive energy exported.
- **Imported intermediate products**: notional emissions are added, as the sector guidelines specify (4.4(2)(vi)). Cement: imported clinker.
- **Equivalent product per the PAT Rules 2012 and amendments** (4.4(4)); Annexure II: cement in tonnes, crude steel, paper, olefin. The PAT equivalent-product method carries over.
- Combustion = fuel quantity x NCV x EF x OF (Annexure III Eq. IV-V); OF default 1 (5(7)(v)); OF = 1 - C(ash and gas)/C(fuel) (Eq. VI).
- NCV for solid fuel per IS 1350 (Part 2):2022 (5(9)(i)); supplier NCV for liquids and NG only with NABL test certificates (5(9)(ii)); else GCV x 0.95 solid/liquid, x 0.90 gas (5(9)(iii)).
- Type II EF (g CO2/kcal) = TC% / 100 x 44/12 x 1000 / NCV (kcal/kg); Annexure III Eq. I prints the 100s ambiguously. Total carbon by ultimate analysis, IS 1350 (Part 4/Sec 1):1974 (5(11)).
- Grid: latest CEA average EF, **the baseline-year EF applied in every compliance year, no power-mix normalisation** (5(7)(vi)). Dedicated PPA: supplier EF verified by an ACVA, else default 1.19 t/MWh (5(7)(vii)). RE zero with no-double-counting undertaking; RECs do not count (5(17)).
- Exported power deducted at weighted average **net heat rate** and fuel of own generation, else CEA EF (5(16)). Purchased and exported heat (5(18)). CCUS transfers (5(19)).
- Annexure IV coal rows differ from IPCC 2006 Table 2.2: BEE prints Other Bituminous 96.10, Sub-Bituminous 101.00, Lignite 107.00; IPCC prints 94.6, 96.1, 101.0. Escalate before choosing.
- 300 J/g = 71.7 kcal/kg implies 4.184 J/cal (thermochemical); the repo uses 4.1868.

## Monitoring (section 5, published)
- Plan within 3 months of the first trajectory, then annually within 3 months of each year; BEE reviews and approves (5(3)-(5)); 13 mandatory contents (5(6)).
- Activity data: received - moved out + opening - closing stock (5(8)(ii)).
- Sampling (5(13)(vi)-(vii)): solid fuels every 20,000 t and at least monthly; carbonates every 50,000 t and monthly; other materials every 50,000 t and quarterly; gaseous weekly. As-fired samples from auto-samplers.
- Data control: quarterly and yearly reports, segregation of duties, control activities (5(20)). BEE pro forma template (5(21)). Entity's **GHG emissions report** within 4 months with listed contents, incl. MP version, changes, per stream data, EF type, biomass memo, reduction measures (5(22)).

## Verification (section 6, published)
- Pre-contractual review: scope, competence, key info, time (6(4)). Entity supplies baseline and compliance-year pro forma, GHG report, latest MP, SOPs (6(5)).
- Strategic analysis incl. **materiality threshold** and **risk analysis** (6(6)). Team roles sent to entity before starting (6(7)).
- Verification plan (6(8)): objectives and scope; activities and schedule; team; data to review; data sampling plan; risk management plan; **data control sampling and testing plan**; interview plan.
- **At least one site visit** (6(9)).
- Assess (6(10)): IT and data flow and controls; sources and boundary; audit techniques; sampling; **MP implementation**; sampling plan representativeness; analytical procedures; **data gaps and outliers** and gap-filling methods; primary and secondary sources; methodology per stream (NCV, EF, OF); trace to primary source and plausibility; interviews; fuel and material analysis; mitigation measures; **internal lab competence**; independent technical review; formulae and factors.
- Findings (6(13)): variations, discrepancy, inconsistency, missing information, misrepresentation, data gaps, non-compliance; obtain explanations with evidence; **assess material impact**.
- Close-out (6(14)): review final data; **document reasons for differences between initial and final data**; MP conformance; reasonable assurance; records.
- Independent technical review by a **lead verifier not on the team**, before the report is issued (6(15)).
- Report (6(16)): summary and opinion; activities and conclusion incl. change vs baseline GEI; record of interactions and changes from clarifications; whether the report is free of **material misstatements** or has uncorrected misstatements or **non-conformities**; **scope limitation** when data is missing (entity has 15 days); positive opinion only if free of material misstatement. Entity fixes material issues before the report (6(17)).
- Form A by the entity, Form B and the report by the ACVA to BEE and SDA (6(20)).

## Forms and credits
- CCC issued = (target GEI - achieved GEI) x equivalent product of that year; surrendered or purchased = (achieved - target) x product (GEI Target Rules 2025, rule 6). Shortfall not met: environmental compensation of twice the average CCC price (rule 7).
- GEI Target Rules 2025 (draft G.S.R. 234(E), 16 April 2025; final notified 8 October 2025): baseline 2023-24, compliance years 2025-26 and 2026-27; 2025-26 pro rata for later-added sectors. Schedule entries give each plant's registration, baseline output, baseline GEI and two annual targets (draft schedule; confirm against the final).
- Form A: entity, registration, sector, sub-sector, ACVA, achieved GEI, production, CCC issued or surrendered, measures (year, GHG before, after, investment), undertaking.
- Form B (a)-(f): E2 data collection; reduction measures in Form A; compliance with norms; **GHG emissions report**; CCC entitlement number; professional care. Signed and dated by the authorised signatory.

## PAT M&V to CCTS mapping (see `pat-mv-report-cement-draft.md`)
| PAT M&V | CCTS |
| --- | --- |
| EmAEA, AEAs, sector expert | ACVA: lead verifier, verifiers, sector expert, independent technical reviewer who is a lead verifier off the team; team of at least 4 |
| No MEA at DC in 4 years | Impartiality (accreditation 5.5) and pre-contractual review (6(4)) |
| BEE-locked baseline pro forma | Baseline and compliance-year pro forma, GHG report, approved MP (6(5)) |
| Checklist to DC, activities chart | Verification plan with 8 parts (6(8)), team sent to entity (6(7)) |
| "15 samples to primary source" | Risk-based data sampling plan and control testing plan |
| Site visit, MoM, closing presentation | Site visit (6(9)), interview plan, record of interactions (6(16)(iii)) |
| Discrepancy tables, mostly "Nil" | Misstatements and non-conformities with material impact vs 2% (6(12)-(13)) |
| Pro forma linking and calculation errors | Formulae and factors review (6(10)(xviii)) |
| Equivalent major product | **Same method** (4.4(4)) |
| Clinker import/export energy adjustment | Notional emissions for imported intermediates (4.4(2)(vi)) |
| GCV, as-fired | NCV; Type II from ultimate analysis |
| Weighted heat rate, SEC in TOE | Emissions per stream in tCO2e; heat rate only for export deduction |
| Normalisation | None |
| ESCerts | CCC, issued or surrendered |
| DC acceptance letter | Not required; differences between initial and final data documented (6(14)(ii)) |
