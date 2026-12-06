import {
  STOCK_ADVISORY_PCT,
  STOCK_RECONCILED_PCT,
  type FuelStockBalance,
  type StockBalanceLine,
  type StockBalanceStatus,
} from "@verifystack/backend/domain/calendar/index";
import { AlertTriangle, CheckCircle2 } from "lucide-react";

const STATUS: Record<StockBalanceStatus, { text: string; className: string }> = {
  reconciled: { text: "Reconciled", className: "bg-emerald-100 text-emerald-800" },
  advisory: { text: "Advisory", className: "bg-amber-100 text-amber-800" },
  exceeds: { text: "Inquiry required", className: "bg-rose-100 text-rose-800" },
  incomplete: { text: "Incomplete", className: "bg-mist-100 text-mist-600" },
};

function fmt(n: number | null): string {
  return n === null ? "—" : n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function Line({ line, strong }: { line: StockBalanceLine; strong?: boolean }) {
  const s = STATUS[line.status];
  return (
    <tr className={strong ? "bg-mist-50 font-semibold" : "hover:bg-mist-50/50"}>
      <td className="p-2">{line.label}</td>
      <td className="p-2 text-right font-mono">{fmt(line.opening)}</td>
      <td className="p-2 text-right font-mono">{fmt(line.receipts)}</td>
      <td className="p-2 text-right font-mono">{line.transferOut === null ? "0 (none recorded)" : fmt(line.transferOut)}</td>
      <td className="p-2 text-right font-mono">{fmt(line.closing)}</td>
      <td className="p-2 text-right font-mono">{fmt(line.implied)}</td>
      <td className="p-2 text-right font-mono">{fmt(line.consumption)}</td>
      <td className="p-2 text-right font-mono">
        {line.residual === null ? "—" : `${fmt(line.residual)} (${Number.isFinite(line.residualPct) ? `${line.residualPct}%` : "n/a"})`}
      </td>
      <td className="p-2 text-center">
        <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${s.className}`}>
          {line.status === "reconciled" ? <CheckCircle2 className="h-3 w-3" /> : null}
          {line.status === "advisory" || line.status === "exceeds" ? <AlertTriangle className="h-3 w-3" /> : null}
          {s.text}
        </span>
        {line.missing.length > 0 ? (
          <div className="mt-0.5 text-[10px] text-mist-500">No {line.missing.join(", ")}</div>
        ) : null}
      </td>
    </tr>
  );
}

/** Fuel stock balance per fuel: opening + receipts - moved out - closing against recorded consumption. */
export function StockBalancePanel({ balances }: { balances: FuelStockBalance[] }) {
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-mist-200 bg-white p-3 shadow-sm">
        <h4 className="text-xs font-semibold text-mist-900">Fuel Stock Balance (mass balance)</h4>
        <p className="text-[11px] text-mist-500">
          Detailed Procedure 5(8)(ii): consumption = opening stock + receipts − moved out − closing stock. The
          implied figure is compared with the fuel&apos;s recorded consumption. Within {STOCK_RECONCILED_PCT}% reconciles,
          up to {STOCK_ADVISORY_PCT}% is advisory, above that needs inquiry. The same bands drive rule MB001 when the
          annual roll-ups are committed to the calculation.
        </p>
      </div>

      {balances.length === 0 ? (
        <div className="rounded-lg border border-dashed border-mist-300 bg-white p-6 text-center text-xs text-mist-500">
          No stock readings yet. Add opening stock, receipts, moved out and closing stock for coal, imported coal or
          petcoke on the calendar (Fuel Stock Movement) to run the balance.
        </div>
      ) : null}

      {balances.map((b) => (
        <div key={b.fuel} className="overflow-hidden rounded-lg border border-mist-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-mist-200 bg-mist-50 p-3">
            <h5 className="text-sm font-semibold text-mist-900">
              {b.label} <span className="text-xs font-normal text-mist-500">({b.unit})</span>
            </h5>
            <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${STATUS[b.annual.status].className}`}>
              Year: {STATUS[b.annual.status].text}
            </span>
          </div>

          {b.continuityBreaks.length > 0 ? (
            <div className="border-b border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
              Opening stock differs from the previous month&apos;s closing stock in:{" "}
              {b.continuityBreaks
                .map((c) => `${c.label} (opening ${fmt(c.opening)} vs closing ${fmt(c.previousClosing)})`)
                .join("; ")}
              . Ask for the stock verification or adjustment record.
            </div>
          ) : null}

          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-mist-200 bg-mist-100/60 font-medium text-mist-700">
                <th className="p-2">Period</th>
                <th className="p-2 text-right">Opening</th>
                <th className="p-2 text-right">Receipts</th>
                <th className="p-2 text-right">Moved out</th>
                <th className="p-2 text-right">Closing</th>
                <th className="p-2 text-right">Implied consumption</th>
                <th className="p-2 text-right">Recorded consumption</th>
                <th className="p-2 text-right">Residual</th>
                <th className="p-2 text-center">Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mist-100">
              {b.months.map((m) => (
                <Line key={m.periodKey} line={m} />
              ))}
              <Line line={b.annual} strong />
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
