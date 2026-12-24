"use client";

import React, { useState } from "react";
import { Button } from "./Button";
import { Dialog } from "./Dialog";

export interface DeleteDataDialogProps {
  isOpen: boolean;
  onClose: () => void;
  mode: "statement" | "all";
  statementLabel?: string;
  onConfirm: () => Promise<void>;
}

/**
 * Confirmation dialog for deleting one statement or all user data (F22).
 * Data stays on screen until confirmed; no undo is offered (DESIGN §7 & §9).
 */
export function DeleteDataDialog({
  isOpen,
  onClose,
  mode,
  statementLabel,
  onConfirm,
}: DeleteDataDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAll = mode === "all";
  const title = isAll ? "Delete all data?" : "Delete statement?";
  const description = isAll
    ? "This removes all uploaded statements, transactions, payees, aliases and merges from your account. This cannot be undone."
    : `This removes the statement${statementLabel ? ` (${statementLabel})` : ""} and any transactions only it contains. Totals will update. This cannot be undone.`;

  async function handleConfirm() {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete. Try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      isOpen={isOpen}
      onClose={() => {
        if (!busy) {
          setError(null);
          onClose();
        }
      }}
      closeDisabled={busy}
      title={title}
      description={description}
    >
      <div className="flex flex-col gap-[var(--token-space-4)]">
        {error ? (
          <p
            role="alert"
            className="font-data text-[length:var(--token-text-sm)] text-danger"
          >
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-[var(--token-space-2)] sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={onClose}
            className="w-full sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            busy={busy}
            busyLabel="Deleting…"
            onClick={() => void handleConfirm()}
            className="w-full sm:w-auto"
          >
            {isAll ? "Delete all data" : "Delete statement"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
