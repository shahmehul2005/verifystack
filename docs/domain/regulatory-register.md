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

Status key: **Unverified** (compiled, not read back) · **Verified** (read back by a named person;
source recorded) · **Internal** (a product control, not a regulatory claim).

Three further states are used for ADEETIE rows after the read-back against the Ministry of Power
guidelines (below). They record what an engineer found. None of them is a verification: only a
named reviewer can move a row to Verified.

- **Found** The value is in the document. Source and section are recorded. Awaiting a reviewer.
- **Differs** The document says something different from the code, or adds a condition the code
  does not apply. Nothing in the code was changed. A decision is needed.
- **Not found** Neither document contains the value. The code holds it from another source, or
  from none.

---

## 1. ADEETIE scheme parameters

These decide whether an enterprise gets money. They are hard gates.
Code: `backend/domain/packs/adeetie/scheme.ts`.

**Read-back source.** Two Ministry of Power documents, held as PDFs and loaded as source text in
`backend/domain/citations/adeetieGuidelines.ts` (pinned by SHA-256, see section 7):

- **OG** — *Operational Guidelines of ADEETIE*, Ministry of Power letter No.1/04/2021-EC,
  27 March 2025. A scanned copy with an OCR text layer, so a quoted clause must be read against
  the page image.
- **IG** — *Implementation Guidelines for ADEETIE*, Ministry of Power, March 2026.

Neither document has been compared with the BEE scheme description the code was compiled from,
and the exact public URL of each PDF is not confirmed.

| Parameter                                | Value in code                         | Used by                  | Status     | Source | Verified by | Date |
| ---------------------------------------- | ------------------------------------- | ------------------------ | ---------- | ------ | ----------- | ---- |
| Minimum energy savings                   | 10%, achieved and sustained           | `AD-SAV001`, DPR exit    | **Differs** | OG Eligibility (v), p. 2: "minimum 10% energy savings and sustain it during the scheme period". IG 8.4, p. 10: 10% "at the boundary conditions of the equipment/ technologies". IG 17(f), p. 14: "at least 10 % from the baseline, as indicated in the DRP … by conducting M&V". The 10% is confirmed. It is measured at the equipment or technology boundary. The code compares whole-plant SEC. | | |
| "Sustained" measurement window           | Not encoded                           | `AD-SAV001`              | **Found (no window)** | OG Eligibility (v) and IG 8.4: "during the scheme period". OG Institutional Framework (vii): annual assessment. OG Implementation Process (xi): MRV "on a regular basis". No duration, frequency or period is defined. IG 18, p. 16: "BEE will issue separate procedures for the M&V process". | | |
| Eligible loan size                       | ₹10 lakh – ₹15 crore                  | `AD-ELG003`              | **Found** | OG Eligibility (iii), p. 2. IG 5, p. 6 and IG 8.3, p. 9: "₹10 lakh to ₹15 crore". IG 8.3 adds that project cost may exceed ₹15 crore and the subvention applies to the loan portion up to a ₹15 crore cap. The code blocks any loan above ₹15 crore. A reviewer should confirm that reading. | | |
| Maximum debt share of project cost       | 75%                                   | `AD-ELG004`              | **Differs** | OG Eligibility (iv), p. 2: "up to 75% of the project cost". IG 8.3, pp. 9–10: 75% "of the total project cost of approved DPR or the actual disbursement of the loan amount …, whichever is lesser". The 75% is confirmed. The code compares the loan with project cost only and has no "whichever is lesser" test against the amount actually disbursed. | | |
| Interest subvention                      | 5% Micro/Small, 3% Medium             | `AD-ELG005`              | **Found** | OG Benefits, p. 2. IG 1, p. 4, IG 5, p. 6 and IG 7.1, p. 8. IG 5 gives the rate per annum. Both documents also limit it to three years (OG Benefits (a); IG 5; IG 17(h), p. 14: "3 years from the date of the disbursement"). The code does not encode the three-year limit. | | |
| Minimum net borrowing rate               | 2%                                    | `AD-ELG005`              | **Not found** | Neither document mentions a net borrowing rate or any floor. The code applies a 2% floor in `computeSubvention` and `AD-ELG005`. Its source is not in either document. | | |
| IGEA/DPR cost reimbursement cap          | ₹75,000 Micro/Small, ₹1 lakh Medium   | DPR report               | **Differs** between the documents | IG 5, p. 6 and IG 7.2, p. 8: "up to INR 75000/- for Micro and Small Enterprises and up to INR 100000/- for Medium Enterprises inclusive of taxes". This matches the code. OG Benefits (ii), p. 2 gives one flat "up to Rs.1,00,000 per IGEA based DPR, if the project is approved by any Lending Institution", and OG Funding says the same. The Implementation Guidelines are later. A reviewer should confirm they supersede. | | |
| Cluster proximity provision              | 200 km from a notified cluster boundary | `AD-ELG002`            | **Not found** | No distance appears in either document. IG 14(c), p. 11: "no pre-defined criteria on the boundary of a cluster, MSME located nearby/proximity to nearest focused clusters, may find eligible". IG 17(a), p. 14: "located in the identified clusters or nearby clusters". The 200 km figure comes from another source, which is not held. | | |
| Udyam registration required              | Yes; format `UDYAM-XX-00-0000000`     | `AD-ELG001`              | **Found** (format not in documents) | OG Eligibility (i), p. 2 and IG 8.1, p. 9: registered on the Udyam portal. IG 17(a), p. 14: "a valid URN certificate". Neither document gives the number format. The format check is an internal control. | | |
| IGEA by empanelled auditor firm          | Yes                                   | Phase spec               | **Found** | IG 15(b), p. 11: "the PMU team will coordinate with an empanelled Energy Auditing Agency". OG Institutional Framework (iv), p. 3: BEE engages "CEAs, CEMs and Energy Auditing Firms". The auditor is engaged through the PMU, not chosen by the enterprise. | | |
| DPR on the BEE template                  | Yes                                   | Phase spec               | **Not found** | IG 15(c), p. 11 requires a "bankable Detailed Project Report" covering measures, projected savings, investment and financial analysis. Neither document mentions a template. | | |
| Implementation period                    | FY2025-26 to FY2027-28                | Scheme metadata          | **Found** | OG Implementation Period, p. 4. IG 4, p. 5. Committed liability runs to FY2030-31. New enrolment closes 31 March 2028 (OG Implementation Process (xv), p. 4). | | |
| Outlay                                   | ₹1,000 crore                          | Scheme metadata          | **Found** (name differs) | IG 7, p. 7: "proposed size of the Scheme is INR 1000 crore". IG 7.1, p. 8: "total budget outlay of ₹925 crore, including ₹875 crore for interest subvention". The code's `outlayCroreINR` holds the scheme size, not the budget outlay. | | |

### Conditions in the documents that the code does not apply

None of these is wrong in the code. They are scheme conditions the rules do not check. Listed so a
reviewer can decide which belong in the product.

- Subvention lasts at most three years (OG Benefits (a); IG 5; IG 17(h)).
- Not available for projects already implemented, projects benefiting from other schemes, or
  refinanced loans (OG Ineligibility (i), p. 2). Not available once the loan is an NPA (OG
  Ineligibility (ii); IG 17(i)).
- Term loan of at least three years including moratorium (IG 17(l), p. 15). Machinery bought on
  or after the loan sanction date (IG 17(s)).
- First claim needs the sanction letter, claim form, geotagged site photo and a chartered
  accountant's certificate (IG 8.1, p. 9; Annexures II and III).
- Exclusions from the subvention base: unrelated civil works, solar PV cost, major construction
  (IG 8.1, p. 9).

### Source limits

- Not held as text, so not in the corpus: IG Annexure I (cluster list, p. 18) and Annexure IV
  (implementation flowchart, p. 22), and the OG appendix of clusters (p. 6). They have no usable
  text layer. They were read from the page images.
- The flowchart in IG Annexure IV says the MSME conducts MRV through an empanelled energy auditor
  and submits the report to BEE. IG 15(g), p. 12 says BEE engages the auditor, and OG
  Benefits (iii), p. 3 and OG Funding (iv), p. 5 say BEE bears the MRV cost. The documents
  disagree on who commissions M&V. This decides who VerifyStack's M&V customer is.

## 2. ADEETIE notified clusters

Code: `backend/domain/packs/adeetie/clusters.ts` (`NOTIFIED_CLUSTERS`, 60 rows across 14 sectors).
Official list: <https://adeetie.beeindia.gov.in/list-of-eligible-clusters-under-adeetie-scheme>.

| Item                         | Status     | Notes                                                                 |
| ---------------------------- | ---------- | --------------------------------------------------------------------- |
| 14 Phase 1 sectors           | **Found**  | `ADEETIE_SECTORS`. Both documents name the same 14 sectors (OG Eligibility (i), p. 2; IG 8.1, p. 9). The documents write "Pharmaceutical" or "Pharma" and "Textile". |
| 60 cluster rows              | **Differs** | Both documents give 60 clusters and the code holds 60 rows, but the rows are not the same. See below. |
| `CLUSTERS_VERIFIED` flag     | `false`    | Unchanged. Drives the "unverified" notice in the new-engagement wizard |

**Read-back against the two cluster lists.** The Implementation Guidelines list (Annexure I, p. 18)
and the Operational Guidelines appendix (p. 6) have no usable text layer. Both were read from the
page image, and the comparison below was made from that reading. **A person must confirm it
against the pages.** Neither document gives states.

The two documents agree except where marked. Differences between `clusters.ts` and the
documents:

| Sector | In the documents, not in the code | In the code, not in the documents |
| ------ | --------------------------------- | --------------------------------- |
| Bricks | Bengaluru | |
| Brass | | Bangalore (the documents list Bengaluru under Bricks) |
| Chemicals | Vapi | |
| Ceramics | | Vapi (the documents list Vapi under Chemicals and Paper) |

Two rows are under the wrong sector. Name differences that matter, because `findCluster` matches
the normalised name exactly:

| Code | Documents |
| ---- | --------- |
| Jagadhri | Jagadri |
| Bhubaneswar | Bhuvneshwar |
| Margao | Madgaon |
| Medak Region | Medak (IG), Medak region (OG) |
| East & West Godavari | E & W Godavari |
| Ganjam & Nayagarh (Rice) | Ganjam & Nayagarh |
| Kaithal (Rice) | Kaithal |
| Muzaffarnagar & Saharanpur | Muzaffarnagar-Saharanpur |
| Batala, Jalandhar & Ludhiana | Batala, Jalandhar, Ludhiana |
| Pallavaram | Pallavaram & Vaniyambadi (IG), Pallavaram (OG). The two documents differ here. |

An applicant who types a cluster as the document spells it, for example "Kaithal", does not match
the code's "Kaithal (Rice)" and gets a block finding under `AD-ELG002`. The "(Rice)" suffix is
not in either document.

To mark the list verified: correct every row against the official page, set
`CLUSTERS_VERIFIED = true`, rewrite `CLUSTER_SOURCE_NOTE`, and update the assertions in
`backend/domain/rules/adeetie.test.ts` and `backend/domain/packs/loader.test.ts`. Also change the
`info` finding text in `AD-ELG002` (`backend/domain/rules/adeetie.ts`), which says the list is
unverified regardless of the flag.

## 3. ADEETIE rule clause references

Code: `backend/domain/rules/adeetie.ts`, `ADEETIE_CLAUSE_REFS` in `scheme.ts`, citations in
`backend/domain/packs/adeetie/index.ts`.

Status after the read-back against the OG and IG (section 1). The clause strings in the code still
say TO VERIFY and are unchanged: they change only when a named reviewer signs.

| Rule        | Checks                                                   | Clause reference in code                                                    | Status     | Read-back result |
| ----------- | -------------------------------------------------------- | --------------------------------------------------------------------------- | ---------- | ---------------- |
| `AD-EB001`  | Billed vs metered energy within 3% (block above 9%)      | BEE General Guidelines for Energy Audit — energy balance closure            | **Not found** | Neither ADEETIE document mentions an energy balance. The tolerances are not from them. The BEE energy audit regulations 2010 (held separately, not ingested) list an energy balance among the contents of the energy audit report for designated consumers, which is a different scheme. |
| `AD-TS001`  | Baseline year has all 12 months                          | BEE General Guidelines for Energy Audit — a baseline year must be complete  | **Not found** | OG Implementation Process (vi), p. 4: "Baseline specific energy consumption would be established for each beneficiary MSME". No completeness or 12-month requirement. |
| `AD-CAL001` | Meter calibration valid over the reading period          | Legal Metrology / BEE audit guidelines — calibration validity               | **Not found** | Neither ADEETIE document mentions calibration. The BEE energy audit regulations 2010, regulation 6(2)(b), have the accredited auditor certify that monitoring devices "have been calibrated or certified by approved or authorised agencies". Written for designated consumers, not ADEETIE. |
| `AD-SEC001` | SEC within the plausible range for the sector            | Physical plausibility gate                                                  | Internal   | Not a regulatory claim. |
| `AD-SAV001` | Savings meet the scheme minimum; periods comparable      | ADEETIE — minimum 10% savings, achieved and sustained                       | **Differs** | 10% confirmed. Measured at the equipment or technology boundary, not whole-plant SEC. "Comparable periods" is not stated. See section 1. |
| `AD-ELG001` | Udyam number present and well-formed                     | ADEETIE — MSME must hold a valid Udyam Registration                         | **Found**  | OG Eligibility (i); IG 8.1; IG 17(a). Format is an internal check. |
| `AD-ELG002` | Notified cluster, or claimed ≤ 200 km                    | ADEETIE — notified cluster or within 200 km                                 | **Not found** | No 200 km provision. Nearness is left undefined (IG 14(c), 17(a)). See section 2 for the cluster list. |
| `AD-ELG003` | Loan within ₹10 lakh – ₹15 crore                         | ADEETIE — eligible loan size                                                | **Found**  | OG Eligibility (iii); IG 5; IG 8.3. Reading of the ₹15 crore cap to confirm (section 1). |
| `AD-ELG004` | Debt ≤ 75% of project cost                               | ADEETIE — up to 75% debt funding                                            | **Differs** | 75% confirmed. IG 8.3 adds "or the actual disbursement …, whichever is lesser". |
| `AD-ELG005` | Claimed subvention matches category; net rate ≥ 2%       | ADEETIE — interest subvention and minimum net rate                          | **Differs** | 5% and 3% confirmed, three-year limit not applied. The 2% net-rate floor is **Not found**. |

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
| `MB001` | Opening + purchases − closing stock = consumption (0.5%)     | BEE CCTS Detailed Procedure Clause 4(5)(ii) & Section 5.20 — Fuel stock balance reconciliation and data control activities | Verified   |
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
| ADEETIE Operational Guidelines, 27 March 2025 (OG)   | ADEETIE | Scheme-wide  | **Prepared, not loaded.** 10 clause sections, pp. 1–5. |
| ADEETIE Implementation Guidelines, March 2026 (IG)   | ADEETIE | Scheme-wide  | **Prepared, not loaded.** 34 clause sections, pp. 4–21. |
| CCTS Detailed Procedure for Compliance Mechanism     | CCTS    | General      | Not held  |
| Cement sector methodology                            | CCTS    | Cement       | Not held  |
| Foundry sector notes                                 | ADEETIE | Foundry      | Not held  |
| ADEETIE notified cluster annex                       | ADEETIE | General      | Not held as text. The cluster lists are images in the OG and IG; see section 2. |

**ADEETIE guidelines.** Source text is in `backend/domain/citations/adeetieGuidelines.ts`, cut
from each PDF's text layer at the document's own section headings. Each section is copied line
for line; only the printed "N | Page" footer lines are removed. Each PDF is pinned by SHA-256:

| Document | File | SHA-256 |
| -------- | ---- | ------- |
| OG | `Approved-guidelines-for-ADEETIE-scheme.pdf` | `5a7be33ca0af24cdd8c14d02fed0c48eda171ef03106df3b7eb23763835551bc` |
| IG | `Implementation-Guidelines-for-ADEETIE-scheme-v01.pdf` | `156085888d3cf898be89ad8bd9b3402d7b0bafe6e7fe9df5b27d467e50d16ab5` |

- Both are stored with no sector. `match_regulatory_chunks` returns a null sector for every
  ADEETIE pack; a sector called "General" would match nothing.
- The source URL is the scheme portal, `https://adeetie.beeindia.gov.in/`. The exact public PDF
  address is not confirmed. Replace it when it is. The official site could not be fetched when this
  was prepared (certificate mismatch), and the PDFs were supplied by the project owner.
- The IG gives a month only (March 2026), so its effective date is stored as empty.
- The OG is a scan with an OCR text layer. It holds errors ("Eol", "Fls", a stray "ft035.16").
  Read a clause against the page image before relying on it.
- Not held as text: OG appendix (p. 6) and IG Annexures I and IV (pp. 18, 22). IG cover, contents
  and abbreviation list are left out.
- Load with `npm run citations:ingest-adeetie`. It does a dry run unless given `--commit`, and
  `--commit` also needs `--pdf-dir` so the PDFs are hash-checked first. It only adds documents. It
  does not remove the synthetic corpus, which is a separate step and still outstanding.
- Retrieval has been tested with the lexical test embedding only. The Gemini index has not been
  run against these documents. For `AD-ELG003` the test embedding returns IG 8.3 (p. 9) first. It
  ranks OG Eligibility (p. 2), which holds the same loan range, lower, because that section holds
  five conditions. Tuning needs the labelled pairs in open question 20.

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
| DPR financial ratios and thresholds (NPV, IRR, DSCR, debt-equity) | Not computed. `SAVINGS_DPR` reports savings and simple payback from recorded rupee savings, and says what it does not compute. IG 15(c) requires "financial analysis" in the DPR but sets no ratio or threshold, and neither document mentions a DPR template. | The BEE DPR template and the thresholds it uses | Open |
| CCTS annual-cycle stage list | No stage list on CCTS packs; the tracker does not appear. | The CCTS process, to define with a domain reviewer | Open |
| ADEETIE stage list | Aligned with the official sequence in IG 15(a)–(h), pp. 11–12 (EoI, IGEA, DPR, DPR approval, loan application and sanction, implementation, M&V, release of interest subvention), which the OG Implementation Process follows. Now: EOI, IGEA, DPR draft, DPR review, DPR final, **DPR approved**, loan, **implementation**, M&V, **M&V accepted**, **interest subvention**, closed (new stages in bold; no id renamed, [ADR 0027](../decisions/0027-adeetie-stage-list-follows-the-guidelines.md)). Moving a stage unlocks nothing, but a forward move into DPR approved, Implementation, M&V, M&V accepted or Interest subvention needs the matching outcome record ([ADR 0031](../decisions/0031-adeetie-stage-moves-need-recorded-proof.md)); the mapping is the author's reading and awaits a reviewer. The "M&V accepted" stage rests on IG 15(h) ("upon approval of the M&V report") and on the Technical Committee accepting MRV reports (OG Institutional Framework (iii); IG 19.3). | A reviewer to confirm the list and the reading of "DPR review" and "DPR final" (the firm's own steps, or the committee's). The guidelines name the committee's approval and give no separate review or final step | Found, awaiting reviewer |
| ADEETIE loan sanction comes after DPR approval | IG 15(d)–(e), p. 11–12: the DPR is approved first, then the MSME applies for the loan, and implementation starts after sanction. IG 8.3 prices the 75% on "the total project cost of approved DPR". OG Benefits (ii) reimburses the DPR fee "if the project is approved by any Lending Institution". The code now follows this ([ADR 0029](../decisions/0029-adeetie-proposed-and-sanctioned-loan.md)). The DPR carries a **proposed** loan (the engagement's loan amount, project cost and assumed rate) and no longer lists the sanction letter as an input. The **sanctioned** amount and rate are read from the loan sanction record. AD-ELG003 to AD-ELG005 test both. The DPR still cannot close without a proposed loan amount and a project cost. Where the sanction is later declined or replaced, the latest standing record by the date on the letter decides. | A reviewer to confirm that reading, and that the sanctioned loan is tested against the DPR's project cost | Found, awaiting reviewer |
| Who commissions M&V under ADEETIE | IG 15(g), p. 12: BEE engages the empanelled auditing agency, and the M&V report goes to the PMU. IG 18, p. 16: "The Measurement and verifications will be carried out by the Bureau through the energy audit agency." OG Benefits (iii) and Funding (iv): BEE bears the MRV cost. IG Annexure IV (flowchart): the MSME conducts MRV through an empanelled auditor and submits the report to BEE. IG 15(b): the PMU coordinates the IGEA auditor. The product treats the firm as the auditor and does not model who appoints it or who pays. | Which party is VerifyStack's customer at IGEA and at M&V. Reading of the flowchart against 15(g) | Open |
| ADEETIE approval bodies | The Technical Committee recommends IGEA-based DPRs for financing and accepts MRV reports (OG Institutional Framework (iii); IG 19.3). The Implementation Committee reviews EoIs, IGEAs and DPRs and validates lenders' claims (IG 19.2). These are programme bodies, not an independent technical review of a firm's own work. Neither document names a review of the auditor's file. ADEETIE packs stay with technical review off. | Whether any document requires a second-person review inside the auditor's firm. The committee's decision and the M&V acceptance can now be recorded as outcome records ([ADR 0028](../decisions/0028-adeetie-outcome-records.md)); that records them and does not review them | Open |
| ADEETIE outcome records: vocabulary | Five record types with fixed outcomes: committee decision (approved, changes requested, rejected), loan sanction (sanctioned, declined), completion notice (notified), M&V acceptance (accepted, returned, rejected), subvention claim (commencement directed, claim lodged, claim approved, claim rejected, released). The names follow IG 15(a)–(h) and IG 17 to 19, and are the author's reading: neither document defines a decision form, a completion notice or a claim status. A record needs a reference number or the letter. Records move no stage and change no result. | Who issues each outcome in practice (committee, PMU, lender, BEE), what a returned M&V report and a rejected claim are called, and whether a completion notice exists as a document | Found, awaiting reviewer |
| ADEETIE evidence inputs to the data-quality rules | `AD-TS001` is now fed from accepted monthly electricity bills ([ADR 0032](../decisions/0032-adeetie-baseline-completeness-from-bills.md)), for an engagement evidenced by monthly bills. The claimed-subvention check in `AD-ELG005` now reads `engagements.claimed_subvention_pct` (migration 0033, [ADR 0034](../decisions/0034-adeetie-claimed-subvention-feeds-elg005.md)). `AD-EB001` and `AD-CAL001` still receive no input in the app: there is no sub-meter source and no calibration register. Separately, the committed-facts loader adds up facts that share a path, with no check of period, unit or overlap, and its cement logic hard-codes 2023-04-01 to 2024-03-31. An ADEETIE engagement with several bills therefore runs on a plain sum. | A decision on the three missing inputs (each needs a table, column or extraction schema, and a migration). A decision on how monthly and quarterly ADEETIE evidence becomes an annual figure | Open |
| Firm empanelment for ADEETIE | IG 15(b) and 15(g): the IGEA and M&V are done by an empanelled energy auditing agency. The firm now records its BEE empanelment (migration 0032, [ADR 0033](../decisions/0033-firm-credentials-warn-at-adeetie-creation.md)). Opening an ADEETIE engagement without a current one warns and does not block. The record is not checked against BEE's list of empanelled agencies. | BEE's published empanelment list and whether the product should check against it; whether empanelment is per sector or cluster | Open |
| ADEETIE subvention period limit | At most three years (OG Benefits (a); IG 5), reimbursed quarterly (IG 8.4), so at most twelve periods. The subvention panel compares the periods recorded against twelve ([ADR 0035](../decisions/0035-adeetie-subvention-tracking-is-read-only.md)). The guidelines read do not fix when the three years start, so no end date is computed. | When the three years start (first disbursement, commencement direction, or loan sanction) | Open |
| M&V procedure | IG 18, p. 16: "BEE will issue separate procedures for the M&V process." Not held. The product's M&V compares two measured SECs against a 10% gate (`AD-SAV001`). IG 8.4 measures the saving at the equipment or technology boundary. The product's parameters are now held in one versioned config marked **provisional** ([ADR 0030](../decisions/0030-adeetie-mv-parameters-are-provisional.md), `mvConfig.ts`, version 0.1.0): 10% (a guideline value), whole-plant boundary (product default, differs from IG 8.4), and two runs for "sustained" (product default, no source). The M&V report and the savings gate print that status. | The BEE M&V procedure, and a reviewer's reading of the three parameters against it | Open |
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
