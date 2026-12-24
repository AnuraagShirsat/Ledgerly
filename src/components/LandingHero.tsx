import Link from "next/link";
import React from "react";
import { SignInButton } from "./SignInButton";

export interface LandingHeroProps {
  /** Whether Supabase Google OAuth env vars are configured. */
  isOAuthConfigured: boolean;
  /** Optional auth error code from /auth/signin or /auth/callback. */
  authError?: string | null;
  /** Signed-in user email, if already authenticated. */
  userEmail?: string | null;
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_init_failed: "Could not start Google sign-in. Please try again.",
  callback_failed: "Google sign-in did not complete. Please try again.",
};

/**
 * Public Landing hero: one-sentence description, truthful privacy notice
 * (no outside AI), and Google sign-in (or workspace links when signed in).
 */
export function LandingHero({
  isOAuthConfigured,
  authError,
  userEmail,
}: LandingHeroProps) {
  const errorMessage = authError
    ? (AUTH_ERROR_MESSAGES[authError] ?? "Sign-in failed. Please try again.")
    : null;

  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-[var(--token-space-6)] py-[var(--token-space-8)]">
      <div className="flex flex-col gap-[var(--token-space-3)]">
        <h1 className="font-display text-[length:var(--token-text-xl)] font-semibold leading-[var(--token-leading-tight)] text-ink sm:text-[length:var(--token-text-2xl)]">
          See who your money actually went to.
        </h1>
        <p className="font-data text-[length:var(--token-text-md)] text-muted">
          Ledgerly reads your bank statement and ranks your payees from most
          spent to least, under names you recognise.
        </p>
      </div>

      <div className="border-l-[length:var(--token-seam-width)] border-l-gold bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)]">
        <p className="font-data text-[length:var(--token-text-sm)] text-ink">
          How your data is handled
        </p>
        <p className="mt-[var(--token-space-1)] font-data text-[length:var(--token-text-sm)] text-muted">
          Your statement is read on our server without sending files or
          contents to an outside AI service. We delete the uploaded file after
          processing. We keep your account, transactions, aliases, merges and
          corrections, and you can delete any statement or all your data at any
          time from Statements and Data.
        </p>
      </div>

      {userEmail ? (
        <div className="flex flex-col gap-[var(--token-space-3)] sm:flex-row">
          <Link
            href="/upload"
            className="inline-flex min-h-[var(--token-target-min)] items-center justify-center rounded-[var(--token-radius-control)] border border-gold bg-gold px-[var(--token-space-4)] font-data text-[length:var(--token-text-md)] font-medium text-[var(--token-text-on-accent)] hover:bg-subtle hover:text-ink focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2"
          >
            Upload statement
          </Link>
          <Link
            href="/payees"
            className="inline-flex min-h-[var(--token-target-min)] items-center justify-center rounded-[var(--token-radius-control)] border border-control bg-transparent px-[var(--token-space-4)] font-data text-[length:var(--token-text-md)] font-medium text-ink hover:bg-subtle focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2"
          >
            View ranked payees
          </Link>
        </div>
      ) : (
        <SignInButton
          isConfigured={isOAuthConfigured}
          errorMessage={errorMessage}
        />
      )}
    </section>
  );
}
