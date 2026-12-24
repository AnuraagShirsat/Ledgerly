"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useState } from "react";
import type { StatementStatus, TotalsMatchStatus } from "@/types";
import { Button } from "./Button";
import { DeleteDataDialog } from "./DeleteDataDialog";
import { EmptyState } from "./EmptyState";
import { Skeleton } from "./Skeleton";
import { useToast } from "./Toast";

interface StatementRow {
  id: string;
  status: StatementStatus;
  uploaded_at: string;
  totals_match_status: TotalsMatchStatus;
}

const DATE_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
});

const STATUS_LABELS: Record<StatementStatus, string> = {
  uploading: "Uploading",
  processing: "Processing",
  needs_password: "Needs password",
  needs_review: "Needs review",
  ready: "Ready",
  failed: "Failed",
};

/**
 * Statements and Data screen workspace: lists uploaded statements with
 * date, status, review link, single-statement delete, and delete-all-data.
 */
export function StatementsWorkspace() {
  const { showToast } = useToast();
  const [statements, setStatements] = useState<StatementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    { mode: "statement"; id: string; label: string } | { mode: "all" } | null
  >(null);

  const loadStatements = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/statements", { cache: "no-store" });
      if (!response.ok) {
        setError("Couldn't load statements.");
        setLoading(false);
        return;
      }
      const body = (await response.json()) as { statements: StatementRow[] };
      setStatements(body.statements ?? []);
      setLoading(false);
    } catch {
      setError("Network error while loading statements.");
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadStatements();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadStatements]);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;

    if (deleteTarget.mode === "all") {
      const response = await fetch("/api/statements", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });

      if (!response.ok) {
        throw new Error("Could not delete all data. Please try again.");
      }

      setStatements([]);
      showToast({ message: "All data deleted." });
      return;
    }

    const response = await fetch(
      `/api/statements/${encodeURIComponent(deleteTarget.id)}`,
      { method: "DELETE" }
    );

    if (!response.ok) {
      throw new Error("Could not delete statement. Please try again.");
    }

    setStatements((prev) => prev.filter((s) => s.id !== deleteTarget.id));
    showToast({ message: "Statement deleted." });
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-[var(--token-space-6)]">
      <div className="flex flex-col gap-[var(--token-space-2)]">
        <h1 className="font-display text-[length:var(--token-text-xl)] font-semibold leading-[var(--token-leading-tight)] text-ink">
          Statements and data
        </h1>
        <p className="font-data text-[length:var(--token-text-sm)] text-muted">
          Review past uploads or remove a statement or all stored data.
        </p>
      </div>

      {loading && statements.length === 0 ? (
        <Skeleton variant="rows" rows={4} label="Loading statements…" />
      ) : error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-[var(--token-space-3)] border-l-[length:var(--token-seam-width)] border-l-danger bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)]"
        >
          <span className="font-data text-[length:var(--token-text-sm)] text-danger">
            {error}
          </span>
          <Button variant="secondary" onClick={() => void loadStatements()}>
            Retry
          </Button>
        </div>
      ) : statements.length === 0 ? (
        <EmptyState
          title="No statements uploaded yet"
          description="Upload a PDF, photo or screenshot to get started."
          action={{ label: "Upload statement", href: "/upload" }}
        />
      ) : (
        <>
          <ul className="flex flex-col border-t border-hairline">
            {statements.map((stmt) => {
              const label = DATE_FORMATTER.format(new Date(stmt.uploaded_at));
              return (
                <li
                  key={stmt.id}
                  className="flex flex-col gap-[var(--token-space-3)] border-b border-hairline bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-data text-[length:var(--token-text-md)] text-ink">
                      {label}
                    </p>
                    <p className="mt-[var(--token-space-1)] font-data text-[length:var(--token-text-xs)] text-muted">
                      Status: {STATUS_LABELS[stmt.status]}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-[var(--token-space-2)]">
                    <Link
                      href={`/review/${stmt.id}`}
                      className="inline-flex min-h-[var(--token-target-min)] items-center rounded-[var(--token-radius-control)] border border-control px-[var(--token-space-3)] font-data text-[length:var(--token-text-sm)] text-ink hover:bg-subtle focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2"
                    >
                      Open
                    </Link>
                    <Button
                      variant="destructive"
                      onClick={() =>
                        setDeleteTarget({
                          mode: "statement",
                          id: stmt.id,
                          label,
                        })
                      }
                      className="px-[var(--token-space-3)] text-[length:var(--token-text-sm)]"
                    >
                      Delete statement
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-col items-start gap-[var(--token-space-2)] border-t border-hairline pt-[var(--token-space-4)] sm:flex-row sm:items-center sm:justify-between">
            <p className="font-data text-[length:var(--token-text-xs)] text-muted">
              Remove all statements, transactions, aliases and merges.
            </p>
            <Button
              variant="destructive"
              onClick={() => setDeleteTarget({ mode: "all" })}
              className="w-full sm:w-auto"
            >
              Delete all data
            </Button>
          </div>
        </>
      )}

      <DeleteDataDialog
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        mode={deleteTarget?.mode ?? "statement"}
        statementLabel={
          deleteTarget?.mode === "statement" ? deleteTarget.label : undefined
        }
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
