---
inclusion: auto
name: acva-accreditation-rules
description: Rules an Accredited Carbon Verification Agency (ACVA) must itself satisfy under India's CCTS (BEE accreditation procedure v1.0, July 2024). Scope gating, team and independent-reviewer qualifications, impartiality hard-blocks, engagement steps, records retention, 30-day notifications, suspension grounds. Use when building ACVA engagement setup, reviewer sign-off, audit trail, records, or agency-compliance features.
---

# ACVA accreditation rules (memory)

Source: BEE, "Accreditation Procedure and Eligibility Criteria for Accredited Carbon Verification Agency", v1.0, July 2024 (60-page PDF in `pdfs/`). Section numbers below are that document's own.

This document says **who may verify and how the ACVA must conduct itself**. It is not a plant evidence list (see `docs/product/verification-first-intake.md`). Selection rule used for this memory: keep only what constrains an ACVA's conduct or can be checked by software. Treat everything here as source-derived, not legal advice. Per `AGENTS.md` rule 6, escalate doubts on regulatory text and log them in `docs/domain/regulatory-register.md`.

## 1. Scope gating (s.3)
- Two mechanisms: **Compliance** and **Offset**. An agency is accredited per mechanism AND per sector scope. It may only validate/verify in a sector it is accredited for (3.5).
- Compliance sector scopes (Table 1, 9): Aluminium, Cement, Chlor-Alkali, Fertilizer, Iron and Steel, Petrochemical, Petroleum Refinery, Pulp and Paper, Textile.
- Offset sector scopes (Table 2, 10): Energy, Industries, Waste handling and disposal, Agriculture, Forestry, Transport, Construction, Fugitive Emissions, Solvent use, CCUS and other removals.
- Lists can change (BEE on NSC-ICM recommendation, Central Govt approval) (3.9). Keep them as data, not hard-coded constants.
- ISO 14065:2020 accreditation is required. Provisional BEE accreditation is possible without it, but ISO 14065 must be obtained within one year or the provisional accreditation is cancelled. Verification/validation work under CCTS starts only after FINAL accreditation (3.2).

## 2. Team and independence checks (s.4.3-4.4, 5.4)
Compliance mechanism (Table 3):
- Lead verifier (min 1 full-time on payroll): educational qualification per BEE Accredited Energy Auditor Regulations 2010; BEE **Accredited Energy Auditor** AND ISO 14064-1/2/3 **Lead Verifier** certificate.
- Verifiers (min 2 full-time): qualification per Energy Conservation (Minimum Qualification for Energy Manager) Rules 2006; BEE **Certified Energy Auditor** AND ISO 14064-1/2/3 Lead Verifier certificate.
- Sector expert (full or part time) for each accredited sector: B.E./B.Tech or equivalent, at least 10 years process experience in that sector.
Offset mechanism (Table 4): lead verifier B.E./B.Tech or B.Sc, ISO 14064 LV certificate, at least 5 years validation/verification in CDM or VCM; verifiers (2) same degrees, ISO 14064 LV certificate, at least 3 years in a GHG project and knowledge of the Offset Detailed Procedure; technical expert B.E./B.Tech or M.Sc, at least 5 years in the sector.
Common rules:
- **Independent reviewer** is mandatory, must NOT be part of the verification team, must meet the Team Lead qualifications, and may be internal or contracted. If the agency has only one full-time lead, the reviewer must come from an outside organisation (4.3.3, 4.4.3-4.4.4, 5.4.3).
- Minimum verification team strength is **four** (5.4.6). Team leads/members may double as sector/technical experts if they qualify.
- External experts need a **written agreement** stating they meet the requirements and have no conflict of interest. The agency stays responsible for them (5.4.2).
- Sector/technical experts can cover several sectors only if they demonstrate qualification per sector (5.4.5).
- Team Lead or member change: inform BEE within **30 days** with replacement profiles. BEE decides within 30 days (6.1.2-6.1.3).

## 3. Impartiality hard-blocks (s.5.5)
Candidates for blocking rules, not warnings:
- **An ACVA must not verify the report of an obligated entity for which it advised on the monitoring and reporting process or helped develop its monitoring plan (5.5.9).** Product consequence: never use VerifyStack's ACVA workspace to author or co-author a monitoring plan for an entity that same agency verifies.
- No relationship with the audited entity that threatens impartiality: common ownership, governance, finances, management, resources, contracts, markets (5.5.8).
- No common-ownership link between the ACVA and any consultancy doing work for the obligated/non-obligated entity (5.5.10).
- Agency needs a documented impartiality policy and structure, monitors threats across staff and contractors, and shows no conflict with other departments of a parent organisation (5.5.4-5.5.7).

## 4. Engagement conduct (s.6.6, 5.6)
- Legally enforceable contract with the entity, **in the agency's name**. For every engagement, record the contract review, the justification for accepting it, and contract details (6.6.2-6.6.3).
- Verification steps: strategic analysis -> risk analysis -> verification plan -> actual verification (process analysis) -> finalisation, then opinion and report per the Detailed Procedure (6.6.4-6.6.5).
- Verifier competence (5.6.3): evidence gathering, risk and level-of-assurance concepts; GHG accounting, emission factors, process emissions, **statistical uncertainty analysis**; Energy Conservation (Amendment) Act 2022, Environment Protection Act 1986, CCTS 2023; data and system auditing; sampling techniques; verifying accuracy and **sufficiency and appropriateness of evidence**; sector-specific monitoring and reporting; conformity assessment against CCTS procedures.
- Independent reviewer must be able to confirm completeness and integrity of information, **challenge missing or contradictory information, and check data trails** so the internal documentation supports the opinion (4.4.4, 5.4.4). This is the strongest fit for automation.
- Agency must monitor personnel competence and performance periodically and have a process to identify training needs (5.6.5-5.6.6).

## 5. Records, transparency, complaints (s.6.2-6.5)
- Keep records of verification activity, competence and impartiality for at least **3 years** from completion. Valid forms: emails, documents, evidence, forms, minutes, contracts, reports, measurements, photographs, logbooks (6.2).
- Provide clear, traceable, accurate information about activities on request (6.4.2). Publicly available: process description, impartiality commitment, list of activities by mechanism and sector scope, complaints/appeals process (6.4.1).
- Appeals/complaints: documented process, tracking and recording, acknowledgement, outcome to complainant, decision by someone not involved in the contested decision, no discrimination (6.3).
- Management system must include policies, management review, internal audits, corrective actions, risk/opportunity actions, records (6.5).

## 6. Obligations to BEE and loss of accreditation
- Notify BEE within **30 days** of changes to: legal/financial/organisational status, key managerial staff, policies/procedures, capability, sector scope, conformance with criteria, serious stakeholder complaints, anything that impairs normal functioning (12.1.1).
- BEE may request details of verifications and an **annual report on verification activity**, may do witness audits, and may visit premises (7.2.7, 10.1).
- Suspension grounds (8.4): unnotified major change; verification not done per the Detailed Procedure; persistent failure of performance monitoring plus poor corrective action; pending judicial process for malpractice/fraud; unpaid annual fee. Withdrawal (8.5): unremedied suspension after 6 months, false or concealed information, serious breach, proven professional misconduct or fraud.
- Validity 5 years; apply for renewal **6 months before expiry** (8.1, 8.3). A hearing precedes suspension or withdrawal.
- Pending judicial matters relevant to ACVA functions must be reported to BEE promptly (4.1.4). Records of past and pending cases must be kept (4.1.3).

## 7. Suggested automation hooks (our inference, not in the source)
- Engagement setup gate: sector in accredited scope, team roles filled with credential evidence, reviewer independent of team, no prior advisory work for the entity.
- Credential register with expiry dates for ISO 14064 certificates, auditor certificates, ISO 14065, and ACVA accreditation/renewal window.
- 30-day change clock: any change in team lead/members or status opens a notification task.
- Evidence index per engagement supporting reviewer checks (completeness, contradictions, data trails) and 3-year retention, immutable once signed off.
- Annual verification report assembled from engagement records.

## 8. Deliberately not captured
Fee amounts, AAC membership and meeting rules, scoring matrix (Annexure F), application and CV forms, grievance timelines against AAC decisions, financial thresholds (INR 50 lakh turnover / INR 20 lakh net worth). Re-read the PDF if a feature needs them.

## 9. Known oddities in the source
- Two clauses are numbered 7.3.4. Annexure labels are inconsistent (the text calls the scoring sheet "Annexure", the file labels it Annexure F).
- "Proof of association" age requirements differ across forms (2 months vs 1 month).
- Table 3 text is split across pages 6-7; the 10-year sector-expert row belongs to Table 3 (compliance).