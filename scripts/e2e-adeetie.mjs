/**
 * End-to-end smoke for the ADEETIE workflow: signup → firm → ADEETIE Foundry engagement →
 * stage moves that need outcome records → outcome records → sanctioned loan → subvention panel.
 * Prints statuses only.
 *
 * It WRITES to the Supabase project in frontend/.env.local: a new test user, a new firm
 * and one engagement, all named "E2E ADEETIE". Outcome records cannot be deleted, so the
 * engagement stays. It refuses to run unless E2E_CONFIRM_PROJECT names that project's ref:
 *
 *   $env:E2E_CONFIRM_PROJECT = "<project ref>"; npm run e2e:adeetie
 *
 * Needs: the app on http://localhost:3000 (npm run dev) and migrations up to 0033 applied.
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
const app = process.env.E2E_APP_URL ?? "http://localhost:3000";

if (process.env.E2E_CONFIRM_PROJECT !== ref) {
  console.log(
    `REFUSED: this writes a test user, firm and engagement to Supabase project "${ref}". ` +
      `Set E2E_CONFIRM_PROJECT=${ref} to confirm.`
  );
  process.exit(3);
}

const email = `vs.adeetie.${Date.now()}@example.com`;
const password = "VerifyStack-e2e-pass-1";
const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj " +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"
);

function fail(step, extra) {
  console.log("FAIL", step, extra ?? "");
  process.exit(2);
}

const created = await fetch(`${url}/auth/v1/admin/users`, {
  method: "POST",
  headers: { apikey: secret, Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
  body: JSON.stringify({ email, password, email_confirm: true }),
});
console.log("1_create_user", created.status);
if (!created.ok) fail("create_user", await created.text());

const tokenRes = await fetch(`${url}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: { apikey: pub, "Content-Type": "application/json" },
  body: JSON.stringify({ email, password }),
});
console.log("2_password_grant", tokenRes.status);
if (!tokenRes.ok) fail("password_grant", await tokenRes.text());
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
async function postJson(path, body, method = "POST") {
  const res = await api(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

const boot = await postJson("/api/bootstrap", { firmName: "E2E ADEETIE Energy Auditors" });
console.log("3_bootstrap", boot.status, boot.json.ok, boot.json.role ?? "");
if (!boot.json.ok) fail("bootstrap", JSON.stringify(boot.json));

// The wizard warns, and does not block, when the firm records no BEE empanelment.
const wizard = await api("/engagements/new");
const wizardHtml = await wizard.text();
console.log("4_wizard", wizard.status);

const eng = await postJson("/api/engagements", {
  packId: "ADEETIE-FOUNDRY-v1",
  clientName: "E2E ADEETIE Satluj Castings (synthetic)",
  plantName: "Batala unit 1",
  complianceYear: "FY2024-25",
  adeetieCluster: "Batala, Jalandhar & Ludhiana",
  adeetieState: "Punjab",
  enterpriseCategory: "Small",
  udyamRegistrationNo: "UDYAM-PB-05-1234567",
  loanAmountInr: 20000000,
  projectCostInr: 30000000,
  sanctionedInterestRatePct: 10,
});
console.log("5_engagement", eng.status, eng.json.ok, eng.json.engagement?.id ?? eng.json.error ?? "");
if (!eng.json.ok) fail("engagement", JSON.stringify(eng.json));
const id = eng.json.engagement.id;

const home = await api(`/engagements/${id}`);
const homeHtml = await home.text();
console.log("6_overview", home.status, homeHtml.includes("Proposed loan"), !homeHtml.includes(">Desk review<"));
if (home.status !== 200) fail("overview");

async function move(stage, note) {
  return postJson(`/api/engagements/${id}/stage`, { stage, ...(note ? { note } : {}) });
}
for (const s of ["IGEA", "DPR_DRAFT", "DPR_REVIEW", "DPR_FINAL"]) {
  const r = await move(s);
  console.log(`7_stage_${s}`, r.status, r.json.ok);
  if (!r.json.ok) fail(`stage_${s}`, JSON.stringify(r.json));
}

// DPR approved needs the committee's decision (ADR 0031).
const blocked = await move("DPR_APPROVED");
console.log("8_stage_DPR_APPROVED_without_record", blocked.status, blocked.json.error ?? "");
if (blocked.json.ok || !/committee decision/i.test(blocked.json.error ?? "")) fail("proof_gate_did_not_hold", JSON.stringify(blocked.json));

const decision = await postJson(`/api/engagements/${id}/outcomes`, {
  recordType: "committee_decision",
  outcome: "approved",
  occurredOn: "2025-06-24",
  issuer: "Technical Committee, BEE (E2E)",
  referenceNo: "E2E/TC/045",
});
console.log("9_committee_decision", decision.status, decision.json.ok, decision.json.error ?? "");
if (!decision.json.ok) fail("committee_decision", JSON.stringify(decision.json));

for (const s of ["DPR_APPROVED", "LOAN"]) {
  const r = await move(s);
  console.log(`10_stage_${s}`, r.status, r.json.ok);
  if (!r.json.ok) fail(`stage_${s}`, JSON.stringify(r.json));
}

const noSanction = await move("IMPLEMENTATION");
console.log("11_stage_IMPLEMENTATION_without_sanction", noSanction.status, noSanction.json.error ?? "");
if (noSanction.json.ok) fail("sanction_gate_did_not_hold");

const upload = await api("/api/documents", {
  method: "POST",
  headers: {
    "Content-Type": "application/pdf",
    "x-filename": encodeURIComponent("e2e-sanction-letter.pdf"),
    "x-engagement-id": id,
  },
  body: PDF,
});
const uploadJson = await upload.json();
console.log("12_upload_letter", upload.status, uploadJson.ok, uploadJson.error ?? "");
if (!uploadJson.ok) fail("upload", JSON.stringify(uploadJson));
const letterId = uploadJson.document.id;

const sanction = await postJson(`/api/engagements/${id}/outcomes`, {
  recordType: "loan_sanction",
  outcome: "sanctioned",
  occurredOn: "2025-08-12",
  issuer: "Sample Bank Ltd (E2E)",
  referenceNo: "E2E/SAN/118",
  documentId: letterId,
  amountInr: 18000000,
  ratePct: 9.5,
});
console.log("13_loan_sanction", sanction.status, sanction.json.ok, sanction.json.error ?? "");
if (!sanction.json.ok) fail("loan_sanction", JSON.stringify(sanction.json));

const implementation = await move("IMPLEMENTATION");
console.log("14_stage_IMPLEMENTATION", implementation.status, implementation.json.ok);
if (!implementation.json.ok) fail("stage_IMPLEMENTATION", JSON.stringify(implementation.json));

// A letter a record cites cannot be removed (ADR 0028).
const del = await api(`/api/documents/${letterId}`, { method: "DELETE" });
console.log("15_delete_cited_letter", del.status);
if (del.status !== 409) fail("cited_letter_was_removable", await del.text());

const claim = await postJson(`/api/engagements/${id}`, { claimedSubventionPct: 5 }, "PATCH");
console.log("16_claimed_subvention", claim.status, claim.json.ok, claim.json.error ?? "");

const after = await api(`/engagements/${id}`);
const afterHtml = await after.text();
console.log(
  "17_overview_after",
  after.status,
  afterHtml.includes("Sanctioned loan"),
  afterHtml.includes("Interest subvention")
);
if (!afterHtml.includes("Interest subvention")) fail("subvention_panel_missing");

console.log("WIZARD_WARNED", wizardHtml.includes("Firm empanelment not on record"));
console.log("E2E_ADEETIE_OK", id);
