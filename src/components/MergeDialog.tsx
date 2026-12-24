"use client";

import React, { useId, useState } from "react";
import { Button } from "./Button";
import { Dialog } from "./Dialog";

export interface MergeCandidate {
  id: string;
  displayName: string;
  total: number;
}

export interface MergeDialogProps {
  isOpen: boolean;
  onClose: () => void;
  primaryPayee: MergeCandidate;
  otherPayees: MergeCandidate[];
  onMerge: (mergedPayeeId: string) => Promise<void>;
}

const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});

/**
 * Confirmation dialog for merging another payee into this primary payee.
 * Shows both names and the combined total before confirming (DESIGN §9).
 */
export function MergeDialog({
  isOpen,
  onClose,
  primaryPayee,
  otherPayees,
  onMerge,
}: MergeDialogProps) {
  const selectId = useId();
  const candidates = otherPayees.filter((item) => item.id !== primaryPayee.id);
  const [selectedId, setSelectedId] = useState<string>(candidates[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeId =
    candidates.some((c) => c.id === selectedId)
      ? selectedId
      : (candidates[0]?.id ?? "");
  const selectedCandidate = candidates.find((c) => c.id === activeId) ?? null;

  async function handleConfirm() {
    if (!selectedCandidate || busy) return;
    if (selectedCandidate.id === primaryPayee.id) {
      setError("Cannot merge a payee into itself.");
      return;
    }

    setError(null);
    setBusy(true);
    try {
      await onMerge(selectedCandidate.id);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Merge failed. Please try again."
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
      title="Merge payees"
      description="Combine another payee into this one so their totals add together."
    >
      {candidates.length === 0 ? (
        <div className="flex flex-col gap-[var(--token-space-4)]">
          <p className="font-data text-[length:var(--token-text-sm)] text-muted">
            No other payees available to merge.
          </p>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-[var(--token-space-4)]">
          <div className="flex flex-col gap-[var(--token-space-1)]">
            <label
              htmlFor={selectId}
              className="font-data text-[length:var(--token-text-sm)] font-medium text-ink"
            >
              Payee to merge into {primaryPayee.displayName}
            </label>
            <select
              id={selectId}
              value={activeId}
              disabled={busy}
              onChange={(event) => {
                setSelectedId(event.target.value);
                setError(null);
              }}
              className="min-h-[var(--token-target-min)] w-full rounded-[var(--token-radius-control)] border border-control bg-surface px-[var(--token-space-3)] py-[var(--token-space-2)] font-data text-[length:var(--token-text-md)] text-ink hover:bg-subtle focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2"
            >
              {candidates.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.displayName} (
                  {INR_FORMATTER.format(candidate.total)})
                </option>
              ))}
            </select>
          </div>

          {selectedCandidate ? (
            <div className="border-l-[length:var(--token-seam-width)] border-l-gold bg-canvas px-[var(--token-space-4)] py-[var(--token-space-3)]">
              <p className="font-data text-[length:var(--token-text-sm)] text-ink">
                {primaryPayee.displayName} + {selectedCandidate.displayName}
              </p>
              <p className="mt-[var(--token-space-1)] font-data text-[length:var(--token-text-sm)] tabular-nums text-celadon">
                Combined total:{" "}
                {INR_FORMATTER.format(
                  primaryPayee.total + selectedCandidate.total
                )}
              </p>
            </div>
          ) : null}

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
              variant="primary"
              busy={busy}
              busyLabel="Merging…"
              disabled={!selectedCandidate}
              onClick={() => void handleConfirm()}
              className="w-full sm:w-auto"
            >
              Confirm merge
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
