"use client";

import React, { useId } from "react";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Visible label rendered above the input. */
  label: string;
  /** Validation or server error shown below the input with role="alert". */
  error?: string | null;
  /** Optional helper text shown below the input when there is no error. */
  hint?: string;
}

/**
 * Shared text input with visible label, 2px control radius, ≥44px touch target,
 * token-only states, and accessible inline error messaging.
 */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  function Input(
    { label, error, hint, id, className = "", disabled = false, ...props },
    ref
  ) {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;
    const hintId = `${inputId}-hint`;

    const describedBy =
      [error ? errorId : null, hint ? hintId : null]
        .filter(Boolean)
        .join(" ") || undefined;

    return (
      <div className="flex flex-col gap-[var(--token-space-1)]">
        <label
          htmlFor={inputId}
          className="font-data text-[length:var(--token-text-sm)] font-medium text-ink"
        >
          {label}
        </label>
        <input
          ref={ref}
          id={inputId}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={[
            "min-h-[var(--token-target-min)] w-full rounded-[var(--token-radius-control)] border bg-surface",
            "px-[var(--token-space-3)] py-[var(--token-space-2)]",
            "font-data text-[length:var(--token-text-md)] text-ink placeholder:text-muted",
            "transition-[background-color,border-color] duration-[var(--token-duration-fast)] ease-[var(--token-ease-out)] motion-reduce:transition-none",
            "hover:bg-subtle",
            "focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2",
            "disabled:cursor-not-allowed disabled:border-hairline disabled:bg-canvas disabled:text-muted disabled:hover:bg-canvas",
            error ? "border-danger" : "border-control",
            className,
          ]
            .filter(Boolean)
            .join(" ")}
          {...props}
        />
        {hint ? (
          <p
            id={hintId}
            className="font-data text-[length:var(--token-text-sm)] text-muted"
          >
            {hint}
          </p>
        ) : null}
        {error ? (
          <p
            id={errorId}
            role="alert"
            className="font-data text-[length:var(--token-text-sm)] text-danger"
          >
            {error}
          </p>
        ) : null}
      </div>
    );
  }
);
