---
inclusion: auto
name: pat-cement-proforma-form-sb
description: What the BEE PAT cement-sector pro forma (Form 1 and Form-Sb, "Old DC in PAT-2") collects, excluding normalization. Production, clinker factors, kiln data, electricity, fuels and GCV, heat rates, SEC definitions, and the primary and secondary evidence documents an auditor checks. Use for the CCTS cement pipeline when cross-checking activity data (clinker, cement, fuel, GCV, electricity), designing evidence requests, or deciding what PAT concepts must NOT be carried into CCTS.
---

# PAT cement pro forma, Form 1 and Form-Sb (memory, normalization excluded)

Source: Excel workbook "Cement Sector Performa (Old DC in PAT-2)", legacy .xls. Sheets: Instructions Sheet, Form 1, General Information, Form-Sb, Base line Parameters, Summary Sheet, Annex Addl Eqp List-Env, Annex Project Activities List, NF-1 to NF-8 (normalization), Sheet1.

## Read this first
- **Scheme mismatch.** This is **PAT** (Perform, Achieve and Trade). Its metric is **specific energy consumption (SEC)**, in TOE per tonne of equivalent cement. Our product is **CCTS**, whose metric is **GHG emission intensity (tCO2e per tonne)**. PAT has no calcination/process emissions, no emission factors, no oxidation factors. Never port PAT outputs (SEC, TOE, targets, ESCerts) into CCTS calculations.
- **What it is useful for:** the activity data (clinker, cement, additives, fuel quantity and GCV, electricity), the cross-check relationships between them, and above all the **evidence trail an auditor expects for each number**. PAT-2 plants have years of records kept to this structure, so entities will likely supply these documents.
- **Normalization is out of scope.** Do not implement or reference NF-1 (capacity utilisation), NF-2 (fuel quality in CPP), NF-3 (petcoke), NF-4 (CPP PLF), NF-5 (power mix), NF-6 (product mix), NF-7 (others: kiln hot/cold start-stop, unforeseen events, new line commissioning to 70% utilisation, environmental equipment, biomass/AF unavailability), NF-8 (limestone Bond Index), REC/preferential-tariff normalization, or the Annex project-activity and environmental-equipment lists. Consistent with `docs/product/verification-first-intake.md` (Cement.pdf is out of scope for calculation).
- **Provenance caveat.** This memory was built from the workbook's text content without cell positions. Item codes and units are as they appeared. Rows marked (verify) were inferred. Place the original file in `pdfs/` to allow a cell-accurate pass. The template cites 2012 notifications (G.S.R. 269(E), S.O. 687(E)) and assessment year 2014-15, so it is an old template. Treat definitions as PAT-era.

## Form 1 (summary submission)
- Header data: sector and sub-sector, unit address with chief executive, registered office, energy manager (name, designation, **EA/EM registration number**), BEE registration number of the DC.
- Baseline year = average of years 1 to 3. Assessment (current) year shown alongside.
- Totals: electricity purchased from grid or other, electricity generated, electricity exported, total electrical consumption, solid/liquid/gaseous fuel, total energy (TOE), SEC without normalization and normalized.
- Dual declaration: by the Energy Manager, and an authorised-signatory undertaking that Form 1 figures **adhere to the pro forma data**. Signature and seal. Printouts of SAP data used as evidence must be signed by the authorised signatory.
- Auditor point: Form 1 and the detailed pro forma must reconcile. This is the same tie-out idea as the CCTS Form 1 and sector pro forma undertaking.

## Production and capacity (Form-Sb section A, verify codes)
- Installed capacity: clinker (all kilns), cement (all grinding units). Annual production: clinker, cement all varieties; OPC, PPC, PSC or other, composite cement.
- **Capacity utilisation** = production x 100 / capacity, for clinker and for cement (formula protected).
- Clinker exported and imported (sister unit or purchased), plus **opening and closing stocks of clinker and cement**. Total exported clinker = exported + increase to stock. Imported similarly. Stock change = closing minus opening.
- Additives: gypsum, fly ash, slag, any other additive (tonnes).
- **Clinker factor (CF)** per grade = clinker used for that grade / that grade produced (OPC, PPC, PSC, other, composite). Weighted CF of blended cements is also computed.
- **Equivalent major product**: each grade converted as (grade production x CF of grade) / CF of major product, then summed. PAT uses this to express mixed cement as one product. The published CCTS procedure (4.4(4)) takes the equivalent product as per the PAT Rules 2012 and amendments, so this method carries over to the GEI denominator (see `ccts-detailed-procedure-core.md`).
- Process flow diagram: **compulsory, year-wise**, Yes/No flag.
- Cross-checks worth automating (our inference): clinker used = f(cement x CF) within tolerance; clinker produced + imports - exports - stock change = clinker consumed; additives + clinker + gypsum approximately equals cement produced; utilisation not above 100 percent unless explained.

## Kiln-wise data (section B, up to 5 kilns, verify)
- Per kiln: production (t), operating thermal SEC (kcal/kg clinker, **on GCV basis**), operating electrical SEC (kWh/t clinker), running hours. More kilns go in a separate sheet in the same format.
- Kiln thermal SEC = total thermal energy consumed in kiln / clinker produced. Plant totals should equal the sum of kilns weighted by production. Another automatable tie-out.

## Electricity (section C, verify)
- Units: **Lakh kWh** for electricity, **Million kcal** for thermal energy. Electricity to thermal: Lakh kWh x 860 / 10 = Million kcal.
- Purchased: grid (SEB/DISCOM), renewable via wheeling or open access, electricity from a CPP located outside the plant via wheeling, dedicated line. Totals **exclude colony and construction power**. Exports to grid or colony are tracked separately.
- Plant connected load (kW) and contract demand (kVA).
- Own generation: DG sets, steam turbine and gas turbine CPP units (up to five STG units), WHR, solar. For each: installed capacity (MW), gross generation, design gross heat rate (OEM or performance-guarantee test), running hours, auxiliary power consumption %. CPP units also record plant availability and load factor. Those feed normalization, so only record that they exist.
- Total electricity consumed within the plant = (CPP + DG + WHR + purchased) - exported. WHR is reported in a form that excludes it from one of the totals (verify).
- PAT constants seen (do not reuse): national heat rate 2717 kcal/kWh for exported power conversion and 3208 kcal/kWh weighted sector heat rate (verify). They exist to convert electricity to thermal energy for SEC, which CCTS does not do.

## Fuels (sections D, E, F, verify codes)
- **Solid (D)**: Indian coal, petcoke, imported coal, lignite, biomass and other renewable solid fuel (bagasse, rice husk), solid waste (rubber tyre chips, MSW, per CPCB guidelines), up to four other coals. Per fuel: quantity purchased, quantity to power generation, to process (pyro), to internal transport, **GCV as fired**, average moisture (as received), landed cost of the last purchase order. Annual generation of CPP waste (AFBC/CFBC ash) is also recorded.
- **Liquid (E)**: furnace oil, LSHS, HSHS, HSD, LDO, liquid waste (CPCB). Quantity in kilo litres, **density (kg/litre)**, GCV (kcal/kg), split across DG, CPP, process heating (incl. kiln and hot-air generator), internal transport.
- **Gaseous (F)**: natural gas (million SCM, GCV kcal/SCM), LPG (million kg, GCV kcal/kg), same use split.
- Energy per fuel: quantity x GCV (e.g. tonnes x kcal/kg / 1000 = Million kcal; Lakh tonne x kcal/kg x 100 = Million kcal). Liquid mass = kilo litres x density.
- **PAT treatment of waste and biomass**: thermal energy from biomass and from solid/liquid waste (per CPCB guidelines) is NOT counted in process energy. CCTS handles biogenic and alternate fuels by its own rules. Do not copy PAT treatment.
- Totals then flow to thermal energy used in power generation versus process, and **gross heat rate** for DG, steam turbine, gas turbine = thermal energy used / generation, plus a weighted plant heat rate.
- Performance indicators: thermal SEC (kcal/kg clinker), electrical SEC up to clinkerization (kWh/t clinker; includes crushing inside boundary, stacking, reclaiming, raw material and coal grinding, pyro-processing and utilities), electrical SEC of cement grinding (kWh/t cement; all operations after clinkerization through packing and dispatch).

## Gate-to-gate treatment of traded clinker (not normalization, worth comparing with CCTS)
- Exported clinker: add notional grinding energy = exported clinker x grinding electrical SEC x weighted average heat rate.
- Imported clinker: subtract notional clinkerization energy = imported clinker x (thermal SEC x 1000 + clinkerization electrical SEC x heat rate).
- Rationale: put plants that sell or buy clinker on the same product basis. CCTS keeps the idea in emissions: notional emissions are added for imported intermediate products, as the sector MRV guidelines will specify (published procedure 4.4(2)(vi)). The PAT energy formula itself does not carry over.

## Evidence an auditor asks for (primary and secondary documents)
This is the most reusable part. The pro forma lists, per data item, documents "to be kept ready for verification by the Accredited Energy Auditor".
| Data | Typical evidence |
| --- | --- |
| Clinker production | Kiln log sheet, DPR and MPR, kiln operator register, belt weigher or weigh feeder readings, CCR/SCADA trends, SAP PP entries, excise records (ER1), annual report |
| Cement production | DPR, MPR, cement mill log, packing plant records, lab cement test report, SAP PP/SD entries |
| Clinker and cement stock | Inventory report, closing and opening stock records, stores entry, excise documents, SAP MM/PP/SD |
| Additives (gypsum, fly ash, slag) | Stores receipts, weigh feeder and belt weigher readings, SAP MM, lab reports |
| Clinker factor | Derived from the above, cross-checked with lab cement test reports |
| Capacity | OEM documents for kiln and mill capacity, environmental consent to establish/operate, capacity enhancement documents |
| Grid electricity | Monthly utility bills, plant incomer meter readings |
| Wheeled or renewable power | Open access records, bills, RPO documents, dedicated line permissions and meter readings |
| DG and CPP generation | Daily and monthly power/generation reports, main energy meter readings, DG hour meters, shift logs, EMS data |
| Exported power | Export meter readings and monthly export bills sent to the utility |
| Design heat rate | OEM document, performance guarantee test report, OEM specific fuel consumption (kWh/litre) for DG |
| Fuel quantity | Stores receipts, purchase orders, weigh feeders, belt weighers, fuel flow meters, dip measurement in day tank, gas meter and bullet pressure readings, SAP MM |
| Fuel GCV and quality | Daily internal lab report per lot, **government-accredited lab certificate at least one per quarter per fuel** (proximate and ultimate analysis for CPP fuels, 4 per year; proximate for process fuels), purchase order with guaranteed GCV range, lab register, lab instrument calibration records, sampling method document |
| Kiln fuel and power split | Kiln shift register, kiln feed weigh feeders, kiln-section energy meters, EMS |
- Sampling: as-fired fuel analysis, sampling location **after the mill**, monthly average of lots.
- Record frequencies seen: continuous, hourly, daily, monthly, quarterly, yearly, per lot. Stock is recorded daily. Export meter hourly, daily and monthly.
- Source systems and abbreviations: SAP modules SD, FI, MM, PP, PM; DPR, MPR, CCR, SCADA, EMS, OEM, PFD, CPP, WHR, DG, AFBC/CFBC.
- Data discipline rules in the sheet: do not leave cells blank, use numeric values or 0, formula-protected cells are not editable, fill by the colour coding, General Information and Form-Sb are mandatory.

## Automation ideas (our inference)
- Build an evidence checklist per data item from the table above. For each uploaded CCTS pro forma value, ask for the matching document type and mark gaps.
- Tie-outs to code: kiln totals vs plant totals, stock-adjusted clinker balance, CF vs cement composition, generation + purchase - export = consumption, fuel quantity x GCV vs reported energy, GCV within a purchase-order guarantee range, lab certificate count per quarter per fuel.
- Use PAT-2 history as a prior only: year-on-year ratios (clinker factor, kWh/t, kcal/kg) as plausibility bands, never as inputs to CCTS calculations.
- Code computes, models never do (`AGENTS.md` rule 2). Escalate factor and regulatory questions per rule 6.