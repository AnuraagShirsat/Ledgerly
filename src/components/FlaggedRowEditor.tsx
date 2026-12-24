"use client";

import React, { useId, useState } from "react";
import {
  PatchTransactionRequestSchema,
  type Direction,
  type Transaction,
} from "@/types";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { Input } from "./Input";

export interface FlaggedTransactionRow extends Transaction {
  payee_raw_name?: string;
}

export interface FlaggedRowEditorProps {
  row: FlaggedTransactionRow;
  onSave: (
    id: string,
    patch: {
      txn_date?: string;
      payee_raw_name?: string;
      amount?: number;
      direction?: Direction;
    }
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

interface FieldErrors {
  txn_date?: string;
  payee_raw_name?: string;
  amount?: string;
  form?: string;
}

/**
 * Inline editor for one flagged transaction row.
 * Carries a dashed warn seam when uncertain, solid gold seam + "Corrected"
 * after saving, Zod field validation, and confirm-first deletion.
 */
export function FlaggedRowEditor({
  row,
  onSave,
  onDelete,
}: FlaggedRowEditorProps) {
  const directionId = useId();
  const [txnDate, setTxnDate] = useState(row.txn_date);
  const [payeeName, setPayeeName] = useState(
    row.payee_raw_name ?? row.description_raw
  );
  const [amountText, setAmountText] = useState(String(row.amount));
  const [direction, setDirection] = useState<Direction>(row.direction);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    if (saving || deleting) return;

    const numericAmount = Number(amountText);
    const candidate = {
      txn_date: txnDate,
      payee_raw_name: payeeName.trim(),
      amount: Number.isFinite(numericAmount) ? numericAmount : -1,
      direction,
    };

    const parsed = PatchTransactionRequestSchema.safeParse(candidate);
    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "txn_date") {
          nextErrors.txn_date = "Enter a valid date (YYYY-MM-DD).";
        } else if (key === "payee_raw_name") {
          nextErrors.payee_raw_name = "Enter a payee name.";
        } else if (key === "amount") {
          nextErrors.amount = "Enter an amount greater than 0.";
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await onSave(row.id, parsed.data);
    } catch (error) {
      setErrors({
        form:
          error instanceof Error
            ? error.message
            : "Could not save this row. Try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (deleting) return;
    setDeleting(true);
    try {
      await onDelete(row.id);
      setConfirmDeleteOpen(false);
    } catch (error) {
      setConfirmDeleteOpen(false);
      setErrors({
        form:
          error instanceof Error
            ? error.message
            : "Could not delete this row. Try again.",
      });
    } finally {
      setDeleting(false);
    }
  }

  const isCorrected = row.is_corrected && !row.is_uncertain;

  return (
    <li
      className={[
        "rounded-[var(--token-radius-none)] border border-hairline bg-surface p-[var(--token-space-4)]",
        isCorrected
          ? "border-l-[length:var(--token-seam-width)] border-l-gold"
          : "border-l-[length:var(--token-seam-width)] border-dashed border-l-warn",
      ].join(" ")}
    >
      <div className="mb-[var(--token-space-3)] flex flex-wrap items-center justify-between gap-[var(--token-space-2)]">
        <span
          className={[
            "font-data text-[length:var(--token-text-xs)] font-medium",
            isCorrected ? "text-gold" : "text-warn",
          ].join(" ")}
        >
          {isCorrected ? "Corrected" : "Flagged for review"}
        </span>
        <span className="break-all font-data text-[length:var(--token-text-xs)] text-muted">
          {row.description_raw}
        </span>
      </div>

      {row.uncertain_reason && !isCorrected ? (
        <p className="mb-[var(--token-space-3)] font-data text-[length:var(--token-text-sm)] text-warn">
          {row.uncertain_reason}
        </p>
      ) : null}

      <form
        onSubmit={handleSave}
        className="grid grid-cols-1 gap-[var(--token-space-3)] sm:grid-cols-2"
      >
        <Input
          label="Payee name"
          value={payeeName}
          onChange={(event) => setPayeeName(event.target.value)}
          error={errors.payee_raw_name ?? null}
          disabled={saving || deleting}
        />
        <Input
          label="Amount (INR)"
          type="number"
          step="0.01"
          min="0.01"
          inputMode="decimal"
          value={amountText}
          onChange={(event) => setAmountText(event.target.value)}
          error={errors.amount ?? null}
          disabled={saving || deleting}
        />
        <Input
          label="Date"
          type="date"
          value={txnDate}
          onChange={(event) => setTxnDate(event.target.value)}
          error={errors.txn_date ?? null}
          disabled={saving || deleting}
        />

        <div className="flex flex-col gap-[var(--token-space-1)]">
          <label
            htmlFor={directionId}
            className="font-data text-[length:var(--token-text-sm)] font-medium text-ink"
          >
            Direction
          </label>
          <select
            id={directionId}
            value={direction}
            onChange={(event) => setDirection(event.target.value as Direction)}
            disabled={saving || deleting}
            className="min-h-[var(--token-target-min)] w-full rounded-[var(--token-radius-control)] border border-control bg-surface px-[var(--token-space-3)] py-[var(--token-space-2)] font-data text-[length:var(--token-text-md)] text-ink hover:bg-subtle focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2"
          >
            <option value="debit">Money out (debit)</option>
            <option value="credit">Money in (credit)</option>
          </select>
        </div>

        {errors.form ? (
          <p
            role="alert"
            className="font-data text-[length:var(--token-text-sm)] text-danger sm:col-span-2"
          >
            {errors.form}
          </p>
        ) : null}

        <div className="flex flex-col gap-[var(--token-space-2)] pt-[var(--token-space-1)] sm:col-span-2 sm:flex-row sm:justify-between">
          <Button
            variant="destructive"
            disabled={saving || deleting}
            onClick={() => setConfirmDeleteOpen(true)}
            className="w-full sm:w-auto"
          >
            Delete row
          </Button>
          <Button
            type="submit"
            variant="primary"
            busy={saving}
            busyLabel="Saving…"
            disabled={deleting}
            className="w-full sm:w-auto"
          >
            {errors.form ? "Retry" : "Save row"}
          </Button>
        </div>
      </form>

      <Dialog
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        closeDisabled={deleting}
        title="Delete this transaction?"
        description="This row will be removed from the statement and totals will update. This cannot be undone."
      >
        <div className="flex flex-col-reverse gap-[var(--token-space-2)] sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            disabled={deleting}
            onClick={() => setConfirmDeleteOpen(false)}
            className="w-full sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            busy={deleting}
            busyLabel="Deleting…"
            onClick={handleConfirmDelete}
            className="w-full sm:w-auto"
          >
            Delete row
          </Button>
        </div>
      </Dialog>
    </li>
  );
}
