---
inclusion: auto
name: pat-mv-report-cement-draft
description: Memory of a real PAT Cycle-7 M&V (monitoring and verification) audit report for an Indian cement plant (PAT Cycle-7, 2024-25, draft by an empanelled accredited energy auditor; plant and auditor not named). Report chapter structure, verification steps, team, document-to-parameter evidence tables, data sampling, sign-off artefacts, and the internal inconsistencies found in the draft. Use when designing the CCTS verification workflow, verification plan, report template, evidence requests, desk-review consistency rules, or when mapping PAT M&V practice onto CCTS ACVA verification.
---

# Real PAT M&V audit report, cement (memory)

Source: a confidential client draft held locally in `pdfs/` (gitignored). Never commit it, and never name the plant, the auditor or their staff in the repo. "Monitoring & Verification Audit Report, PAT Cycle-7 (2024-25)" for a Designated Consumer in the cement sector, by a BEE empanelled accredited energy auditor firm. Baseline year 2018-19, assessment year 2024-25.

## Read this first
- This is **PAT**, metric SEC in TOE per tonne of equivalent cement. It is not a CCTS report. Its value for us is the **workflow, the report skeleton and the evidence practice** a real verifier follows. Never port PAT numbers, normalisation, TOE conversion, heat-rate constants or ESCerts into CCTS calculations (see `pat-cement-proforma-form-sb.md`).
- It is a **draft** with many errors (listed below). Treat its numbers as test material for consistency checks, never as reference values.
- Plant type (for orientation only): single dry-process precalciner kiln with a small WHR unit and no CPP, DG backup, OPC and PPC, fuels Indian and imported coal, solid and liquid waste, FO, HSD. Fuel GCV by bomb calorimeter in a NABL-accredited QC lab, plus monthly third-party NABL analysis. Do not record capacities, dates or registration numbers here: with the public GEI Target Rules schedule they identify the plant.

## Chapter skeleton of a PAT M&V report (BEE format)
1. Acknowledgement and study team (name, qualification, AEA/EmEA registration number, experience, sector).
2. Executive summary sheet: one table of baseline SEC, achieved SEC without and with normalisation, target SEC, ESCerts.
3. Verifier introduction: firm, BEE registration, **undertaking of independence** (no Mandatory Energy Audit at the DC in the last 4 years), team with roles, declaration annexed.
4. DC introduction: sector and sub-sector, address, energy manager (EM registration no.) and authorised signatory.
5. Background (scheme), purpose of verification, approach and methodology, work order, period of verification, team composition, assignments, activities chart (person, role, activities, days), minutes of meetings, **checklist of documents sent to the DC before the visit**, definitions (baseline choice rule).
6. Baseline vs assessment year: capacity (with source, environmental consent), production with opening/closing stocks of clinker and cement, clinker factors, energy consumption, inclusions and exclusions, raw material and additives, each fuel (FO, HSD), kiln start/stop and performance indicators.
7. Data reports by the DC: Form 1 submission dates per year, three-year production, electricity, thermal energy and SEC tables, list of energy conservation measures (ECMs) with photos.
8. Measuring equipment and calibration: meter list with equipment ID, frequency, calibrated by (third party or internal). Section-wise meters at PCC/MCC level.
9. Energy scenario: WHR/CPP performance (capacity, generation, APC, heat rate, running hours, PAF, PLF), process heat balance of kiln, energy share by source, section-wise electricity, gate-to-gate boundary and SEC.
10. Thermal power plant heat rate (N/A here).
11. Process and fuel: process flow diagram vs baseline, changes in equipment, process, technology, product mix, raw material quality parameters, conversion factors, fuel handling, by-product fuels, fuel analysis (internal and external, as fired), SOP for lab analysis.
12. Mass and energy balance (clinker balance: cement x CF vs clinker produced, adjusted for stock and trade).
13. **Pro forma verification**: linking and calculation errors, discrepancies, baseline data verification (documents per parameter), assessment-year verification (documents per parameter), parameters arrived by calculation, disaggregated parameters, **data sampling** (number of samples traced to primary source, list of primary and secondary documents), discrepancies.
14. Normalisation factors (PAT only, out of scope for CCTS).
15. Gate-to-gate boundary diagram, inclusion and exclusion of colony, mines and other activities.
16. Conclusions and recommendations (achieved vs target, certificates).
17. Documentation and annexures: annual production, power, generation reports; fuel and raw material quality (quarterly external lab); start/stop documents; quarterly, yearly and end-of-cycle reports; minutes; signed Form 1 with source data; sector pro forma; signed summary sheet; Form A and Form B copies; **verification report acceptance letter from the DC**; declarations signed by DC and verifier; work order copy.

## Verification steps the verifier states
1. Review baseline data submitted to BEE (Form 1, pro forma, baseline audit report); check correctness, completeness, interpretation, formulae.
2. Review assessment-period data (Form 1 for three years, Forms 2 and 3), boundary changes, inclusions/exclusions, records kept at the DC.
3. Review implemented ECMs on site and their savings.
4. After the DC confirms verified values, compute certificates and complete Form A and Form B.
Process around the steps: work order, BEE releases the locked pro forma, checklist sent to DC, inception meeting, site visit with interviews, closing presentation of outcomes, documents signed by team and DC, acceptance letter.

## Evidence practice worth reusing (maps to CCTS)
| Parameter | Primary source named in the report |
| --- | --- |
| Installed capacity | Consent to operate (pollution control board) |
| Production, stocks, clinker trade, additives | Daily Factory Report (DFR) from ERP/MIS, monthly |
| Grid import | DISCOM meter reading and monthly bills |
| WHR/CPP generation, APC | Form C-2 generation tax return, monthly WHR report |
| Colony and other power | Power report |
| Kiln and CPP fuels | DFR |
| Liquid fuels (FO, HSD, liquid waste) | Indice/consumption report |
| Clinker factor | Calculated from DFR |
| Fuel analysis (as fired) | QC fuel analysis report and third-party NABL report, daily/monthly |
| Bomb calorimeter calibration, sampling method | Internal document |
- Data sampling: "fifteen data samples verified up to primary source", with primary sources (consent, DFRs, generation returns, bills, purchase orders for ECMs, lab and NABL reports) and secondary sources (EMS, kiln shift log register). The report states no basis for the sample size. CCTS requires a data sampling plan in the verification plan, so ours must record the basis.
- Meter list with equipment ID, calibration frequency and who calibrated is a standard exhibit.

## Inconsistencies in this draft (test cases for desk-review rules)
- Executive summary says the target was surpassed and ESCerts are **awarded**; the conclusion says the same number must be **bought**. The achieved SEC is below target, so the "buy" sentence is wrong. Narrative contradicts numbers; a typo in the headline SEC too.
- Table 5.2 rows shifted: "Clinker Exported/Imported" rows hold the capacity-utilisation values (93.50, 81.81); utilisation rows hold other numbers.
- Unit label vs magnitude: OPC "Lakh Tonne" = 640478.85 (tonnes). Thermal energy for HSD in "Million kCal" duplicated across power and process rows.
- Copy-forward: 2022-23 and 2023-24 values are identical in every three-year table; solid waste identical in baseline and assessment year; the same GCV for Indian and imported coal.
- Cross-table conflicts: the mass/energy balance table gives a different imported-coal quantity and GCV from the energy table, and lists petcoke that the other tables and the text say was not used, yet a petcoke normalisation is carried.
- Baseline clinker differs between tables by about a quarter. Weighted heat rate has three different values in different tables for the same year.
- "No CPP" stated, yet one table shows CPP generation in an earlier year and the power-mix table shows steam-turbine generation several times the WHR generation reported elsewhere; the WHR "average running load" exceeds its installed capacity.
- Wrong jurisdiction carried from another report: the pollution control board and the utility cited as sources belong to a different state from the plant.
- Clinker factor narrative reversed ("reduced to 0.75 from 0.66"); "composite cement added as a product" with zero production.
- Product consequence: a report generator must take every figure from the run and facts, never retyped, and a desk review should check narrative-vs-number, row/label alignment, unit-vs-magnitude, identical-across-years, cross-table equality and jurisdiction names.
