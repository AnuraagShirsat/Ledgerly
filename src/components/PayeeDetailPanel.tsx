"use client";

import React, { useMemo, useState } from "react";
import type { Transaction } from "@/types";
import { AliasEditor } from "./AliasEditor";
import { Button } from "./Button";
import { MergeDialog, type MergeCandidate } from "./MergeDialog";
import { Skeleton } from "./Skeleton";

export interface PayeeDetailPanelProps {
  payeeId: string;
  rawName: string;
  alias: string | null;
  identifier?: string | null;
  transactions: Transaction[];
  isOwnAccount?: boolean;
  otherPayees: MergeCandidate[];
  onSaveAlias: (alias: string | null) => Promise<void>;
  onMerge: (mergedPayeeId: string) => Promise<void>;
  onToggleOwnAccount: (
    transactionId: string,
    isOwnAccount: boolean
  ) => Promise<void>;
  loading?: boolean;
}

const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});

/**
 * Payee detail view: always shows rawName, AliasEditor, MergeDialog trigger,
 * and per-transaction own-account toggle (DESIGN §0 #3 & §9).
 */
export function PayeeDetailPanel({
  payeeId,
  rawName,
  alias,
  identifier = null,
  transactions,
  otherPayees,
  onSaveAlias,
  onMerge,
  onToggleOwnAccount,
  loading = false,
}: PayeeDetailPanelProps) {
  const [mergeOpen, setMergeOpen] = useState(false);
  const [busyTxnId, setBusyTxnId] = useState<string | null>(null);
  const [txnError, setTxnError] = useState<string | null>(null);

  const displayName = alias ?? rawName;

  const countedDebitTotal = useMemo(
    () =>
      transactions
        .filter((t) => t.direction === "debit" && !t.is_own_account)
        .reduce((sum, t) => sum + Number(t.amount), 0),
    [transactions]
  );

  async function handleToggle(txn: Transaction) {
    if (busyTxnId) return;
    setTxnError(null);
    setBusyTxnId(txn.id);
    try {
      await onToggleOwnAccount(txn.id, !txn.is_own_account);
    } catch (err) {
      setTxnError(
        err instanceof Error
          ? err.message
          : "Could not update own-account status."
      );
    } finally {
      setBusyTxnId(null);
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-[var(--token-space-6)]">
      <header className="flex flex-col gap-[var(--token-space-2)] border-b border-hairline pb-[var(--token-space-4)]">
        <div className="flex flex-wrap items-baseline justify-between gap-[var(--token-space-3)]">
          <h1 className="break-words font-display text-[length:var(--token-text-xl)] font-semibold leading-[var(--token-leading-tight)] text-ink">
            {displayName}
          </h1>
          <span className="font-display text-[length:var(--token-text-lg)] font-semibold tabular-nums text-celadon">
            {INR_FORMATTER.format(countedDebitTotal)}
          </span>
        </div>

        <p className="font-data text-[length:var(--token-text-sm)] text-muted">
          Original name: <span className="text-ink">{rawName}</span>
          {identifier ? ` · ${identifier}` : ""}
        </p>
      </header>

      <AliasEditor
        currentAlias={alias}
        rawName={rawName}
        onSave={onSaveAlias}
      />

      <div className="flex flex-col gap-[var(--token-space-2)] sm:flex-row sm:items-center sm:justify-between">
        <p className="font-data text-[length:var(--token-text-xs)] text-muted">
          Merged payees combine into this total.
        </p>
        <Button
          variant="secondary"
          onClick={() => setMergeOpen(true)}
          className="w-full sm:w-auto"
        >
          Merge with another payee
        </Button>
      </div>

      <section aria-label="Transactions">
        <h2 className="mb-[var(--token-space-3)] font-display text-[length:var(--token-text-lg)] font-semibold text-ink">
          Transactions ({transactions.length})
        </h2>

        {txnError ? (
          <p
            role="alert"
            className="mb-[var(--token-space-3)] border-l-[length:var(--token-seam-width)] border-l-danger bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)] font-data text-[length:var(--token-text-sm)] text-danger"
          >
            {txnError}
          </p>
        ) : null}

        {loading ? (
          <Skeleton variant="rows" rows={4} label="Loading transactions…" />
        ) : (
          <ul className="flex flex-col border-t border-hairline">
            {transactions.map((txn) => {
              const isOwn = txn.is_own_account;
              const isBusy = busyTxnId === txn.id;
              return (
                <li
                  key={txn.id}
                  className={[
                    "flex flex-col gap-[var(--token-space-3)] border-b border-hairline bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)]",
                    "sm:flex-row sm:items-center sm:justify-between",
                    isOwn ? "text-muted" : "text-ink",
                  ].join(" ")}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-[var(--token-space-2)]">
                      <span className="font-data text-[length:var(--token-text-xs)] tabular-nums text-muted">
                        {txn.txn_date}
                      </span>
                      {isOwn ? (
                        <span className="font-data text-[length:var(--token-text-xs)] text-warn">
                          Not counted (own account)
                        </span>
                      ) : null}
                      {txn.direction === "credit" ? (
                        <span className="font-data text-[length:var(--token-text-xs)] text-muted">
                          Credit
                        </span>
                      ) : null}
                    </div>
                    <p
                      className={[
                        "mt-[var(--token-space-1)] break-all font-data text-[length:var(--token-text-sm)]",
                        isOwn ? "text-muted" : "text-ink",
                      ].join(" ")}
                    >
                      {txn.description_raw}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-[var(--token-space-3)] sm:justify-end">
                    <span
                      className={[
                        "font-data text-[length:var(--token-text-md)] font-medium tabular-nums",
                        isOwn ? "text-muted line-through" : "text-celadon",
                      ].join(" ")}
                    >
                      {INR_FORMATTER.format(Number(txn.amount))}
                    </span>

                    {txn.direction === "debit" ? (
                      <Button
                        variant="secondary"
                        busy={isBusy}
                        busyLabel="Saving…"
                        disabled={Boolean(busyTxnId) && !isBusy}
                        onClick={() => void handleToggle(txn)}
                        className="px-[var(--token-space-3)] text-[length:var(--token-text-sm)]"
                      >
                        {isOwn ? "Undo" : "Own account"}
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <MergeDialog
        isOpen={mergeOpen}
        onClose={() => setMergeOpen(false)}
        primaryPayee={{
          id: payeeId,
          displayName,
          total: countedDebitTotal,
        }}
        otherPayees={otherPayees}
        onMerge={onMerge}
      />
    </div>
  );
}
