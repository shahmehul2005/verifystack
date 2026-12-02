# 0027. CCTS rules follow the published Detailed Procedure, not the 2023 draft

- Status: Proposed
- Date: 2026-11-28

## Context

The CCTS procedure in `pdfs/7772386525993811.pdf` (45 pages, sections 1-11) is the November 2023
consultation draft. The published procedure is 53 pages, "Version 1.0 - July 2024", sections 1-13.
Running a real cement plant's FY2024-25 figures (from a confidential PAT M&V draft) through the cement pack showed what
the draft basis and some older shortcuts did to the numbers:

- Calcination was not required for FY2024-25 to FY2026-27, on the draft's 3.4(1) Note. The published
  4.4(1) includes process emissions, and the GEI Target Rules 2025 baselines include them.
- Exported electricity was entered as tCO2e at `process.exportedPowerDeduction` and added to the
  total. The calendar committed kWh to that path, and the run relabelled 90,900 kWh as 90,900 tCO2e.
- A unit outside a binding's list was replaced by the default: "Million SCM" of gas became kg.
- Imported coal and diesel were committed as facts that no stream read, and dropped silently.
- The grid factor vintage was FY2024-25; the published 5(7)(vi) applies the baseline-year factor,
  and every notified baseline is FY2023-24.
- A CCTS verification plan could waive the site visit; the published 6(9) requires one.

## Decision

- Cite the published procedure. Treat the draft as superseded.
- Calcination is required in every compliance year (cement pack, desk review).
- Exported electricity is its own stream kind (`electricity_export`) in kWh, subtracted from the
  total at the factor of own generation when supplied (5(16)(ii)) and otherwise at the CEA factor
  (5(16)(iii)), with a warning. The old path is retired: a fact there stops the run.
- A unit is taken as printed if the binding lists it or it has the same dimension; anything else
  stops the run. No value is relabelled.
- Fuels may be metered by volume: a per-volume calorific value, or a per-mass one with a density
  fact. No density is assumed.
- The cement pack prices grid power at FY2023-24 (CEA v20.0, 0.727 t/MWh, unverified).
- CCTS plans require at least one site visit; the waiver is not offered.
- `ENGINE_VERSION` is 0.2.0. The result carries `deductions`; total = direct + indirect - deductions.

## Consequences

- Cement runs for FY2024-25 to FY2026-27 that had no calcination figure now refuse to run. That is
  the intended change; those runs were missing about 60% of a cement plant's CO2.
- Cement GEI on existing facts rises slightly through the grid factor (0.716 to 0.727, both
  unverified). Golden hashes were re-pinned.
- The pack version stays 1.0.0 so bound engagements still open. Runs record engine 0.2.0, which
  separates them from earlier runs. Whether a pack version bump is needed is open.
- Still not done: Type II factors, the sector MRV guidelines for calcination, one finding model
  across producers, and a re-citation of every clause string to the published numbering.
