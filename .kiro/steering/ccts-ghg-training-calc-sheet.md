---
inclusion: auto
name: ccts-ghg-training-calc-sheet
description: Memory of the BEE/trainer "GHG CCTS Training calculation sheet for practice" workbook (R1, 22 Aug 2025). Worked GHG calculations - Type II emission factor from carbon content, stationary, mobile, fugitive, purchased electricity and heat, process emissions, NG boiler with CH4/N2O, onsite vehicles, wastewater CH4, and sector case studies (cement, pulp and paper, petrochemical, aluminium, iron and steel). Includes the errors in the sheet that must NOT be copied. Use when writing or testing GEI calculation code, unit conversions, emission factor derivation, golden tests, or training-style examples.
---

# CCTS GHG training calculation sheet (memory)

Source: `pdfs/1.5 R1 GHG CCTS Training calculation sheet for practice with participants 22.8.2025.xlsx`, 18 sheets, practice examples for participants. It is **teaching material, not a regulatory source**. Use it for formula shapes and unit chains. Do not take its factor values, GWPs or case-study structure as CCTS rules; the Detailed Procedure governs (see `ccts-detailed-procedure-core.md`). Factors stay in `backend/domain/factors/` with source and `verified` status (ADR 0005, 0006).

## Formula shapes (match Detailed Procedure Annexure II and III)
- **Type II EF from carbon content** (sheets "Emission Factor Calculation", "Example of EF"): EF (kg CO2/kg fuel) = C (kg C/kg fuel) x 44/12. Divide by calorific value for per-energy EF. Worked: C 0.665 kg/kg, CV 6163 kcal/kg -> 2.438 kg CO2/kg -> 0.3956 g CO2/kcal -> 94.56 t CO2/TJ. Second example: C 0.348, CV 3225 kcal/kg -> 94.56 t CO2/TJ. Reverse check against IPCC: 25.8 kg C/GJ x 44/12 = 94.6 t CO2/TJ.
- Unit chain used: kcal/kg x 4.184 = kJ/kg; /10^6 = GJ/kg; /10^9 = TJ/kg; TJ/kg x 10^6 = TJ/Gg. Million kcal x 10^6 x 4.184 / 10^9 = TJ (2000 Million kcal = 8.368 TJ).
- **Stationary combustion**: FO 3294 kL/y x 1000 x 3.0688 kg CO2/l = 10,108.6 t CO2 (volume-based EF shortcut).
- **Purchased electricity** (Eq. VI): 45,355 MWh x 0.792 t CO2/MWh = 35,921 t CO2.
- **Purchased heat** (Eq. VII): 100 TPH x 7000 h = 700,000 t steam x 650 kcal/kg = 4.55e11 kcal = 45,500 TOE (1 TOE = 10^7 kcal) x EF t CO2/TOE.
- **Process** (Eq. VIII): AD x EF x CF.
- **NG boiler with non-CO2 gases**: 17 million sm3 x 0.673 kg/sm3 x 52 TJ/kt / 10^6 = 594.9 TJ; CO2 = 594.9 x 55.9 = 33,257 t; CH4 = 594.9 x 5 kg/TJ /1000 = 2.975 t; N2O = 594.9 x 0.1 /1000 = 0.0595 t; CO2e total 33,337.6 t with GWP 21 and 310.
- **Onsite vehicles**: litres x GJ/l -> TJ x kg CO2e/TJ. Gasoline 10,000 l (90% 4-stroke at 70,300, 10% 2-stroke at 72,300 kg/TJ, 0.034 GJ/l), diesel 200,000 l (0.038 GJ/l, 82,800 kg/TJ) -> 653.25 t CO2e.
- **Wastewater**: 10,000 kg COD/d x 300 d x 0.25 kg CH4/kg COD = 750 t CH4 (not converted to CO2e in the sheet).
- **Fire extinguishers (fugitive CO2)**: 275 cylinders x 15 kg x (30% emergency use + 20% refill) = 2.06 t CO2.
- **Material balance SEC** (urea): energy of ammonia feed, steam and power over urea output = 5.09 Gcal/t = 0.509 TOE/t. An SEC example, not GHG.

## Sector case studies (structure: direct combustion + indirect electricity + process)
- Cement: solid 2000, liquid 500, gaseous 300 Million kcal; 50 GWh CPP + 65 GWh grid; clinker 800 kt, cement 1050 kt. Result 1,052,320 t CO2e.
- Pulp and paper: 4000 TJ split 60/30/10 coal/NG/biomass, biomass at 0; 400 GWh grid at 0.82. Result 625,960 t.
- Petrochemical: NG 5000, refinery gas 2000, industrial waste 500 TJ; 1500 GWh at 0.5; 1.5 t CO2/t product. Result 2,717,200 t.
- Aluminium: coal 6000, diesel 800, NG 500 TJ; 160 GWh at 0.8; aluminium/alumina/bauxite process EFs. Result 3,165,930 t.
- Iron and steel: coal/coke 12,000, diesel 1200, BFG 3000 TJ; 250 GWh at 0.85; pig iron/steel/slab EFs. Result 8,273,620 t.

## Errors and conflicts in the sheet. Do not copy into code or tests
1. **GWP and gases.** The sheet's AR5 table (CF4 6630, C2F6 11100, C4F10 9200, C6F14 7910) matches the **published** procedure, Annexure I. The published procedure covers **CO2 and PFCs only** (4.2(1)), so the NG boiler's CH4 and N2O, with GWP 21 and 310 from the 45-page draft, are not part of the CCTS total. Do not add CH4 or N2O to a CCTS run.
2. **Cement process double count.** Adds clinker EF 0.525 x clinker AND cement EF 0.506 x cement, plus "gypsum" and "fly ash" factors. Calcination is clinker-based (CaO/MgO) or raw-meal-based, one method only, per the sector MRV guidelines (the draft's Annexure II G.1). Gypsum and fly ash are not calcination sources. Our pack's `requiredGroup: "calcination"` refuses both methods together; keep it.
3. **Captive power counted as indirect.** CPP electricity x 0.9 t/MWh is added as "indirect", noted as valid only if CPP fuel is not in combustion. Under CCTS, CPP fuel is direct combustion and only purchased electricity is indirect (published 5(7)(vi)). Exported power is deducted (5(16)).
4. **Process emissions.** The cases add process CO2, which is correct under the published procedure (4.4(1)) and the notified targets. The draft's "2024-27 without process" Note is not in the published text.
5. **Chain double counting.** Steel adds process EFs for pig iron, steel and slab (intermediate and final products of one chain), and BFG combustion on top of coke combustion (BFG carbon comes from coke). Aluminium does the same for bauxite, alumina and aluminium. Labels are copy-pasted ("Aluminium production" in the steel sheet, "t CO2/t cement" units).
6. **GCV used where NCV is required.** EF and case calculations use the stated calorific value directly. CCTS requires NCV (published 5(9)); without NCV, GCV x 0.95 (solid, liquid) or x 0.90 (gas). The EF sheet's carbon-content method is the Type II method the published procedure requires for solid fuel (5(10)(iii)-(iv)), and it must use NCV.
7. **Nonsense input.** "Direct Process Emission" sheet uses EF 6163 t CO2/t (a GCV pasted in), giving 554,670,000 t CO2.
8. **Misclassification.** DG-set electricity used as the "mobile combustion" example; a DG set is stationary. Fire extinguisher refill CO2 labelled "Oxidation Factor".
9. **Inconsistent constant.** kcal to kJ uses 4.184 in one place and 4.186 in another. The repo uses 4.1868 (`units/index.ts`); the procedure's "300 J/g or 71.7 kcal/kg" implies 4.184. The gap is 0.07%, under any materiality, but a golden test copied from the sheet will not match to the digit.
10. Equation XX in the procedure prints the carbon-content EF ambiguously (where the factors of 100 go). Code must derive it by dimensional analysis: g CO2/kcal = (TC% / 100) x 1000 g/kg x 44/12 / NCV kcal/kg. The training example gives 0.3956 g CO2/kcal for 66.5% C and 6163 kcal/kg.

## How to use in this repo
- Golden tests for `units/` and `calc/engine.ts` can reuse the correct unit chains and the EF derivation above (0.665 kg C/kg, 6163 kcal/kg -> 94.56 t CO2/TJ), with factor values injected by the test, not taken from the factor register.
- Never encode a case-study EF (0.525, 0.506, 0.023, 0.027, 1.5, 1.58, etc.) as a reference factor.
