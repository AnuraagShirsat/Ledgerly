"use client";

import React from "react";

export type ButtonVariant = "primary" | "secondary" | "destructive";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual role: primary (gold fill), secondary (control border), destructive (danger border/text). */
  variant?: ButtonVariant;
  /** When true, disables repeat clicks and shows busyLabel (or children). */
  busy?: boolean;
  /** Label shown while busy, e.g. "Saving…". */
  busyLabel?: string;
  /** Stretch to full container width (useful on narrow viewports). */
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "border border-gold bg-gold text-[var(--token-text-on-accent)] hover:bg-subtle hover:text-ink hover:border-gold",
  secondary:
    "border border-control bg-transparent text-ink hover:bg-subtle",
  destructive:
    "border border-danger bg-transparent text-danger hover:bg-subtle",
};

/**
 * Shared action button implementing all Kintsugi Ledger control states:
 * default, hover (bg-subtle), focus-visible (2px gold outline, 2px offset),
 * active (translateY 1px), disabled (muted text, hairline border), and busy.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      variant = "secondary",
      busy = false,
      busyLabel,
      fullWidth = false,
      disabled = false,
      type = "button",
      className = "",
      children,
      onClick,
      ...props
    },
    ref
  ) {
    const isDisabled = disabled || busy;

    function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
      if (isDisabled) {
        event.preventDefault();
        return;
      }
      onClick?.(event);
    }

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={busy || undefined}
        onClick={handleClick}
        className={[
          "inline-flex min-h-[var(--token-target-min)] min-w-[var(--token-target-min)] items-center justify-center gap-[var(--token-space-2)]",
          "rounded-[var(--token-radius-control)] px-[var(--token-space-4)] py-[var(--token-space-2)]",
          "font-data text-[length:var(--token-text-md)] font-medium leading-[var(--token-leading-tight)]",
          "transition-[background-color,color,border-color,transform] duration-[var(--token-duration-fast)] ease-[var(--token-ease-out)] motion-reduce:transition-none",
          "focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2",
          "active:translate-y-px motion-reduce:active:translate-y-0",
          "disabled:cursor-not-allowed disabled:border-hairline disabled:bg-transparent disabled:text-muted disabled:hover:bg-transparent disabled:active:translate-y-0",
          VARIANT_CLASSES[variant],
          fullWidth ? "w-full" : "",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        {...props}
      >
        {busy ? (busyLabel ?? children) : children}
      </button>
    );
  }
);
