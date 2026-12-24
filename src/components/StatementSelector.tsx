"use client";

import React, { useId } from "react";
import { Button } from "./Button";

export interface StatementOption {
  id: string;
  label: string;
}

export interface StatementSelectorProps {
  statements: StatementOption[];
  selected: string | "all";
  onChange: (id: string | "all") => void;
  disabled?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

/**
 * Statement filter dropdown: "All statements" or individual statements
 * labelled by upload date and time.
 */
export function StatementSelector({
  statements,
  selected,
  onChange,
  disabled = false,
  error = null,
  onRetry,
}: StatementSelectorProps) {
  const selectId = useId();

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-[var(--token-space-2)]"
      >
        <span className="font-data text-[length:var(--token-text-sm)] text-danger">
          Couldn&apos;t load statements
        </span>
        {onRetry ? (
          <Button
            variant="secondary"
            onClick={onRetry}
            className="px-[var(--token-space-3)] text-[length:var(--token-text-sm)]"
          >
            Retry
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-[var(--token-space-2)]">
      <label htmlFor={selectId} className="sr-only">
        Filter by statement
      </label>
      <select
        id={selectId}
        value={selected}
        disabled={disabled}
        onChange={(event) =>
          onChange(event.target.value === "all" ? "all" : event.target.value)
        }
        className="min-h-[var(--token-target-min)] rounded-[var(--token-radius-control)] border border-control bg-surface px-[var(--token-space-3)] py-[var(--token-space-2)] font-data text-[length:var(--token-text-sm)] text-ink hover:bg-subtle focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:border-hairline disabled:text-muted"
      >
        <option value="all">All statements</option>
        {statements.map((stmt) => (
          <option key={stmt.id} value={stmt.id}>
            {stmt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
