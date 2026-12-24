"use client";

import React, { useState } from "react";
import { Button } from "./Button";

export interface SignInButtonProps {
  /** Whether Google OAuth is configured. When false, renders an inline alert and no button. */
  isConfigured?: boolean;
  /** Optional inline error message (e.g. OAuth misconfiguration or init failure). */
  errorMessage?: string | null;
  /** OAuth initiation endpoint. Defaults to /auth/signin. */
  href?: string;
  /** Stretch button to full container width. */
  fullWidth?: boolean;
  /** Custom button label. Defaults to "Sign in with Google". */
  label?: string;
}

/**
 * Public Google sign-in trigger for the Landing screen.
 * Shows "Opening Google…" while navigating, and hides the button with an
 * inline alert when OAuth is misconfigured (DESIGN §9).
 */
export function SignInButton({
  isConfigured = true,
  errorMessage = null,
  href = "/auth/signin",
  fullWidth = false,
  label = "Sign in with Google",
}: SignInButtonProps) {
  const [busy, setBusy] = useState(false);

  if (!isConfigured) {
    return (
      <p
        role="alert"
        className="border-l-[length:var(--token-seam-width)] border-l-danger bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)] font-data text-[length:var(--token-text-sm)] text-danger"
      >
        {errorMessage ??
          "Google sign-in is not configured. Check Supabase OAuth settings."}
      </p>
    );
  }

  function handleClick() {
    if (busy) {
      return;
    }
    setBusy(true);
    window.location.assign(href);
  }

  return (
    <div className="flex flex-col items-start gap-[var(--token-space-2)]">
      {errorMessage ? (
        <p
          role="alert"
          className="font-data text-[length:var(--token-text-sm)] text-danger"
        >
          {errorMessage}
        </p>
      ) : null}
      <Button
        variant="primary"
        busy={busy}
        busyLabel="Opening Google…"
        fullWidth={fullWidth}
        onClick={handleClick}
      >
        {label}
      </Button>
    </div>
  );
}
