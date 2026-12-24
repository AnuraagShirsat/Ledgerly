"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useState } from "react";
import type { Payee, Transaction } from "@/types";
import { Button } from "./Button";
import type { MergeCandidate } from "./MergeDialog";
import { PayeeDetailPanel } from "./PayeeDetailPanel";
import { Skeleton } from "./Skeleton";
import { useToast } from "./Toast";

export interface PayeeDetailWorkspaceProps {
  payeeId: string;
}

interface PayeeDetailResponse {
  payee: Payee;
  transactions: Transaction[];
}

interface RankedPayeesResponse {
  payees: {
    id: string;
    display_name: string;
    total: number;
    count: number;
  }[];
}

/**
 * Payee Detail screen workspace: loads payee + transactions, handles
 * alias updates (with 8s Undo toast), merging (with 8s Undo toast calling
 * unmerge), and per-transaction own-account toggles.
 */
export function PayeeDetailWorkspace({ payeeId }: PayeeDetailWorkspaceProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [detail, setDetail] = useState<PayeeDetailResponse | null>(null);
  const [otherPayees, setOtherPayees] = useState<MergeCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setError(null);
    try {
      const [detailRes, listRes] = await Promise.all([
        fetch(`/api/payees/${encodeURIComponent(payeeId)}`, {
          cache: "no-store",
        }),
        fetch("/api/payees", { cache: "no-store" }),
      ]);

      if (detailRes.status === 404) {
        showToast({ message: "Payee not found." });
        router.replace("/payees");
        return;
      }

      if (!detailRes.ok) {
        setError("Could not load payee details.");
        setLoading(false);
        return;
      }

      const detailBody = (await detailRes.json()) as PayeeDetailResponse;
      setDetail(detailBody);

      if (listRes.ok) {
        const listBody = (await listRes.json()) as RankedPayeesResponse;
        setOtherPayees(
          (listBody.payees ?? [])
            .filter((item) => item.id !== payeeId)
            .map((item) => ({
              id: item.id,
              displayName: item.display_name,
              total: item.total,
            }))
        );
      }

      setLoading(false);
    } catch {
      setError("Network error while loading payee details.");
      setLoading(false);
    }
  }, [payeeId, router, showToast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDetail();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDetail]);

  async function handleSaveAlias(nextAlias: string | null) {
    if (!detail) return;
    const previousAlias = detail.payee.alias;

    const response = await fetch(
      `/api/payees/${encodeURIComponent(payeeId)}/alias`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alias: nextAlias }),
      }
    );

    if (!response.ok) {
      throw new Error("Could not save alias. Please try again.");
    }

    const body = (await response.json()) as { payee: Payee };
    setDetail((prev) => (prev ? { ...prev, payee: body.payee } : prev));

    showToast({
      message: nextAlias ? `Renamed to "${nextAlias}".` : "Alias removed.",
      actionLabel: "Undo",
      onAction: async () => {
        const undoRes = await fetch(
          `/api/payees/${encodeURIComponent(payeeId)}/alias`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ alias: previousAlias }),
          }
        );
        if (undoRes.ok) {
          const undoBody = (await undoRes.json()) as { payee: Payee };
          setDetail((prev) =>
            prev ? { ...prev, payee: undoBody.payee } : prev
          );
        }
      },
    });
  }

  async function handleMerge(mergedPayeeId: string) {
    const mergedName =
      otherPayees.find((p) => p.id === mergedPayeeId)?.displayName ?? "payee";

    const response = await fetch("/api/payees/merge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        primary_payee_id: payeeId,
        merged_payee_id: mergedPayeeId,
      }),
    });

    if (!response.ok) {
      const errBody = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (errBody.error === "cannot_merge_self") {
        throw new Error("Cannot merge a payee into itself.");
      }
      throw new Error("Could not merge payees. Please try again.");
    }

    await loadDetail();

    showToast({
      message: `Merged "${mergedName}" into this payee.`,
      actionLabel: "Undo",
      onAction: async () => {
        const undoRes = await fetch(
          `/api/payees/${encodeURIComponent(mergedPayeeId)}/unmerge`,
          { method: "POST" }
        );
        if (undoRes.ok) {
          await loadDetail();
        }
      },
    });
  }

  async function handleToggleOwnAccount(
    transactionId: string,
    isOwnAccount: boolean
  ) {
    const response = await fetch(
      `/api/transactions/${encodeURIComponent(transactionId)}/own-account`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_own_account: isOwnAccount }),
      }
    );

    if (!response.ok) {
      throw new Error("Could not update transaction. Please try again.");
    }

    const body = (await response.json()) as { transaction: Transaction };
    setDetail((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        transactions: prev.transactions.map((t) =>
          t.id === transactionId ? body.transaction : t
        ),
      };
    });
  }

  if (loading && !detail) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-[var(--token-space-4)]">
        <Skeleton variant="rows" rows={5} label="Loading payee details…" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-[var(--token-space-4)]">
        <p
          role="alert"
          className="border-l-[length:var(--token-seam-width)] border-l-danger bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)] font-data text-[length:var(--token-text-sm)] text-danger"
        >
          {error ?? "Could not load payee details."}
        </p>
        <div className="flex gap-[var(--token-space-3)]">
          <Button variant="secondary" onClick={() => void loadDetail()}>
            Retry
          </Button>
          <Link
            href="/payees"
            className="inline-flex min-h-[var(--token-target-min)] items-center font-data text-[length:var(--token-text-sm)] text-muted underline hover:text-ink"
          >
            Back to ranked list
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[var(--token-space-4)]">
      <div className="mx-auto w-full max-w-2xl">
        <Link
          href="/payees"
          className="inline-flex min-h-[var(--token-target-min)] items-center font-data text-[length:var(--token-text-sm)] text-muted underline hover:text-ink focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2"
        >
          ← Ranked payees
        </Link>
      </div>

      <PayeeDetailPanel
        payeeId={detail.payee.id}
        rawName={detail.payee.raw_name}
        alias={detail.payee.alias}
        identifier={detail.payee.identifier}
        transactions={detail.transactions}
        otherPayees={otherPayees}
        onSaveAlias={handleSaveAlias}
        onMerge={handleMerge}
        onToggleOwnAccount={handleToggleOwnAccount}
      />
    </div>
  );
}
