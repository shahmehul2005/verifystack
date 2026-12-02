/**
 * End-to-end for the ISO 14064-3 work (ADR 0028) against a running app on localhost:3000:
 * engagement terms (blocked, then complete), the reported statement, finding classification,
 * per-category materiality on the sign-off page, the opinion, and the opinion going stale.
 * Creates a throwaway example.com user and firm, like e2e-flow. Prints statuses only.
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
const email = `vs.iso.${Date.now()}@example.com`;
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

const created = await fetch(`${url}/auth/v1/admin/users`, {
  method: "POST",
  headers: { ...admin, "Content-Type": "application/json" },
  body: JSON.stringify({ email, password, email_confirm: true }),
});
if (!created.ok) stop("create_user", await created.text());
const tokenRes = await fetch(`${url}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: { apikey: pub, "Content-Type": "application/json" },
  body: JSON.stringify({ email, password }),
});
if (!tokenRes.ok) stop("password_grant", await tokenRes.text());
const session = await tokenRes.json();
const cookie = `sb-${ref}-auth-token=${encodeURIComponent(
  JSON.stringify({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_in: session.expires_in,
    expires_at: session.expires_at,
    token_type: "bearer",
    user: session.user,
  })
)}`;

async function api(path, init = {}) {
  const headers = { Cookie: cookie, ...(init.headers ?? {}) };
  return fetch(`${app}${path}`, { ...init, headers, redirect: "manual" });
}
async function post(path, body) {
  const res = await api(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
async function page(path) {
  const res = await api(path);
  return { status: res.status, html: await res.text() };
}

// The first member defaults to firm_admin, which cannot create engagements; take the lead role.
const boot = await post("/api/bootstrap", { firmName: "E2E ISO LLP", role: "lead_verifier" });
if (!boot.json.ok) stop("bootstrap", JSON.stringify(boot.json));
const organizationId = boot.json.organizationId;

const eng = await post("/api/engagements", {
  packId: "CCTS-CEMENT-v1",
  clientName: "E2E Cement Works",
  plantName: "Line 1",
  complianceYear: "FY2025-26",
  geiTarget: 0.82,
});
if (!eng.json.ok) stop("engagement", JSON.stringify(eng.json));
const engagementId = eng.json.engagement.id;
console.log("engagement", engagementId);

// One placeholder document per run-gated evidence slot of the cement pack.
const slotDocs = {};
for (const slot of ["proforma_workbook", "production_evidence", "coal_quality", "grid_electricity"]) {
  const upload = await api("/api/documents", {
    method: "POST",
    headers: { "Content-Type": "image/png", "x-filename": encodeURIComponent(`${slot}.png`), "x-engagement-id": engagementId },
    // Identical bytes are de-duplicated into one document, so make each file distinct.
    body: Buffer.concat([PNG, Buffer.from(slot)]),
  });
  const uploadJson = await upload.json();
  if (!uploadJson.ok) stop("upload_" + slot, JSON.stringify(uploadJson));
  const assigned = await api(`/api/documents/${uploadJson.document.id}/slot`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slot }),
  });
  if (assigned.status !== 200) stop("slot_" + slot, await assigned.text());
  slotDocs[slot] = uploadJson.document.id;
}

const bbox = { x: 0.1, y: 0.2, width: 0.3, height: 0.05 };
for (const f of [
  { field_path: "quantity", value_json: 18247, unit: "t", source_text: "18,247 MT", document_id: slotDocs.coal_quality },
  { field_path: "calorificValue", value_json: 4200, unit: "kcal/kg", source_text: "GCV 4,200 kcal/kg", document_id: slotDocs.coal_quality },
  { field_path: "activeEnergy", value_json: 22166.64, unit: "MWh", source_text: "22,166.64 MWh", document_id: slotDocs.grid_electricity },
  { field_path: "production", value_json: 1850000, unit: "t", source_text: "1,850,000 t", document_id: slotDocs.production_evidence },
  { field_path: "process.calcinationEmissions", value_json: 520000, unit: "tCO2e", source_text: "520,000 tCO2e", document_id: slotDocs.proforma_workbook },
]) {
  const ins = await fetch(`${url}/rest/v1/facts`, {
    method: "POST",
    headers: { ...admin, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ organization_id: organizationId, engagement_id: engagementId, page: 1, bbox, ...f }),
  });
  if (ins.status >= 300) stop("fact_" + f.field_path, await ins.text());
}

const run = await post("/api/runs", { engagementId });
if (!check("run", run.json.ok === true, run.json.error ?? "")) stop("run");

// 1. Plan page shows the terms card, prefilled with the per-category default.
const plan = await page(`/engagements/${engagementId}/plan`);
check("plan_page_200", plan.status === 200, String(plan.status));
check("plan_shows_terms_card", plan.html.includes("Engagement terms"));
check("plan_prefill_per_category", plan.html.includes("of total, and of direct and indirect each"));

// 2. Terms that break the CCTS rules are recorded as blocked, with the reason.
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
const loose = await post("/api/terms", {
  engagementId,
  terms: { ...terms, levelOfAssurance: "limited", materiality: { ...terms.materiality, quantitativePct: 5 } },
});
const codes = (loose.json.blockers ?? []).map((b) => b.code).sort();
check("terms_loose_blocked", loose.json.outcome === "blocked" && codes.length >= 2, `${loose.json.outcome} ${codes.join(",")}`);

const good = await post("/api/terms", { engagementId, terms });
check("terms_complete", good.json.ok && good.json.outcome === "complete" && good.json.version === 2, `${good.json.outcome} v${good.json.version}`);

const planAfter = await page(`/engagements/${engagementId}/plan`);
check("plan_shows_recorded_basis", planAfter.html.includes("total, and of direct and indirect each"));

// 3. Record the reported statement: total matches the recalculation, but direct and indirect
//    are shifted by the same amount in opposite directions. Only the per-category test sees it.
const runRow = await (
  await fetch(`${url}/rest/v1/calculation_runs?engagement_id=eq.${engagementId}&method=eq.GEI&select=result&order=created_at.desc&limit=1`, { headers: admin })
).json();
const r = runRow[0]?.result ?? {};
const t = (q) => (q?.value ?? 0) / 1000;
const direct = t(r.scope1) - t(r.deductions);
const indirect = t(r.scope2);
const total = t(r.totalEmissions);
console.log("recalc_t", JSON.stringify({ direct, indirect, total, output: r.production?.value }));
const shift = Math.round(indirect * 0.05 * 1000) / 1000; // 5% of indirect, well under 2% of total
for (const [fieldPath, value, unit] of [
  ["statement.directEmissions", direct + shift, "tCO2e"],
  ["statement.indirectEmissions", indirect - shift, "tCO2e"],
  ["statement.totalEmissions", total, "tCO2e"],
  ["statement.output", r.production?.value ?? 0, "t"],
]) {
  const d = await post("/api/declared", { engagementId, fieldPath, value, unit });
  if (!d.json.ok) stop("declared_" + fieldPath, JSON.stringify(d.json));
}
check("statement_recorded", true);

// 4. Classify one finding as a verifier decision.
const findings = await (
  await fetch(`${url}/rest/v1/findings?engagement_id=eq.${engagementId}&select=id,rule_id,severity,state`, { headers: admin })
).json();
console.log("findings", findings.length, findings.map((f) => f.rule_id).join(","));
if (!findings.length) {
  // Placeholder evidence raises no rule findings, so seed one to exercise classification.
  const seeded = await fetch(`${url}/rest/v1/findings`, {
    method: "POST",
    headers: { ...admin, "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({
      organization_id: organizationId,
      engagement_id: engagementId,
      rule_id: "E2E-SEEDED",
      title: "Seeded finding for the classification check",
      detail: "Seeded by scripts/e2e-iso.mjs.",
      clause_ref: "ISO 14064-3:2019 6.3.1",
      severity: "info",
      state: "open",
    }),
  });
  const body = await seeded.json();
  if (seeded.status >= 300) stop("seed_finding", JSON.stringify(body));
  findings.push(body[0]);
}
if (findings.length) {
  const bad = await post("/api/findings/classify", {
    engagementId, findingId: findings[0].id, kind: "observation", requestType: "CL", category: "none", magnitudeTco2e: 5, corrected: false,
  });
  check("classify_rejects_size_on_observation", bad.status === 400, bad.json.error ?? "");
  const ok = await post("/api/findings/classify", {
    engagementId, findingId: findings[0].id, kind: "observation", requestType: "CL", category: "none", magnitudeTco2e: null, corrected: false,
  });
  check("classify_ok", ok.json.ok === true, ok.json.error ?? "");
}

// 5. Sign-off page renders the conclusion section with the three materiality tests.
const signoff = await page(`/engagements/${engagementId}/signoff`);
check("signoff_page_200", signoff.status === 200, String(signoff.status));
check("signoff_no_migration_error", !/migration 0031/i.test(signoff.html));
check("signoff_shows_materiality", signoff.html.includes("Materiality") && signoff.html.includes("Verification opinion"));
check("signoff_per_category_text", signoff.html.includes("total emissions, and of direct and indirect each"));
const rows = ["total", "direct", "indirect"].filter((b) => new RegExp(`capitalize[^>]*>${b}<`).test(signoff.html));
check("signoff_three_buckets", rows.length === 3, rows.join(","));

// 6. Opinion: unmodified must be refused (indirect is materially misstated); then record one allowed.
const unmodified = await post("/api/opinion", {
  engagementId,
  opinion: { type: "unmodified", reasons: "", conclusion: "In our opinion the statement is fairly stated in all material respects." },
});
check("opinion_unmodified_refused", unmodified.json.ok !== true, unmodified.json.error ?? "");
let recorded = null;
for (const type of ["modified", "adverse", "disclaimer"]) {
  const res = await post("/api/opinion", {
    engagementId,
    opinion: {
      type,
      reasons: "Indirect emissions are misstated by more than 2% of the indirect category; open findings remain.",
      conclusion: "Except for the matter described, the statement is fairly stated in all material respects.",
    },
  });
  console.log("opinion_try", type, res.status, res.json.ok ?? false, res.json.error ?? "");
  if (res.json.ok) {
    recorded = type;
    break;
  }
}
check("opinion_recorded", recorded !== null, recorded ?? "none allowed");

const current = await page(`/engagements/${engagementId}/signoff`);
check("opinion_not_stale_yet", !current.html.includes("changed after the opinion was recorded"));

// 7. Change the statement: the opinion goes stale.
await post("/api/declared", { engagementId, fieldPath: "statement.output", value: (r.production?.value ?? 0) + 1, unit: "t" });
const stale = await page(`/engagements/${engagementId}/signoff`);
check("opinion_stale_after_change", stale.html.includes("changed after the opinion was recorded"));

console.log(failures === 0 ? "E2E_ISO_OK" : `E2E_ISO_FAILED ${failures}`);
process.exit(failures === 0 ? 0 : 1);
