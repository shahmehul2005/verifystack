/**
 * End-to-end for a CCTS engagement against a running app on localhost:3000, through every gate
 * added by ADR 0028 and ADR 0029: terms, the versioned reported statement, the team, a plan with
 * the 6(8) parts, control and sample tests, communications, a completed site visit, materiality,
 * the opinion, the independent review, both signatures and the CCTS report.
 *
 * Creates two throwaway example.com users (a lead verifier and an independent reviewer) and a firm.
 * Prints statuses only. Needs migrations 0031 and 0032.
 */
import { readFileSync } from "node:fs";

function loadEnv(path) {
  const out = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return out;
}

const env = loadEnv(new URL("../frontend/.env.local", import.meta.url));
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const pub = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const secret = env.SUPABASE_SERVICE_ROLE;
const ref = new URL(url).host.split(".")[0];
const app = "http://localhost:3000";
const stamp = Date.now();
const password = "VerifyStack-e2e-pass-1";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);
const admin = { apikey: secret, Authorization: `Bearer ${secret}` };

let failures = 0;
function check(step, ok, extra = "") {
  console.log(ok ? "PASS" : "FAIL", step, extra);
  if (!ok) failures++;
  return ok;
}
function stop(step, extra) {
  console.log("STOP", step, extra ?? "");
  process.exit(2);
}

async function signIn(email) {
  const created = await fetch(`${url}/auth/v1/admin/users`, {
    method: "POST",
    headers: { ...admin, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  if (!created.ok) stop("create_user", await created.text());
  const user = await created.json();
  const tokenRes = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: pub, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!tokenRes.ok) stop("password_grant", await tokenRes.text());
  const s = await tokenRes.json();
  const cookie = `sb-${ref}-auth-token=${encodeURIComponent(
    JSON.stringify({ access_token: s.access_token, refresh_token: s.refresh_token, expires_in: s.expires_in, expires_at: s.expires_at, token_type: "bearer", user: s.user })
  )}`;
  const api = (path, init = {}) => fetch(`${app}${path}`, { ...init, headers: { Cookie: cookie, ...(init.headers ?? {}) }, redirect: "manual" });
  const post = async (path, body) => {
    const res = await api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  };
  const page = async (path) => {
    const res = await api(path);
    return { status: res.status, html: await res.text() };
  };
  return { id: user.id, api, post, page };
}

// --- Firm, two people ----------------------------------------------------------------------------
const lead = await signIn(`vs.ccts.lead.${stamp}@example.com`);
const boot = await lead.post("/api/bootstrap", { firmName: "E2E CCTS LLP", role: "lead_verifier" });
if (!boot.json.ok) stop("bootstrap", JSON.stringify(boot.json));
const organizationId = boot.json.organizationId;
const reviewer = await signIn(`vs.ccts.reviewer.${stamp}@example.com`);
// Test scaffolding: add the reviewer to the firm directly, as an accepted invite would.
const mem = await fetch(`${url}/rest/v1/memberships`, {
  method: "POST",
  headers: { ...admin, "Content-Type": "application/json", Prefer: "return=minimal" },
  body: JSON.stringify({ organization_id: organizationId, user_id: reviewer.id, role: "independent_reviewer", display_name: "E2E Reviewer" }),
});
if (mem.status >= 300) stop("reviewer_membership", await mem.text());

const eng = await lead.post("/api/engagements", {
  packId: "CCTS-CEMENT-v1",
  clientName: "E2E Cement Works",
  plantName: "Line 1",
  complianceYear: "FY2025-26",
  geiTarget: 0.82,
});
if (!eng.json.ok) stop("engagement", JSON.stringify(eng.json));
const engagementId = eng.json.engagement.id;
console.log("engagement", engagementId);

// --- Evidence ------------------------------------------------------------------------------------
const docs = {};
for (const slot of ["proforma_workbook", "production_evidence", "coal_quality", "grid_electricity", "monitoring_plan", "data_flow_sop", "ghg_report"]) {
  const upload = await lead.api("/api/documents", {
    method: "POST",
    headers: { "Content-Type": "image/png", "x-filename": encodeURIComponent(`${slot}.png`), "x-engagement-id": engagementId },
    body: Buffer.concat([PNG, Buffer.from(`${slot}-${stamp}`)]),
  });
  const j = await upload.json();
  if (!j.ok) stop("upload_" + slot, JSON.stringify(j));
  docs[slot] = j.document.id;
  if (slot === "ghg_report") continue; // the entity's report; no pack slot, it is the statement's source
  const assigned = await lead.api(`/api/documents/${j.document.id}/slot`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slot }),
  });
  if (assigned.status !== 200) stop("slot_" + slot, await assigned.text());
}
const bbox = { x: 0.1, y: 0.2, width: 0.3, height: 0.05 };
for (const f of [
  { field_path: "quantity", value_json: 18247, unit: "t", source_text: "18,247 MT", document_id: docs.coal_quality },
  { field_path: "calorificValue", value_json: 4200, unit: "kcal/kg", source_text: "GCV 4,200 kcal/kg", document_id: docs.coal_quality },
  { field_path: "activeEnergy", value_json: 22166.64, unit: "MWh", source_text: "22,166.64 MWh", document_id: docs.grid_electricity },
  { field_path: "production", value_json: 1850000, unit: "t", source_text: "1,850,000 t", document_id: docs.production_evidence },
  { field_path: "process.calcinationEmissions", value_json: 520000, unit: "tCO2e", source_text: "520,000 tCO2e", document_id: docs.proforma_workbook },
]) {
  const ins = await fetch(`${url}/rest/v1/facts`, {
    method: "POST",
    headers: { ...admin, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ organization_id: organizationId, engagement_id: engagementId, page: 1, bbox, ...f }),
  });
  if (ins.status >= 300) stop("fact_" + f.field_path, await ins.text());
}
const run = await lead.post("/api/runs", { engagementId });
if (!check("run", run.json.ok === true, run.json.error ?? "")) stop("run");
const runRow = await (
  await fetch(`${url}/rest/v1/calculation_runs?engagement_id=eq.${engagementId}&method=eq.GEI&select=result&order=created_at.desc&limit=1`, { headers: admin })
).json();
const r = runRow[0]?.result ?? {};
const streams = (r.streams ?? []).filter((s) => (s.emissions?.value ?? 0) > 0);
const tonnes = (q) => (q?.value ?? 0) / 1000;
const direct = tonnes(r.scope1) - tonnes(r.deductions);
const indirect = tonnes(r.scope2);
const total = tonnes(r.totalEmissions);
console.log("streams", streams.map((s) => s.streamId).join(","));

// --- Terms ---------------------------------------------------------------------------------------
const terms = {
  engagementType: "verification",
  levelOfAssurance: "reasonable",
  objectives: "Express an opinion, with reasonable assurance, on the GHG emissions report for FY2025-26.",
  criteria: [{ title: "Detailed Procedure for Compliance Mechanism under CCTS", version: "v1.0, July 2024" }],
  scope: { boundary: "Gate-to-gate boundary of the plant.", ghgs: ["CO2"], periodStart: "2025-04-01", periodEnd: "2026-03-31", exclusions: "" },
  materiality: { quantitativePct: 2, basis: "per_category", qualitative: "Systematic omission of a source stream or gas." },
  responsibleParty: "E2E Cement Works, Line 1",
  intendedUsers: ["Bureau of Energy Efficiency"],
};
const loose = await lead.post("/api/terms", { engagementId, terms: { ...terms, levelOfAssurance: "limited" } });
check("terms_loose_blocked", loose.json.outcome === "blocked", loose.json.outcome);
const good = await lead.post("/api/terms", { engagementId, terms });
check("terms_complete", good.json.outcome === "complete", good.json.outcome);

// --- Reported statement v1 -----------------------------------------------------------------------
const values = { direct, indirect, deductions: tonnes(r.deductions), total, output: r.production?.value ?? 0 };
const noSource = await lead.post("/api/statement", {
  engagementId,
  statement: { values, sourceDocumentId: null, sourcePage: null, sourceReference: "", reason: "", findingIds: [] },
});
check("statement_needs_source", noSource.status === 422, noSource.json.error ?? "");
const v1 = await lead.post("/api/statement", {
  engagementId,
  statement: { values: { ...values, indirect: indirect - 2, total: total - 2 }, sourceDocumentId: docs.ghg_report, sourcePage: 3, sourceReference: "GHG report table 2", reason: "", findingIds: [] },
});
check("statement_v1", v1.json.ok && v1.json.version === 1, v1.json.error ?? "");

// --- Plan without team: refused ------------------------------------------------------------------
const visit = { id: "v1", plannedFor: "2026-05-04", location: "Plant", scope: "Weighbridge, lab, meters" };
const factors = ["entity_history", "data_source", "process_complexity", "boundary_clarity", "management_controls", "prior_findings"].map((key) => ({
  key,
  rating: "low",
  rationale: "E2E rating",
}));
const sources = [
  ...streams.map((s) => ({
    streamId: s.streamId,
    label: s.label,
    inherentRisk: "low",
    controlRisk: "low",
    rationale: "E2E: metered and logged",
    population: { description: "monthly record", count: 3 },
    selection: "random",
  })),
];
const planContent = {
  factors,
  visits: [visit],
  sources,
  activities: [{ id: "a1", description: "Vouch monthly records to source" }],
  interviews: [{ id: "i1", role: "Lab chemist", topic: "GCV sampling and NABL checks" }],
  controlsToTest: ["data_flow", "segregation_of_duties"],
};
const saved = await lead.post("/api/plan", { engagementId, action: "save", content: planContent });
check("plan_saved", saved.json.ok === true, saved.json.error ?? "");
const early = await lead.post("/api/plan", { engagementId, action: "approve" });
check("plan_approval_needs_team", early.status === 422 && /team/i.test(early.json.error ?? ""), early.json.error ?? "");

// --- Team ----------------------------------------------------------------------------------------
const lv = (id, name, role, userId) => ({
  id,
  userId,
  name,
  role,
  credentials: [
    { kind: role === "verifier" ? "bee_certified_energy_auditor" : "bee_accredited_energy_auditor", reference: `BEE-${id}` },
    { kind: "iso_14064_lead_verifier", reference: `LV-${id}`, validUntil: "2030-12-31" },
  ],
});
const small = await lead.post("/api/team/engagement", {
  engagementId,
  team: { members: [lv("lead", "E2E Lead", "lead_verifier", lead.id), lv("rev", "E2E Reviewer", "independent_reviewer", reviewer.id)] },
});
check("team_small_incomplete", small.json.outcome === "incomplete", (small.json.blockers ?? []).map((b) => b.code).join(","));
const team = await lead.post("/api/team/engagement", {
  engagementId,
  team: {
    members: [
      lv("lead", "E2E Lead", "lead_verifier", lead.id),
      lv("v1", "E2E Verifier One", "verifier"),
      lv("v2", "E2E Verifier Two", "verifier"),
      { id: "se", name: "E2E Sector Expert", role: "sector_expert", external: true, agreementReference: "AGR-2026-01", credentials: [{ kind: "sector_experience", reference: "Cement kilns", years: 14 }] },
      lv("rev", "E2E Reviewer", "independent_reviewer", reviewer.id),
    ],
  },
});
check("team_complete", team.json.outcome === "complete", (team.json.blockers ?? []).map((b) => b.message).join(" "));

const approved = await lead.post("/api/plan", { engagementId, action: "approve" });
check("plan_approved", approved.json.ok === true, approved.json.error ?? "");
const planPage = await lead.page(`/engagements/${engagementId}/plan`);
check("plan_page_shows_team_and_sampling", planPage.status === 200 && planPage.html.includes("Verification team") && planPage.html.includes("Data sampling plan"));

// --- Testing -------------------------------------------------------------------------------------
const testingPage = await lead.page(`/engagements/${engagementId}/testing`);
check("testing_page_200", testingPage.status === 200 && testingPage.html.includes("Data controls"), String(testingPage.status));
const ctl1 = await lead.post("/api/controls", {
  engagementId,
  test: { controlKey: "data_flow", description: "Traced the March coal figure from weighbridge to pro forma.", method: "walkthrough", result: "effective", note: "", documentIds: [] },
});
const ctl2 = await lead.post("/api/controls", {
  engagementId,
  test: { controlKey: "segregation_of_duties", description: "Checked who enters and who approves DPR figures.", method: "inspection", result: "deviation", note: "Same clerk enters and approves.", documentIds: [] },
});
check("controls_recorded", ctl1.json.ok && ctl2.json.ok, ctl1.json.error ?? ctl2.json.error ?? "");
const unknownStream = await lead.post("/api/samples", {
  engagementId, streamId: "not-in-plan", itemRef: "x", testType: "vouching", reportedValue: 1, verifiedValue: 1, unit: "t", result: "agrees", documentId: null, page: null, note: "",
});
check("sample_outside_plan_refused", unknownStream.status === 422, unknownStream.json.error ?? "");
let sampleFail = 0;
for (const s of sources) {
  for (const month of ["Apr", "May", "Jun"]) {
    // One grid record is 15 over: 15 of 300 tested = 5% of indirect emissions, above the 2% threshold.
    const differs = s.streamId === streams.find((x) => x.scope === 2)?.streamId && month === "May";
    const res = await lead.post("/api/samples", {
      engagementId,
      streamId: s.streamId,
      itemRef: `${month} 2025`,
      testType: "vouching",
      reportedValue: 100,
      verifiedValue: differs ? 85 : 100,
      unit: "unit",
      result: differs ? "differs" : "agrees",
      documentId: docs.coal_quality,
      page: 1,
      note: "",
    });
    if (!res.json.ok) sampleFail++;
  }
}
check("samples_recorded", sampleFail === 0, `${sampleFail} failed`);

// --- Communications and visit --------------------------------------------------------------------
for (const c of [
  { kind: "team_notified", summary: "Team roles and names sent to the plant head by email.", referenceVersion: 2 },
  { kind: "opening_meeting", summary: "Opening meeting: scope, plan and schedule agreed with the energy manager.", referenceVersion: null },
]) {
  const res = await lead.post("/api/communications", {
    engagementId,
    communication: { ...c, occurredOn: "2026-05-04", attendees: "Plant head, energy manager", findingIds: [], documentIds: [] },
  });
  if (!res.json.ok) check("communication_" + c.kind, false, res.json.error ?? "");
}
const commsPage = await lead.page(`/engagements/${engagementId}/communications`);
check("communications_page", commsPage.status === 200 && commsPage.html.includes("Team roles sent to the entity"));
const sv = await lead.post("/api/fieldwork/visits", { engagementId, plannedFor: "2026-05-04", location: "Plant", scope: "Weighbridge, lab, meters" });
const visitId = sv.json.visit?.id ?? sv.json.id;
const done = await lead.api("/api/fieldwork/visits", {
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ engagementId, visitId, status: "completed" }),
});
check("site_visit_completed", sv.json.ok && done.status === 200, sv.json.error ?? String(done.status));

// --- Statement v2 --------------------------------------------------------------------------------
const noReason = await lead.post("/api/statement", {
  engagementId,
  statement: { values, sourceDocumentId: docs.ghg_report, sourcePage: 3, sourceReference: "Revised table 2", reason: "", findingIds: [] },
});
check("statement_revision_needs_reason", noReason.status === 422, noReason.json.error ?? "");
const v2 = await lead.post("/api/statement", {
  engagementId,
  statement: { values, sourceDocumentId: docs.ghg_report, sourcePage: 3, sourceReference: "Revised table 2", reason: "Grid import corrected after clarification of the April bill.", findingIds: [] },
});
check("statement_v2", v2.json.ok && v2.json.version === 2, v2.json.error ?? "");

// --- Conclusion ----------------------------------------------------------------------------------
const signoffPage = await lead.page(`/engagements/${engagementId}/signoff`);
check("signoff_shows_changes", signoffPage.html.includes("Changes from the initial submission"));
const unmodified = await lead.post("/api/opinion", {
  engagementId,
  opinion: { type: "unmodified", reasons: "", conclusion: "In our opinion the statement is fairly stated in all material respects." },
});
check("unmodified_refused_by_projection", unmodified.json.ok !== true, unmodified.json.error ?? "");
const modified = await lead.post("/api/opinion", {
  engagementId,
  opinion: {
    type: "modified",
    reasons: "A projected error in grid electricity exceeds 2% of indirect emissions; segregation of duties has a deviation.",
    conclusion: "Except for the matter described, the statement is fairly stated in all material respects.",
  },
});
check("opinion_recorded", modified.json.ok === true, modified.json.error ?? "");
const reviewerOpinion = await reviewer.post("/api/opinion", { engagementId, opinion: { type: "modified", reasons: "x".repeat(40), conclusion: "y".repeat(40) } });
check("reviewer_cannot_form_opinion", reviewerOpinion.status === 403, String(reviewerOpinion.status));

// --- Close any blocking rule findings, as the entity's answers would ------------------------------
const findings = await (await fetch(`${url}/rest/v1/findings?engagement_id=eq.${engagementId}&select=id,severity,state`, { headers: admin })).json();
for (const f of findings.filter((x) => x.severity === "block" && x.state !== "closed")) {
  await lead.api("/api/findings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ engagementId, findingId: f.id, state: "closed" }) });
}

// --- Acceptance, review, signatures --------------------------------------------------------------
const accept = await lead.post("/api/acceptance", {
  engagementId,
  declaration: {
    advisedOnMonitoringPlan: false,
    relationshipWithEntity: false,
    consultancyOwnershipLink: false,
    otherImpartialityThreat: false,
    contractInAgencyName: true,
    contractReference: "E2E-CONTRACT-1",
    contractReviewJustification: "E2E run: cement is in scope and there is no prior advisory work.",
    sectorInAccreditedScope: true,
  },
});
check("acceptance_cleared", accept.json.outcome === "cleared", accept.json.error ?? accept.json.outcome);
const review = await reviewer.post("/api/technical-review", { engagementId, decision: "approved", comments: "Reviewed plan, sampling, controls, statement versions and the opinion." });
check("technical_review_by_named_reviewer", review.json.ok === true, review.json.error ?? "");
const leadSign = await lead.post("/api/signoff", { engagementId, attestorName: "E2E Lead", statement: "Named attestation for the E2E CCTS run.", role: "lead_verifier" });
check("lead_signed", leadSign.json.ok === true, leadSign.json.error ?? "");
const revSign = await reviewer.post("/api/signoff", { engagementId, attestorName: "E2E Reviewer", statement: "Independent reviewer attestation for the E2E CCTS run.", role: "independent_reviewer" });
check("reviewer_signed", revSign.json.ok === true, revSign.json.error ?? "");

// --- Report --------------------------------------------------------------------------------------
const report = await lead.api(`/api/reports?engagementId=${engagementId}&kind=ccts`);
const bytes = Buffer.from(await report.arrayBuffer());
check("ccts_report_pdf", report.status === 200 && bytes.subarray(0, 4).toString() === "%PDF", `${report.status} ${bytes.length} bytes`);

console.log(failures === 0 ? "E2E_CCTS_OK" : `E2E_CCTS_FAILED ${failures}`);
process.exit(failures === 0 ? 0 : 1);
