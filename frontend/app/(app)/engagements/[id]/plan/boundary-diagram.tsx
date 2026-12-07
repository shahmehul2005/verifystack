"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EvidencePageViewer } from "@/components/workbench/evidence-page-viewer";
import { useSoftReload } from "@/lib/soft-reload";
import { readJson } from "@/lib/read-json";
import { BOUNDARY_DIAGRAM_ACCEPT, BOUNDARY_DIAGRAM_SLOT } from "@verifystack/backend/domain/planning/boundary";

export interface BoundaryDiagramDoc {
  id: string;
  name: string;
  mimeType: string;
  sha256: string;
  uploadedAt: string;
}

/** Stores a boundary diagram under the plan's reserved slot. The file is kept as evidence and never read. */
export function BoundaryDiagramUpload({ engagementId, hasDiagram }: { engagementId: string; hasDiagram: boolean }) {
  const { softReload } = useSoftReload();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
          "x-filename": encodeURIComponent(file.name),
          "x-engagement-id": engagementId,
          "x-slot": BOUNDARY_DIAGRAM_SLOT,
        },
        body: await file.arrayBuffer(),
      });
      const json = (await readJson(res)) as { ok?: boolean; error?: string; deduped?: boolean } | null;
      if (!res.ok || !json?.ok) throw new Error(json?.error ?? `Upload failed (${res.status})`);
      toast.success(json.deduped ? "That diagram was already on file; it is now the plan's boundary diagram." : "Boundary diagram stored");
      softReload();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Upload failed";
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <input
        ref={inputRef}
        type="file"
        accept={BOUNDARY_DIAGRAM_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
        }}
      />
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => inputRef.current?.click()}>
        <Upload />
        {pending ? "Storing…" : hasDiagram ? "Upload a new version" : "Add boundary diagram"}
      </Button>
      <span className="text-[11px] text-mist-500">PDF, PNG, JPEG or WebP. Earlier versions are kept.</span>
      {error ? <span className="text-[11px] text-rose-700">{error}</span> : null}
    </div>
  );
}

/** The latest diagram, shown in full. */
export function BoundaryDiagramView({ doc }: { doc: BoundaryDiagramDoc }) {
  return (
    <div className="space-y-2">
      <EvidencePageViewer src={`/api/documents/${doc.id}/file`} mimeType={doc.mimeType} page={1} bbox={null} />
      <p className="text-center text-[11px] text-mist-500">
        {doc.name} · SHA-256 <span className="font-mono">{doc.sha256.slice(0, 12)}…</span> ·{" "}
        <a href={`/api/documents/${doc.id}/file?download=1`} className="underline underline-offset-2" download>
          Download
        </a>
      </p>
    </div>
  );
}
