---
inclusion: auto
name: ccts-monitoring-plan-template
description: Structure, coding scheme, linkage rules and mandatory content of the BEE CCTS Monitoring Plan template (Detailed Procedure for Compliance Mechanism, s.5). Use when an ACVA verifies against an obligated entity's monitoring plan, or when building checks for boundary, source streams, emission factor type, meters, calibration, NABL labs, SOPs, version history or four-eye controls.
---

# CCTS Monitoring Plan template (memory)

Source: BEE slide deck "CCTS - Monitoring Plan Template Instruction" (35 slides, in `pdfs/`) describing the Excel template, v1.0 July 2024 procedure. The audited party (obligated entity) fills the plan. The **ACVA verifies against the latest reviewed plan** (s.5.6.13), so the plan is the reference baseline for every verification check.

Confidence note: the deck shows the spreadsheet as small screenshots. Items marked (verify) were read from those screenshots. Confirm them against the Detailed Procedure for Compliance Mechanism before encoding them as rules. Do not invent thresholds. Per `AGENTS.md` rule 6, log open items in `docs/domain/regulatory-register.md`.

## 1. Deadlines and status (s.5.3-5.5)
- First plan: submit to BEE within **3 months of the start of the first trajectory period** (5.3).
- Updated plan: **annually, within 3 months of the start of each compliance year** (5.4).
- Monitoring must follow the plan. The plan must be approved by the competent authority before ACVA verification (tracker row, s.5(5)) (verify).
- Any change after BEE review or initiated by the entity must be reflected, and the latest reviewed plan given to the ACVA (5.6.13).
- Version history sheet: unique version number, reference date, status (e.g. first submission, changes after BEE comments), submission date, trajectory period, baseline year, BEE approved, section modified, effective date. Every version is kept. An ACVA check: the version used by the entity for the year equals the BEE-approved one, and effective dates match the reporting period.

## 2. Mandatory content, s.5.6.1 to 5.6.13
1. Activities, emission sources and source streams. 2. Simple diagram of sources, streams, metering and sampling points, equipment, and indirect-emission data flow. 3. Monitoring methodology per source stream. 4. Monitoring details for activity data and emission factors. 5. Traceable, verifiable references for activity data (energy, production, calculation factors). 6. Written procedure for data flow and control. 7. Fuel/material sampling procedure. 8. Internal and external testing procedure. 9. Procedure for regular evaluation of the plan. 10. Procedure assigning responsibilities. 11. Measurement equipment, range, **uncertainty**, exact location per source stream. 12. Analysis methods for all relevant factors per stream. 13. Change handling (see s.1).

## 3. Coding and linkage (basis for referential-integrity checks)
Prefixes: Activity `A1..`, Emission Source `ES1..`, Source Stream `SS1..`, Production measurement `PM`, Raw material `RM`, Electricity generation `EG`, Electricity import/export meter `EL`, Master/reference meter `ME`, Steam meter `ST`, Activity-data measurement `AM`, Renewable PPA `EA`, CO2 transfer `CT`, Lab `L`, Excluded stream `EX`, By-product `BP`, included/excluded boundary activities `INC-01..21` and `EXC-01..13`.
Mapping chain: **Activity (A) -> Emission Source (ES) -> Source Stream (SS) -> Measurement / Activity Data**.
Automatable checks (our inference):
- Every ES references an existing A. Every SS references an existing ES and A. Every PM/RM/EG/AM row references an existing ES and A.
- Every SS has an activity-data measurement row. Every measurement row has instrument type, instrumentation code, location ID, unit, lower and upper range, uncertainty, calibration frequency.
- No orphan codes, duplicate codes or unit mismatches. Units consistent (tonnes, kWh, TOE).
- Entity description activities (capacity, UoM, technology) are present for every activity marked "applies" in the boundary sheet.
- Excluded streams cite a justification and compliance rule, and do not also appear as active source streams.
- By-products carrying energy or carbon are listed and not double counted. RE under PPA is not double counted.

## 4. Gate-to-gate boundary
- Plant gate-to-gate boundary is defined first and **fixed for the trajectory period**.
- Written boundary narrative (mandatory), a source-stream diagram file reference, and a boundary change log.
- **Boundary change notification to BEE, with approval BEFORE reflecting in monitoring or reporting**, is triggered by: capacity expansion (new lines, furnaces, kilns, pot lines); merger of plants under one obligated entity; division or spin-off; commissioning of new energy sources or significant process units inside the fence; decommissioning of significant sources.
- Standard exclusions seen in the template (EXC-01..11) and treatment (verify against s.4.4(3), 5.7):
  - Biogenic biomass: report separately, not in the GEI numerator.
  - Onsite renewable generation (solar, wind): zero direct combustion emission; report RE quantum.
  - Alternate fuels: excluded only if CPCB/SPCB compliant. **Petcoke, carbon black, PPF, peat and delooped are NOT eligible as AF.**
  - CCUS CO2 transferred or utilised: net deduction, documented in the CCUS sheet.
  - Employee township or colony energy, temporary construction GHG, outside transport (Scope 3), office or non-process refrigerant leakage, exported CPP electricity (deduct exports, only internal consumption counts), all Scope 3.
  - **REC purchase alone does not give zero-emission electricity**: apply the full CEA grid EF.

## 5. Direct emissions (Scope 1)
- Per source stream: metering type (continuous or batch), instrument, location, range, uncertainty, calibration frequency, determination method, typical use range, who controls the instrument, working tracking, availability.
- Per activity-data row: whether NCV, calorific method (e.g. ARB, ADB), emission factor, oxidation factor, conversion factor, carbon content (Type II only), biomass fraction are **Default or Actual**, and the EF **Type I (default) or Type II (actual, measured)**.
- Type II requires, per parameter: analysis reference, sampling reference, analysis frequency.
- Labs: each lab, parameter, method and whether **NABL accredited**. If not NABL accredited, evidence of technical competence is required (s.5.15; internal or external lab to ISO/IEC 17025).
- Standards seen (verify): solid fuel NCV per IS 1350 (Part 2):2022; carbon per IS 1350 (Part 4/Sec 1):1974; gaseous fuels per ASTM D3588 / D1946 or equivalent IS. Sampling per IS 1350 / ISO 13909 / ASTM D3488. Minimum sampling frequency seen (verify): coal daily or per shift, liquid quarterly, gaseous monthly.
- Also required: solid-fuel auto-sampler installed or not, chain of custody for samples, stock-change estimation procedure at start and end of year, fuel blending procedure (target GCV), and **conversion-factor method for process emissions** (e.g. calcination in cement; international standard such as CSI cited).
- Aluminium PFC: slope method or overvoltage method, anode effect monitoring, cell/anode types grouped as source streams, process diagram of all emission points including non-typical operation.
- Section sheets for raw material/inventory/testing/sampling plans are required for **Cement and Steel only**.

## 6. Indirect emissions (Scope 2) and electricity
- Applicable streams: purchased electricity, imported heat or steam, chilled water. Monitoring period per month is stated.
- Section-wise and feeder-wise electricity split, with a description of how the balance is computed. Meter list: import or export, type, location, range, accuracy class, calibration frequency, master (reference) meter reference, third-party verification frequency, data flow review frequency.
- Reference standard meters (type, standard e.g. IEC 62053-22, accuracy such as 0.2S, calibrated from, frequency).
- Steam import and export meters with the same attributes.
- **CEA grid EF fixed at baseline year, no normalisation** (tracker row, s.5(7)(vi)) (verify). Renewable claim types: onsite, open access, PPA, green tariff, documented per CCTS clause 17.
- Self-generation (CPP, cogen, onsite RE) is recorded in a separate electricity-generation table with accuracy class and calibration and third-party verification frequencies.
- PPA register: source, project, location, installed and guaranteed capacity, COD, term, delivery point, and whether the seller also earns REC or carbon credit revenue.

## 7. Governance, SOPs, internal controls (Part C)
- Responsibilities table (job title to responsibility) and a procedure for assigning them and managing competence. Approval workflow for the plan, and the ERP approval workflow if used.
- Data flow procedure (s.5(20)(i)): data origin, processing steps, transfer between systems, reporting outputs, formulae, IT systems, primary data sources.
- QA and data control procedure (s.5(20)(iv)): validation at source, cross-checks with independent data such as invoices and production records, calculation checks, plausibility analysis, independent review and approval, access control, internal audits.
- **Four-eye principle** (second independent reviewer checks entries before the GHG report is finalised; s.5(6)(vi)) and segregation of duties.
- Control calendar seen (verify): monthly data collection, annual internal review, annual emission-factor review, quarterly sampling compliance, annual NABL status check, calibration log per schedule, annual stock review, annual plan review, pre-submission QA of the GHG report with the ACVA, boundary change notification as required.
- Mandatory SOP checklist (seen in the template, 13 SOPs; the first 11 legible): data flow and control, fuel and material sampling plan, solid fuel NCV, gaseous fuel NCV and composition, measurement equipment calibration, emission factor selection and update, stock change estimation, GHG report preparation, monitoring plan review and update, renewable energy claim documentation, PFC emission monitoring. Each has SOP reference, owner, prepared by, approved by, Draft/Approved status.

## 8. Template review sheets that the ACVA sees
- `TRACKER`: roughly 30-item RAG checklist mapping each mandatory requirement to a plan sheet, evidence document and responsible person. Statuses: compliant, partial, missing, not applicable. It also lists non-plan items: annual GHG report with Form A to BEE and SDA (s.6) and ACVA site visit at least once per verification cycle (s.6(9)) (verify).
- `J` Plant Internal Review Checklist: self-check before submission, 8 areas, status, verified by, date, evidence ref, BEE clause, remarks. Plant Head or Energy Manager signs off.
- `K` BEE / ACVA Review Checklist: 50+ items across 7 areas, finding dropdown, priority flags (High/Medium/Low), corrective action fields, BEE approval sign-off. **This is the direct model for an ACVA plan-review module.**
- Sheet codes: Guidelines, TRACKER, VER, DEF, ACR, A, B1, B2, C, D, E, F, G, H, I, J, K, ACT (activity list).
- Cell colour semantics: dropdown input, mandatory input, general info, needs supporting document, optional, auto-calculated, not required, reference list. Preserve these when generating or parsing the workbook.

## 9. Automation ideas (our inference)
- Parse the entity's xlsx, validate section 3 integrity, flag blank mandatory cells, missing uncertainty or calibration data, and non-NABL labs without competence evidence.
- Compare plan version, boundary, EF type and measurement methods to what the entity's annual data actually used. Surface deviations as findings with plan clause references.
- Pre-populate the ACVA review checklist (sheet K) from those results and have the reviewer confirm findings. Code computes, models never do (`AGENTS.md` rule 2).

## 10. Open discrepancies to resolve
- The applicable-sector slide lists eight sectors and omits **Fertilizer**, which the accreditation procedure lists (Table 1). Do not assume the template covers Fertilizer.
- The tracker refers to **Form A**, while `docs/product/verification-first-intake.md` records **Form 1 (Annexure V)** from the Detailed Procedure. Reconcile before building the report-submission step.
- Rows marked (verify) rely on screenshot text and may be misread.