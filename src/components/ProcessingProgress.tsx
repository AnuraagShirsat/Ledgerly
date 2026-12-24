"use client";

import Link from "next/link";
import React from "react";
import type { StatementStatus } from "@/types";
import { Button } from "./Button";

export interface ProcessingProgressProps {
  statementId: string;
  status: StatementStatus;
  elapsedSeconds: number;
  onOpenPassword?: () => void;
}

const STATUS_COPY: Record<StatementStatus, string> = {
  uploading: "Uploading statement pages…",
  processing: "Reading statement and checking totals…",
  needs_password: "Waiting for PDF password…",
  needs_review: "Statement ready for review",
  ready: "Statement ready",
  failed: "We couldn't read this statement",
};

/**
 * Displays live statement-reading status and elapsed seconds.
 * Notes >60s wait time and surfaces Upload again on failure (DESIGN §9).
 */
export function ProcessingProgress({
  statementId,
  status,
  elapsedSeconds,
  onOpenPassword,
}: ProcessingProgressProps) {
  const isFailed = status === "failed";
  const isNeedsPassword = status === "needs_password";
  const isSlow =
    (status === "processing" || status === "uploading") &&
    elapsedSeconds >= 60;

  return (
    <section
      aria-live="polite"
      data-statement-id={statementId}
      className={[
        "flex flex-col gap-[var(--token-space-4)] rounded-[var(--token-radius-none)] border border-hairline bg-surface p-[var(--token-space-6)]",
        isFailed
          ? "border-l-[length:var(--token-seam-width)] border-l-danger"
          : isNeedsPassword
            ? "border-l-[length:var(--token-seam-width)] border-dashed border-l-warn"
            : "border-l-[length:var(--token-seam-width)] border-l-gold",
      ].join(" ")}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-[var(--token-space-2)]">
        <h1 className="font-display text-[length:var(--token-text-xl)] font-semibold leading-[var(--token-leading-tight)] text-ink">
          {STATUS_COPY[status]}
        </h1>
        <span className="font-data text-[length:var(--token-text-sm)] tabular-nums text-muted">
          {elapsedSeconds}s
        </span>
      </div>

      {isSlow ? (
        <p className="font-data text-[length:var(--token-text-sm)] text-warn">
          This is taking longer than usual. Still reading your statement…
        </p>
      ) : null}

      {isNeedsPassword && onOpenPassword ? (
        <div className="flex flex-col items-start gap-[var(--token-space-2)]">
          <p className="font-data text-[length:var(--token-text-sm)] text-muted">
            One of the PDF files is password-protected.
          </p>
          <Button variant="primary" onClick={onOpenPassword}>
            Enter password
          </Button>
        </div>
      ) : null}

      {isFailed ? (
        <div className="flex flex-col items-start gap-[var(--token-space-3)]">
          <p
            role="alert"
            className="font-data text-[length:var(--token-text-sm)] text-danger"
          >
            The uploaded file could not be read cleanly. Try a clearer photo or
            PDF.
          </p>
          <Link
            href="/upload"
            className="inline-flex min-h-[var(--token-target-min)] items-center justify-center rounded-[var(--token-radius-control)] border border-gold bg-gold px-[var(--token-space-4)] font-data text-[length:var(--token-text-md)] font-medium text-[var(--token-text-on-accent)] hover:bg-subtle hover:text-ink focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2"
          >
            Upload again
          </Link>
        </div>
      ) : null}
    </section>
  );
}
