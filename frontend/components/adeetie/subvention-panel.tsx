import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { OUTCOME_LABEL } from "@verifystack/backend/domain/adeetie/outcomeTypes";
import {
  MAX_SUBVENTION_PERIODS,
  type SubventionSummary,
} from "@verifystack/backend/domain/adeetie/subvention";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

function tone(status: string): BadgeTone {
  if (status === "released" || status === "claim_approved") return "ok";
  if (status === "claim_rejected") return "block";
  return "ink";
}

/**
 * Read-only tracking of the interest subvention, from the outcome records (ADR 0035). It
 * computes no subvention and checks no amount. Record a step in the outcome records panel.
 */
export function SubventionPanel({ summary }: { summary: SubventionSummary }) {
  const nothing = !summary.commencement && summary.periods.length === 0;
  return (
    <Card className="mb-6">
      <CardHeader
        title="Interest subvention"
        description={`What is recorded about the subvention, from the outcome records. Nothing here is computed: amounts are as recorded from the letters. The guidelines allow at most three years, reimbursed quarterly (OG Benefits (a); IG 5; IG 8.4), so at most ${MAX_SUBVENTION_PERIODS} periods.`}
      />
      <CardBody className="space-y-3 text-[13px] text-mist-700">
        <p>
          <span className="font-medium text-mist-900">M&amp;V report: </span>
          {summary.mvDecision
            ? `${(OUTCOME_LABEL[summary.mvDecision.outcome] ?? summary.mvDecision.outcome).toLowerCase()} on ${summary.mvDecision.occurredOn}`
            : "no decision recorded"}
          . The subvention depends on the saving being achieved and sustained (OG Eligibility (v)).
        </p>
        <p>
          <span className="font-medium text-mist-900">Direction to begin: </span>
          {summary.commencement
            ? `${summary.commencement.occurredOn}${summary.commencement.referenceNo ? ` · ref. ${summary.commencement.referenceNo}` : ""}`
            : "not recorded"}
        </p>

        {nothing ? (
          <p className="text-mist-500">No subvention step is recorded yet.</p>
        ) : null}

        {summary.periods.length > 0 ? (
          <>
            <ul className="divide-y divide-mist-100 rounded-md border border-mist-200">
              {summary.periods.map((p) => (
                <li key={p.recordId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                  <span className="font-medium text-mist-900">{p.label}</span>
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge tone={tone(p.status)}>{OUTCOME_LABEL[p.status] ?? p.status}</Badge>
                    <span className="text-xs text-mist-500">
                      {p.occurredOn}
                      {p.amountInr !== null ? ` · ${rupees.format(p.amountInr)}` : ""}
                      {p.referenceNo ? ` · ref. ${p.referenceNo}` : ""}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <p>
              Periods recorded: <span className="tabular font-medium">{summary.periods.length}</span> of at most{" "}
              {MAX_SUBVENTION_PERIODS}. Released, as recorded:{" "}
              <span className="tabular font-medium">{rupees.format(summary.releasedRecordedInr)}</span>
              {summary.releasedWithoutAmount > 0
                ? ` (${summary.releasedWithoutAmount} released period(s) carry no amount)`
                : ""}
              .
            </p>
          </>
        ) : null}

        {summary.overPeriodLimit ? (
          <Alert tone="warn" title="More periods than the scheme allows">
            {summary.periods.length} periods are recorded. Three years of quarterly reimbursement is {MAX_SUBVENTION_PERIODS}.
            Check for a period recorded under two labels, or a claim outside the scheme period.
          </Alert>
        ) : null}
      </CardBody>
    </Card>
  );
}
