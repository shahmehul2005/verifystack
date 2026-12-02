import type { ReactNode } from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { CctsReportModel, CctsReportTable } from "./ccts/model";
import { FINDING_KIND_LABEL } from "./ccts/model";

/**
 * CCTS verification report, laid out on the published Detailed Procedure Section 6(16):
 * summary and opinion, verification activities, record of interactions, findings and
 * misstatements, scope limitation, materiality, and the Form B items. It renders a model; it
 * computes nothing.
 */

/** The built-in Helvetica covers WinAnsi only. Characters outside it would print as blanks. */
export function pdfSafe(s: string): string {
  return s
    .replace(/\u2212/g, "-")
    .replace(/\u2082/g, "2")
    .replace(/\u2264/g, "<=")
    .replace(/\u2265/g, ">=")
    .replace(/\u2248/g, "~")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2192/g, "->")
    .replace(/[^\x09\x0a\x0d\x20-\x7e\u00a0-\u00ff\u2013\u2014\u2022\u2026\u20ac]/g, "?");
}

const ink = "#1c1917";
const mist = "#78716c";
const line = "#d6d3d1";

const s = StyleSheet.create({
  page: { paddingTop: 54, paddingBottom: 48, paddingHorizontal: 40, fontSize: 9, fontFamily: "Helvetica", color: ink, lineHeight: 1.35 },
  header: { position: "absolute", top: 18, left: 40, right: 40, fontSize: 7, color: "#92400e", backgroundColor: "#fffbeb", padding: 4 },
  // Placed from the top with no height: with the page lineHeight set, a fixed rendered Text that has a
  // height or is anchored with `bottom` is dropped by this react-pdf version.
  footer: { position: "absolute", top: 808, left: 40, right: 40, fontSize: 7, color: mist, textAlign: "right" },
  kicker: { fontSize: 8, letterSpacing: 1.2, color: mist, textTransform: "uppercase" },
  title: { fontSize: 20, fontFamily: "Helvetica-Bold", marginTop: 8, lineHeight: 1.2, marginBottom: 2 },
  subtitle: { fontSize: 11, marginTop: 4, color: "#44403c", lineHeight: 1.3 },
  h2: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 14, marginBottom: 6 },
  h3: { fontSize: 9.5, fontFamily: "Helvetica-Bold", marginTop: 8, marginBottom: 4 },
  p: { marginBottom: 5 },
  bullet: { flexDirection: "row", marginBottom: 3 },
  table: { borderWidth: 0.5, borderColor: line, marginBottom: 6 },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: line },
  th: { padding: 3, fontFamily: "Helvetica-Bold", backgroundColor: "#f5f5f4", fontSize: 7.5 },
  td: { padding: 3, fontSize: 7.5 },
  note: { fontSize: 7, color: mist, marginBottom: 6 },
  box: { borderWidth: 0.75, borderColor: "#b45309", backgroundColor: "#fffbeb", padding: 8, marginTop: 10 },
  mono: { fontFamily: "Courier", fontSize: 6.8 },
  kv: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: line, paddingVertical: 3 },
});

function Table({ t }: { t: CctsReportTable }) {
  const widths = t.widths ?? t.columns.map(() => 1);
  return (
    // A short table stays on one page so its header is never left at the foot of a page.
    <View wrap={t.rows.length > 12}>
      {t.title ? <Text style={s.h3}>{pdfSafe(t.title)}</Text> : null}
      <View style={s.table}>
        <View style={s.tr}>
          {t.columns.map((c, i) => (
            <Text key={i} style={[s.th, { flex: widths[i] ?? 1 }]}>
              {pdfSafe(c)}
            </Text>
          ))}
        </View>
        {t.rows.map((r, ri) => (
          <View key={ri} style={s.tr} wrap={false}>
            {r.cells.map((c, i) => (
              <Text key={i} style={[s.td, { flex: widths[i] ?? 1 }]}>
                {pdfSafe(c)}
              </Text>
            ))}
          </View>
        ))}
      </View>
      {t.note ? <Text style={s.note}>{pdfSafe(t.note)}</Text> : null}
    </View>
  );
}

const fmt = (n: number, dp = 1) => n.toLocaleString("en-IN", { minimumFractionDigits: dp, maximumFractionDigits: dp });

/** One run of pages with the banner on top and the page number below. */
function Frame({ m, children }: { m: CctsReportModel; children: ReactNode }) {
  return (
    <Page size="A4" style={s.page}>
      <Text style={s.header} fixed>
        {pdfSafe(m.banner)}
      </Text>
      <Text
        style={s.footer}
        fixed
        render={({ pageNumber, totalPages }) => pdfSafe(`${m.entity.name} · ${m.period} · Page ${pageNumber} of ${totalPages}`)}
      />
      {children}
    </Page>
  );
}

export function CctsVerificationReportPdf({ model }: { model: CctsReportModel }) {
  const m = model;
  return (
    <Document title={pdfSafe(m.title)} author={pdfSafe(m.verifier.name)} subject={pdfSafe(m.subtitle)}>
      <Frame m={m}>

        <Text style={s.kicker}>Carbon Credit Trading Scheme · Compliance mechanism · Verification report</Text>
        <Text style={s.title}>{pdfSafe(m.title)}</Text>
        <Text style={s.subtitle}>{pdfSafe(m.subtitle)}</Text>

        <View style={{ marginTop: 14 }}>
          {[
            ["Obligated entity", m.entity.name],
            ["Address", m.entity.address],
            ["Registration number", m.entity.registrationNo],
            ["Sector / sub-sector", `${m.entity.sector} / ${m.entity.subSector}`],
            ["Verifier", `${m.verifier.name} (${m.verifier.registration})`],
            ["Period of data", m.period],
            ["Prepared", m.preparedOn],
          ].map(([k, v]) => (
            <View key={k} style={s.kv}>
              <Text style={{ width: 130, color: mist }}>{pdfSafe(k!)}</Text>
              <Text style={{ flex: 1 }}>{pdfSafe(v!)}</Text>
            </View>
          ))}
        </View>

        <Text style={s.h2}>1. Summary</Text>
        <Table
          t={{
            columns: ["Figure", "Value", "Source"],
            widths: [3, 2, 5],
            rows: m.summary.map((r) => ({ cells: [r.label, r.value, r.source] })),
          }}
        />
        <View style={s.box} wrap={false}>
          <Text style={{ fontFamily: "Helvetica-Bold", marginBottom: 4 }}>{pdfSafe(m.opinion.heading)}</Text>
          <Text>{pdfSafe(m.opinion.text)}</Text>
        </View>

        {m.sections.map((sec, si) => {
          const paragraphs = sec.paragraphs ?? [];
          const tables = sec.tables ?? [];
          // The heading travels with its first block, so it is never left alone at the foot of a page.
          const leadTable = paragraphs.length === 0 && tables[0] && tables[0].rows.length <= 12 ? tables[0] : null;
          const restTables = leadTable ? tables.slice(1) : tables;
          return (
            <View key={si}>
              <View wrap={false}>
                <Text style={s.h2}>{pdfSafe(`${si + 2}. ${sec.heading}`)}</Text>
                {paragraphs[0] ? <Text style={s.p}>{pdfSafe(paragraphs[0])}</Text> : null}
                {leadTable ? <Table t={leadTable} /> : null}
              </View>
              {paragraphs.slice(1).map((p, pi) => (
                <Text key={pi} style={s.p}>
                  {pdfSafe(p)}
                </Text>
              ))}
              {(sec.bullets ?? []).map((b, bi) => (
                <View key={bi} style={s.bullet}>
                  <Text style={{ width: 10 }}>•</Text>
                  <Text style={{ flex: 1 }}>{pdfSafe(b)}</Text>
                </View>
              ))}
              {restTables.map((t, ti) => (
                <Table key={ti} t={t} />
              ))}
            </View>
          );
        })}

      </Frame>
      <Frame m={m}>
        <Text style={s.h2}>
          {pdfSafe(`${m.sections.length + 2}. Findings register (Detailed Procedure 6(13)-(16))`)}
        </Text>
        <Text style={s.p}>
          {pdfSafe(
            "Each finding is classed as a misstatement (a quantified error in reported emissions or output), a non-conformity (a breach of the procedure or the monitoring plan), a scope limitation (data or evidence not provided; the entity has 15 days under 6(16)(v)) or an observation. Magnitudes are computed in code from the calculation runs in Annex B."
          )}
        </Text>
        {m.findings.map((f) => (
          <View key={f.id} style={{ borderWidth: 0.5, borderColor: line, padding: 6, marginBottom: 6 }}>
            <Text style={{ fontFamily: "Helvetica-Bold" }}>
              {pdfSafe(`${f.id} · ${FINDING_KIND_LABEL[f.kind]} · ${f.title}`)}
            </Text>
            <Text style={[s.note, { marginTop: 2, marginBottom: 3 }]}>
              {pdfSafe(`Clause: ${f.clause} · Status: ${f.status.replace(/_/g, " ")}`)}
            </Text>
            <Text style={s.p}>{pdfSafe(f.detail)}</Text>
            {f.magnitudeT !== undefined ? (
              <Text style={s.p}>
                {pdfSafe(`Magnitude: ${fmt(f.magnitudeT)} tCO2e. ${f.magnitudeBasis ?? ""}`)}
              </Text>
            ) : null}
            <Text style={{ color: "#44403c" }}>{pdfSafe(`Required response: ${f.requiredResponse}`)}</Text>
          </View>
        ))}

        <Text style={s.h2}>
          {pdfSafe(`${m.sections.length + 3}. Materiality (Detailed Procedure 6(12))`)}
        </Text>
        <Table
          t={{
            columns: ["Item", "Value"],
            widths: [5, 3],
            rows: [
              { cells: ["Total emissions on which the threshold is set (tCO2e)", fmt(m.materiality.totalReportedT)] },
              { cells: [`Threshold (${m.materiality.thresholdPct}% of total)`, fmt(m.materiality.thresholdT)] },
              { cells: ["Quantified potential misstatements, absolute sum (tCO2e)", fmt(m.materiality.quantifiedT)] },
              { cells: ["Threshold exceeded", m.materiality.exceeded ? "Yes" : "No"] },
            ],
          }}
        />
        <Text style={s.note}>{pdfSafe(m.materiality.note)}</Text>

      </Frame>
      <Frame m={m}>
        <Text style={s.h2}>
          Annex A. Form B, certificate of verification (Annexure VII)
        </Text>
        <Text style={s.p}>
          {pdfSafe(
            `We, the accredited carbon verification agency, have undertaken an independent evaluation of the activities of ${m.entity.name} for compliance with the GHG emission intensity targets notified by MoEFCC, and the status of each certification item is:`
          )}
        </Text>
        <Table
          t={{
            columns: ["Item", "Form B wording (abridged)", "Status in this report"],
            widths: [0.6, 5, 3],
            rows: m.formB.items.map((i) => ({ cells: [i.letter, i.text, i.status] })),
          }}
        />
        <Text style={s.p}>{pdfSafe(m.formB.signatory)}</Text>

      </Frame>
      <Frame m={m}>
        <Text style={s.h2}>Annex B. Calculation runs</Text>
        {m.run.map((r, ri) => (
          <View key={ri}>
            <Text style={s.h3}>{pdfSafe(r.title)}</Text>
            <Text style={s.mono}>
              {pdfSafe(
                `engine ${r.engineVersion} · pack ${r.packId} v${r.packVersion} · factors ${r.factorSetVersion}\ninput hash ${r.inputHash}\nchain hash ${r.chainHash}`
              )}
            </Text>
            {r.blockers && r.blockers.length > 0 ? (
              <Text style={[s.p, { color: "#b91c1c", marginTop: 4 }]}>{pdfSafe(`Readiness blockers: ${r.blockers.join(" ")}`)}</Text>
            ) : null}
            <Table
              t={{
                columns: ["Stream", "Treatment", "tCO2e", "Derivation"],
                widths: [2.2, 1, 1.2, 6],
                rows: r.result.streams.map((st) => ({
                  cells: [
                    st.label,
                    st.deducted ? "Deducted" : st.scope === 1 ? "Direct" : "Indirect",
                    (st.deducted && st.emissions.value > 0 ? "-" : "") + fmt(st.emissions.value / 1000, 2),
                    st.derivation,
                  ],
                })),
              }}
            />
            <Text style={s.mono}>
              {pdfSafe(
                `direct ${fmt(r.result.scope1.value / 1000, 2)} t + indirect ${fmt(r.result.scope2.value / 1000, 2)} t - deductions ${fmt(
                  (r.result.deductions?.value ?? 0) / 1000,
                  2
                )} t = ${fmt(r.result.totalEmissions.value / 1000, 2)} tCO2e; output ${fmt(r.result.production.value, 0)} t; GEI ${r.result.gei.toFixed(4)} tCO2e/t`
              )}
            </Text>
            {r.result.warnings.length > 0 ? (
              <View style={{ marginTop: 4 }}>
                <Text style={s.h3}>Run warnings</Text>
                {[...new Set(r.result.warnings)].map((w, wi) => (
                  <Text key={wi} style={s.note}>
                    {pdfSafe(`- ${w}`)}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        ))}

      </Frame>
      <Frame m={m}>
        <Text style={s.h2}>Sources</Text>
        {m.sources.map((src, i) => (
          <Text key={i} style={s.note}>
            {pdfSafe(`[${i + 1}] ${src}`)}
          </Text>
        ))}
      </Frame>
    </Document>
  );
}
