/**
 * Load the two ADEETIE guideline documents into the regulatory citation corpus.
 *
 * Dry run by default: plans the chunks, prints what would be written and touches
 * neither the network nor the database. Writing needs `--commit`.
 *
 *   npm run citations:ingest-adeetie
 *   npm run citations:ingest-adeetie -- --pdf-dir d:/VERIFYsTACK
 *   npm run citations:ingest-adeetie -- --pdf-dir d:/VERIFYsTACK --commit
 *
 * `--pdf-dir` checks each PDF's SHA-256 against the one pinned in
 * `domain/citations/adeetieGuidelines.ts`, so the ingested text is proven to come
 * from that exact file. `--commit` requires it.
 *
 * `--commit` reads frontend/.env.local, prints the Supabase host it is about to
 * write to, then needs GEMINI_API_KEY (embeddings) and the service role. It adds
 * documents only. It never deletes, and it skips a document already loaded
 * (matched on the hash of the text). Removing the synthetic corpus is a separate,
 * deliberate step.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { planDocument } from "@verifystack/backend/domain/citations/ingest";
import {
  ADEETIE_GUIDELINES,
  type AdeetieGuidelineDocument,
} from "@verifystack/backend/domain/citations/adeetieGuidelines";

function loadEnvLocal() {
  const path = resolve("frontend/.env.local");
  try {
    const text = readFileSync(path, "utf8");
    for (const line of text.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq < 1) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = value;
    }
  } catch {
    // Env may already be in the process.
  }
}

function sha256File(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function verifyPdfs(dir: string, docs: AdeetieGuidelineDocument[]): string[] {
  const problems: string[] = [];
  for (const doc of docs) {
    const path = join(dir, doc.sourceFile);
    let actual: string;
    try {
      actual = sha256File(path);
    } catch {
      problems.push(`${doc.sourceFile}: not found in ${dir}`);
      continue;
    }
    if (actual !== doc.sourceSha256) {
      problems.push(
        `${doc.sourceFile}: SHA-256 is ${actual}, expected ${doc.sourceSha256}. ` +
          `This is not the file the text was read from.`
      );
    } else {
      console.log(`  ok  ${doc.sourceFile}  sha256 ${actual.slice(0, 16)}...`);
    }
  }
  return problems;
}

async function run() {
  const args = process.argv.slice(2);
  const commit = args.includes("--commit");
  const dirIdx = args.indexOf("--pdf-dir");
  const pdfDir = dirIdx >= 0 ? args[dirIdx + 1] : undefined;
  if (dirIdx >= 0 && !pdfDir) throw new Error("--pdf-dir needs a directory");
  if (commit && !pdfDir) {
    throw new Error("--commit needs --pdf-dir, so the text is checked against the source PDFs.");
  }

  console.log(commit ? "Mode: COMMIT (writes to the database)" : "Mode: dry run (no network, no writes)");

  if (pdfDir) {
    console.log(`Checking PDFs in ${pdfDir}`);
    const problems = verifyPdfs(pdfDir, ADEETIE_GUIDELINES);
    if (problems.length > 0) {
      for (const p of problems) console.error(`  FAIL ${p}`);
      process.exitCode = 1;
      return;
    }
  } else {
    console.log("PDF check skipped (no --pdf-dir).");
  }

  for (const doc of ADEETIE_GUIDELINES) {
    const plan = planDocument(doc);
    const pages = plan.chunks.map((c) => c.pageNumber).filter((p): p is number => p != null);
    console.log(
      `\n${plan.title}\n` +
        `  scheme ${plan.scheme}, sector ${plan.sectorOrCluster ?? "none (scheme-wide)"}, ` +
        `effective ${plan.effectiveDate ?? "not stated"}\n` +
        `  ${plan.chunks.length} chunks, pages ${Math.min(...pages)}-${Math.max(...pages)}, ` +
        `text hash ${plan.rawFileHash.slice(0, 16)}...`
    );
  }

  if (!commit) {
    console.log("\nDry run only. Nothing was written. Add --commit to load these.");
    return;
  }

  loadEnvLocal();
  const host = (() => {
    try {
      return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").host;
    } catch {
      return "(unreadable NEXT_PUBLIC_SUPABASE_URL)";
    }
  })();
  console.log(`\nWriting to Supabase project ${host}`);

  // Loaded only here so a dry run never reads credentials or opens a client.
  const { createServiceClient } = await import("@verifystack/backend/lib/supabase/admin");
  const { ingestDocuments } = await import("@verifystack/backend/domain/citations/ingest");
  type Db = Parameters<typeof ingestDocuments>[0];

  const supabase = createServiceClient();
  if (!supabase) throw new Error("Supabase service role is not configured");

  const report = await ingestDocuments(supabase as unknown as Db, ADEETIE_GUIDELINES);
  console.log(JSON.stringify(report, null, 2));
}

run().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
