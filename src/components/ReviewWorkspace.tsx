"use client";

import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useState } from "react";
import type { Direction, Statement } from "@/types";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";
import type { FlaggedTransactionRow } from "./FlaggedRowEditor";
import { PasswordPromptModal } from "./PasswordPromptModal";
import { ProcessingProgress } from "./ProcessingProgress";
import { ReviewTable } from "./ReviewTable";
import { Skeleton } from "./Skeleton";
import { useToast } from "./Toast";

export interface ReviewWorkspaceProps {
  statementId: string;
}

interface StatementDetailResponse {
  statement: Statement;
  flagged_rows: FlaggedTransactionRow[];
}

const POLL_INTERVAL_MS = 2000;

/**
 * Polls GET /api/statements/:id every 2s while processing/needs_password,
 * handles PDF password submission, and reloads statement totals after any
 * row edit, add, or delete. Redirects to /payees when ready with no flags.
 */
export function ReviewWorkspace({ statementId }: ReviewWorkspaceProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [data, setData] = useState<StatementDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [passwordError, setPasswordError] = useState<string | undefined>(
    undefined
  );

  const fetchStatement = useCallback(async () => {
    try {
      const response = await fetch(`/api/statements/${statementId}`, {
        cache: "no-store",
      });

      if (response.status === 404) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      if (response.status === 401) {
        setLoadError("Your session expired. Please sign in again.");
        setLoading(false);
        return;
      }

      if (!response.ok) {
        setLoadError("Could not load statement status. Retrying…");
        setLoading(false);
        return;
      }

      const body = (await response.json()) as StatementDetailResponse;
      setData(body);
      setLoadError(null);
      setLoading(false);

      if (body.statement.status === "needs_password") {
        setPasswordModalOpen(true);
      }
    } catch {
      setLoadError("Network error while checking statement. Retrying…");
      setLoading(false);
    }
  }, [statementId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/statements/${statementId}`, { cache: "no-store" })
      .then(async (response) => {
        if (!active) return;
        if (response.status === 404) {
          setNotFound(true);
          setLoading(false);
          return;
        }
        if (response.status === 401) {
          setLoadError("Your session expired. Please sign in again.");
          setLoading(false);
          return;
        }
        if (!response.ok) {
          setLoadError("Could not load statement status. Retrying…");
          setLoading(false);
          return;
        }
        const body = (await response.json()) as StatementDetailResponse;
        if (!active) return;
        setData(body);
        setLoadError(null);
        setLoading(false);
        if (body.statement.status === "needs_password") {
          setPasswordModalOpen(true);
        }
      })
      .catch(() => {
        if (!active) return;
        setLoadError("Network error while checking statement. Retrying…");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [statementId]);

  const status = data?.statement.status;
  const shouldPoll =
    status === "uploading" ||
    status === "processing" ||
    status === "needs_password";

  useEffect(() => {
    if (!shouldPoll) {
      return;
    }

    const pollTimer = window.setInterval(() => {
      void fetchStatement();
    }, POLL_INTERVAL_MS);

    const elapsedTimer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => {
      window.clearInterval(pollTimer);
      window.clearInterval(elapsedTimer);
    };
  }, [shouldPoll, fetchStatement]);

  useEffect(() => {
    if (!data) return;
    if (
      data.statement.status === "ready" &&
      data.flagged_rows.length === 0
    ) {
      router.replace("/payees");
    }
  }, [data, router]);

  async function handlePasswordSubmit(password: string) {
    setPasswordError(undefined);
    const response = await fetch(`/api/statements/${statementId}/password`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });

    if (response.status === 422) {
      setPasswordError("Wrong password. Try again.");
      return;
    }

    if (!response.ok) {
      setPasswordError("Could not unlock PDF. Try again.");
      return;
    }

    setPasswordModalOpen(false);
    await fetchStatement();
  }

  async function handleCorrectRow(
    transactionId: string,
    patch: {
      txn_date?: string;
      payee_raw_name?: string;
      amount?: number;
      direction?: Direction;
    }
  ) {
    const response = await fetch(`/api/transactions/${transactionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });

    if (!response.ok) {
      throw new Error("Could not save correction. Please retry.");
    }

    showToast({ message: "Row saved." });
    await fetchStatement();
  }

  async function handleAddRow(payload: {
    statement_id: string;
    txn_date: string;
    payee_raw_name: string;
    amount: number;
    direction: Direction;
  }) {
    const response = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error("Could not add row. Please check the fields and retry.");
    }

    showToast({ message: "Row added." });
    await fetchStatement();
  }

  async function handleDeleteRow(transactionId: string) {
    const response = await fetch(`/api/transactions/${transactionId}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      throw new Error("Could not delete row. Please retry.");
    }

    showToast({ message: "Row deleted." });
    await fetchStatement();
  }

  if (loading && !data) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-[var(--token-space-4)]">
        <Skeleton rows={4} label="Loading statement…" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          title="Statement not found"
          description="This statement may have been deleted or belongs to another account."
          action={{ label: "Upload a statement", href: "/upload" }}
        />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-[var(--token-space-4)]">
        <p
          role="alert"
          className="border-l-[length:var(--token-seam-width)] border-l-danger bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)] font-data text-[length:var(--token-text-sm)] text-danger"
        >
          {loadError ?? "Could not load statement."}
        </p>
        <Button variant="secondary" onClick={() => void fetchStatement()}>
          Retry
        </Button>
      </div>
    );
  }

  const { statement, flagged_rows: flaggedRows } = data;
  const isInProgress =
    statement.status === "uploading" ||
    statement.status === "processing" ||
    statement.status === "needs_password" ||
    statement.status === "failed";

  return (
    <div className="flex flex-col gap-[var(--token-space-6)]">
      {loadError ? (
        <p
          role="alert"
          className="mx-auto w-full max-w-2xl border-l-[length:var(--token-seam-width)] border-l-warn bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)] font-data text-[length:var(--token-text-sm)] text-warn"
        >
          {loadError}
        </p>
      ) : null}

      {isInProgress ? (
        <div className="mx-auto w-full max-w-2xl">
          <ProcessingProgress
            statementId={statementId}
            status={statement.status}
            elapsedSeconds={elapsedSeconds}
            onOpenPassword={
              statement.status === "needs_password"
                ? () => setPasswordModalOpen(true)
                : undefined
            }
          />
        </div>
      ) : (
        <ReviewTable
          statementId={statementId}
          rows={flaggedRows}
          onCorrect={handleCorrectRow}
          onAddRow={handleAddRow}
          onDeleteRow={handleDeleteRow}
          totalsMatchStatus={statement.totals_match_status}
          extractedTotalDebit={statement.extracted_total_debit}
          declaredTotal={statement.statement_declared_total}
        />
      )}

      <PasswordPromptModal
        statementId={statementId}
        isOpen={passwordModalOpen}
        onSubmit={handlePasswordSubmit}
        onClose={() => setPasswordModalOpen(false)}
        errorMessage={passwordError}
      />
    </div>
  );
}
