"use client";

import Link from "next/link";
import React from "react";
import { Button, type ButtonVariant } from "./Button";

export interface EmptyStateAction {
  label: string;
  href?: string;
  onClick?: () => void;
  variant?: ButtonVariant;
}

export interface EmptyStateProps {
  /** Primary empty-state message. */
  title: string;
  /** Optional supporting explanation. */
  description?: string;
  /** Optional primary or secondary CTA. */
  action?: EmptyStateAction;
  /** Optional container classes. */
  className?: string;
}

/**
 * Empty state block with 0px radius, 1px hairline border, and ≥44px CTA target.
 */
export function EmptyState({
  title,
  description,
  action,
  className = "",
}: EmptyStateProps) {
  const variant = action?.variant ?? "primary";
  const linkVariantClasses =
    variant === "primary"
      ? "border border-gold bg-gold text-[var(--token-text-on-accent)] hover:bg-subtle hover:text-ink"
      : "border border-control bg-transparent text-ink hover:bg-subtle";

  return (
    <section
      className={[
        "flex flex-col items-start gap-[var(--token-space-3)]",
        "rounded-[var(--token-radius-none)] border border-hairline bg-surface p-[var(--token-space-6)]",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <h2 className="font-display text-[length:var(--token-text-lg)] font-semibold leading-[var(--token-leading-tight)] text-ink">
        {title}
      </h2>
      {description ? (
        <p className="max-w-prose font-data text-[length:var(--token-text-sm)] text-muted">
          {description}
        </p>
      ) : null}
      {action ? (
        <div className="pt-[var(--token-space-1)]">
          {action.href ? (
            <Link
              href={action.href}
              className={[
                "inline-flex min-h-[var(--token-target-min)] min-w-[var(--token-target-min)] items-center justify-center",
                "rounded-[var(--token-radius-control)] px-[var(--token-space-4)] py-[var(--token-space-2)]",
                "font-data text-[length:var(--token-text-md)] font-medium leading-[var(--token-leading-tight)]",
                "transition-[background-color,color,border-color,transform] duration-[var(--token-duration-fast)] ease-[var(--token-ease-out)] motion-reduce:transition-none",
                "focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2",
                "active:translate-y-px motion-reduce:active:translate-y-0",
                linkVariantClasses,
              ].join(" ")}
            >
              {action.label}
            </Link>
          ) : (
            <Button variant={variant} onClick={action.onClick}>
              {action.label}
            </Button>
          )}
        </div>
      ) : null}
    </section>
  );
}
