import React from "react";

export interface SkeletonProps {
  /** Layout shape: list rows, pie-chart circle, or generic block. */
  variant?: "rows" | "circle" | "block";
  /** Number of placeholder rows when variant="rows". */
  rows?: number;
  /** Screen-reader status label. */
  label?: string;
  /** Optional extra classes for sizing. */
  className?: string;
}

/**
 * Token-styled loading placeholder. Animation is disabled automatically
 * when prefers-reduced-motion: reduce is active.
 */
export function Skeleton({
  variant = "rows",
  rows = 4,
  label = "Loading…",
  className = "",
}: SkeletonProps) {
  if (variant === "circle") {
    return (
      <div
        role="status"
        aria-busy="true"
        className={`flex items-center justify-center ${className}`.trim()}
      >
        <span className="sr-only">{label}</span>
        <div
          aria-hidden="true"
          className="ledgerly-skeleton h-48 w-48 rounded-full border border-hairline"
        />
      </div>
    );
  }

  if (variant === "block") {
    return (
      <div
        role="status"
        aria-busy="true"
        className={className}
      >
        <span className="sr-only">{label}</span>
        <div
          aria-hidden="true"
          className="ledgerly-skeleton h-24 w-full rounded-[var(--token-radius-none)] border border-hairline"
        />
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-busy="true"
      className={`flex flex-col border-t border-hairline ${className}`.trim()}
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="flex min-h-[var(--token-target-min)] items-center justify-between gap-[var(--token-space-4)] border-b border-hairline py-[var(--token-space-3)]"
        >
          <div className="ledgerly-skeleton h-4 w-2/5 rounded-[var(--token-radius-none)]" />
          <div className="ledgerly-skeleton h-4 w-1/5 rounded-[var(--token-radius-none)]" />
        </div>
      ))}
    </div>
  );
}
