"use client";

import React from "react";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";
import { Skeleton } from "./Skeleton";

export interface RankedPayeeRow {
  id: string;
  displayName: string;
  total: number;
  count: number;
}

export interface RankedPayeeListProps {
  payees: RankedPayeeRow[];
  cashTotal: number;
  onSelectPayee: (id: string) => void;
  selectedPayeeId?: string | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});

type DisplayEntry =
  | { kind: "cash"; total: number }
  | { kind: "payee"; payee: RankedPayeeRow };

/**
 * Ranked list of payees (highest total first) as an ordered list of buttons.
 * Cash is shown in rank order with total only and is not tappable (DESIGN §0 #5).
 */
export function RankedPayeeList({
  payees,
  cashTotal,
  onSelectPayee,
  selectedPayeeId = null,
  loading = false,
  error = null,
  onRetry,
}: RankedPayeeListProps) {
  if (loading && payees.length === 0 && cashTotal === 0) {
    return <Skeleton variant="rows" rows={5} label="Loading payees…" />;
  }

  const entries: DisplayEntry[] = [
    ...(cashTotal > 0 ? [{ kind: "cash" as const, total: cashTotal }] : []),
    ...payees.map((payee) => ({ kind: "payee" as const, payee })),
  ].sort((a, b) => {
    const aTotal = a.kind === "cash" ? a.total : a.payee.total;
    const bTotal = b.kind === "cash" ? b.total : b.payee.total;
    return bTotal - aTotal;
  });

  if (entries.length === 0) {
    return (
      <div className="flex flex-col gap-[var(--token-space-4)]">
        {error ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-[var(--token-space-3)] border-l-[length:var(--token-seam-width)] border-l-danger bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)]"
          >
            <span className="font-data text-[length:var(--token-text-sm)] text-danger">
              {error}
            </span>
            {onRetry ? (
              <Button variant="secondary" onClick={onRetry}>
                Retry
              </Button>
            ) : null}
          </div>
        ) : null}
        <EmptyState
          title="No spending yet"
          description="Upload a bank statement to see who your money went to."
          action={{ label: "Upload statement", href: "/upload" }}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[var(--token-space-4)]">
      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-[var(--token-space-3)] border-l-[length:var(--token-seam-width)] border-l-danger bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)]"
        >
          <span className="font-data text-[length:var(--token-text-sm)] text-danger">
            {error}
          </span>
          {onRetry ? (
            <Button variant="secondary" onClick={onRetry}>
              Retry
            </Button>
          ) : null}
        </div>
      ) : null}

      <ol className="flex flex-col border-t border-hairline">
        {entries.map((entry, index) => {
          const rank = index + 1;

          if (entry.kind === "cash") {
            return (
              <li
                key="cash-withdrawals"
                className="flex min-h-[var(--token-target-min)] items-baseline justify-between gap-[var(--token-space-4)] border-b border-hairline bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)]"
              >
                <div className="flex min-w-0 items-baseline gap-[var(--token-space-3)]">
                  <span className="w-6 shrink-0 font-data text-[length:var(--token-text-sm)] tabular-nums text-muted">
                    {rank}
                  </span>
                  <div className="min-w-0">
                    <p className="font-data text-[length:var(--token-text-md)] text-ink">
                      Cash
                    </p>
                    <p className="font-data text-[length:var(--token-text-xs)] text-muted">
                      ATM &amp; cash withdrawals
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-data text-[length:var(--token-text-md)] font-medium tabular-nums text-celadon">
                  {INR_FORMATTER.format(entry.total)}
                </span>
              </li>
            );
          }

          const { payee } = entry;
          const isSelected = selectedPayeeId === payee.id;

          return (
            <li key={payee.id} className="border-b border-hairline">
              <button
                type="button"
                onClick={() => onSelectPayee(payee.id)}
                className={[
                  "flex min-h-[var(--token-target-min)] w-full items-baseline justify-between gap-[var(--token-space-4)] px-[var(--token-space-4)] py-[var(--token-space-3)] text-left",
                  "transition-colors duration-[var(--token-duration-fast)] ease-[var(--token-ease-out)] motion-reduce:transition-none",
                  "hover:bg-subtle focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-[-2px]",
                  isSelected
                    ? "border-l-[length:var(--token-seam-width)] border-l-gold bg-subtle"
                    : "bg-surface",
                ].join(" ")}
              >
                <div className="flex min-w-0 items-baseline gap-[var(--token-space-3)]">
                  <span className="w-6 shrink-0 font-data text-[length:var(--token-text-sm)] tabular-nums text-muted">
                    {rank}
                  </span>
                  <div className="min-w-0">
                    <p className="break-words font-data text-[length:var(--token-text-md)] text-ink">
                      {payee.displayName}
                    </p>
                    <p className="font-data text-[length:var(--token-text-xs)] text-muted">
                      {payee.count}{" "}
                      {payee.count === 1 ? "payment" : "payments"}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-data text-[length:var(--token-text-md)] font-medium tabular-nums text-celadon">
                  {INR_FORMATTER.format(payee.total)}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
