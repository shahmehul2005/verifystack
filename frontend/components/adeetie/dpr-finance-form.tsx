"use client";

import { useSoftReload } from "@/lib/soft-reload";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FieldHint, Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

/** The lender's sanction, from the loan sanction record (ADR 0028, ADR 0029). */
export interface SanctionedTermsView {
  amountInr: number;
  ratePct: number;
  occurredOn: string;
  referenceNo: string | null;
}

export function DprFinanceForm({
  engagementId,
  loanAmountInr,
  projectCostInr,
  sanctionedInterestRatePct,
  sanctioned,
  claimedSubventionPct = null,
  locked,
}: {
  engagementId: string;
  loanAmountInr: number | null;
  projectCostInr: number | null;
  /**
   * The interest rate the DPR assumes. The column and the API field keep the name
   * `sanctioned…` from when the engagement held a single loan (ADR 0029).
   */
  sanctionedInterestRatePct: number | null;
  /** The lender's sanction, when one is recorded. Read-only here. */
  sanctioned: SanctionedTermsView | null;
  /** The subvention the application claims (migration 0033), or null. */
  claimedSubventionPct?: number | null;
  locked: boolean;
}) {
  const { softReload, isRefreshing } = useSoftReload();
  const [pending, setPending] = useState(false);
  const [loan, setLoan] = useState(loanAmountInr == null ? "" : String(loanAmountInr));
  const [cost, setCost] = useState(projectCostInr == null ? "" : String(projectCostInr));
  const [rate, setRate] = useState(
    sanctionedInterestRatePct == null ? "" : String(sanctionedInterestRatePct)
  );
  const [claim, setClaim] = useState(claimedSubventionPct == null ? "" : String(claimedSubventionPct));

  async function save() {
    setPending(true);
    // The claim goes only when there is one now or was one before, so a database without
    // migration 0033 still saves the loan fields.
    const sendClaim = claim !== "" || claimedSubventionPct !== null;
    const res = await fetch(`/api/engagements/${engagementId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        loanAmountInr: loan === "" ? null : Number(loan),
        projectCostInr: cost === "" ? null : Number(cost),
        sanctionedInterestRatePct: rate === "" ? null : Number(rate),
        ...(sendClaim ? { claimedSubventionPct: claim === "" ? null : Number(claim) } : {}),
      }),
    });
    const json = await res.json();
    setPending(false);
    if (!res.ok || !json.ok) {
      toast.error(json.error ?? "Could not save the proposed loan");
      return;
    }
    toast.success("Proposed loan saved");
    softReload();
  }

  return (
    <Card className="mb-8">
      <CardHeader
        title="Proposed loan"
        description="The loan the DPR plans. Needed to close the DPR pass. The lender's sanction comes after the DPR is approved and is recorded under outcome records. Enter amounts in rupees, not lakh or crore."
        actions={locked ? <Badge>Locked</Badge> : undefined}
      />
      <CardBody>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <Label htmlFor="loan">Proposed loan amount (INR)</Label>
          <Input
            id="loan"
            type="number"
            min={0}
            disabled={locked}
            value={loan}
            onChange={(e) => setLoan(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="cost">Project cost (INR)</Label>
          <Input
            id="cost"
            type="number"
            min={0}
            disabled={locked}
            value={cost}
            onChange={(e) => setCost(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="rate">Interest rate assumed (%)</Label>
          <Input
            id="rate"
            type="number"
            min={0}
            step="0.01"
            disabled={locked}
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
        </div>
      </div>
      <div className="mt-4 sm:max-w-[calc(33%-0.5rem)]">
        <Label htmlFor="claim">Subvention claimed in the application (%)</Label>
        <Input
          id="claim"
          type="number"
          min={0}
          max={100}
          step="0.01"
          disabled={locked}
          value={claim}
          onChange={(e) => setClaim(e.target.value)}
        />
        <FieldHint>Optional. Rule AD-ELG005 checks it against the category&apos;s entitlement at the next calculation.</FieldHint>
      </div>
      {locked ? null : (
        <div className="mt-4">
          <Button disabled={pending || isRefreshing} onClick={() => void save()}>
            {pending ? "Saving…" : "Save proposed loan"}
          </Button>
        </div>
      )}

      <div className="mt-6 border-t border-mist-100 pt-4">
        <p className="text-sm font-medium text-mist-900">Sanctioned loan</p>
        {sanctioned ? (
          <>
            <p className="mt-1 text-sm text-mist-700">
              <span className="tabular font-medium">{rupees.format(sanctioned.amountInr)}</span> at{" "}
              <span className="tabular font-medium">{sanctioned.ratePct}%</span> a year, sanctioned on{" "}
              {sanctioned.occurredOn}
              {sanctioned.referenceNo ? <> · ref. {sanctioned.referenceNo}</> : null}.
            </p>
            <FieldHint>
              Eligibility rules AD-ELG003 to AD-ELG005 test this loan as well as the proposed one. They
              run with the next calculation. To change it, record a correction under outcome records.
            </FieldHint>
          </>
        ) : (
          <FieldHint>
            None recorded. Record the lender&apos;s sanction under outcome records once the loan is
            sanctioned. The DPR does not need it.
          </FieldHint>
        )}
      </div>
      </CardBody>
    </Card>
  );
}
