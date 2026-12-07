"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { readJson } from "@/lib/read-json";

/** Fetches the binder and saves it. A failure is shown here, not as raw JSON in a new tab. */
export function BinderDownloadButton({
  engagementId,
  label = "Download binder (PDF)",
  primary = false,
}: {
  engagementId: string;
  label?: string;
  primary?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/desk-review/binder?engagementId=${encodeURIComponent(engagementId)}`);
      if (!res.ok || !res.headers.get("content-type")?.includes("application/pdf")) {
        const body = (await readJson(res)) as { error?: string } | null;
        throw new Error(body?.error ?? `The binder could not be built (HTTP ${res.status}).`);
      }
      const blob = await res.blob();
      const name = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(res.headers.get("content-disposition") ?? "")?.[1];
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name ? decodeURIComponent(name) : "desk-review-binder.pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success("Binder downloaded");
    } catch (e) {
      const message = e instanceof Error ? e.message : "The binder could not be built.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void download()}
        disabled={busy}
        className={
          primary
            ? "inline-flex items-center gap-2 rounded-lg bg-mist-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-mist-800 disabled:opacity-60"
            : "inline-flex items-center gap-1.5 rounded-md border border-mist-300 bg-white px-3 py-1.5 text-xs font-medium text-mist-800 shadow-xs hover:bg-mist-50 disabled:opacity-60"
        }
      >
        <Download className={`h-3.5 w-3.5 ${busy ? "animate-pulse" : ""}`} />
        {busy ? "Building binder…" : label}
      </button>
      {error ? <span className="max-w-xs text-right text-[11px] text-rose-700">{error}</span> : null}
    </span>
  );
}
