import Link from "next/link";
import React from "react";
import { Button } from "./Button";

export interface AppShellNavLink {
  label: string;
  href: string;
  active?: boolean;
}

export interface AppShellProps {
  children: React.ReactNode;
  /** Signed-in user's email; when present, displays account & Sign out control. */
  userEmail?: string | null;
  /** Shows a session-expired alert banner asking the user to sign in again. */
  sessionExpired?: boolean;
  /** Optional primary header action (e.g. "Upload statement"). */
  headerAction?: React.ReactNode;
  /** Optional navigation links in the header. */
  navLinks?: AppShellNavLink[];
}

/**
 * Top-level page shell: immediate header, skip link, optional nav & sign-out,
 * session-expired alert state, and 72rem max-width main region.
 */
export function AppShell({
  children,
  userEmail,
  sessionExpired = false,
  headerAction,
  navLinks = [],
}: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-[var(--token-space-2)] focus:left-[var(--token-space-2)] focus:z-50 focus:inline-flex focus:min-h-[var(--token-target-min)] focus:items-center focus:rounded-[var(--token-radius-control)] focus:border focus:border-gold focus:bg-surface focus:px-[var(--token-space-4)] focus:font-data focus:text-[length:var(--token-text-sm)] focus:text-ink"
      >
        Skip to main content
      </a>

      <header className="border-b border-hairline bg-surface">
        <div className="mx-auto flex max-w-[var(--token-content-max)] flex-wrap items-center justify-between gap-[var(--token-space-3)] px-[var(--token-space-4)] py-[var(--token-space-2)]">
          <div className="flex items-center gap-[var(--token-space-4)]">
            <Link
              href="/"
              className="inline-flex min-h-[var(--token-target-min)] items-center font-display text-[length:var(--token-text-lg)] font-semibold leading-[var(--token-leading-tight)] text-ink focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2"
            >
              Ledgerly
            </Link>

            {navLinks.length > 0 ? (
              <nav aria-label="Primary" className="flex items-center gap-[var(--token-space-2)]">
                {navLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={item.active ? "page" : undefined}
                    className={[
                      "inline-flex min-h-[var(--token-target-min)] items-center rounded-[var(--token-radius-control)] px-[var(--token-space-3)]",
                      "font-data text-[length:var(--token-text-sm)] font-medium",
                      "transition-colors duration-[var(--token-duration-fast)] ease-[var(--token-ease-out)] motion-reduce:transition-none",
                      "hover:bg-subtle focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2",
                      item.active
                        ? "border-b-2 border-b-gold text-ink"
                        : "text-muted hover:text-ink",
                    ].join(" ")}
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-[var(--token-space-3)]">
            {headerAction}
            {userEmail ? (
              <div className="flex items-center gap-[var(--token-space-3)]">
                <span className="hidden font-data text-[length:var(--token-text-sm)] text-muted sm:inline">
                  {userEmail}
                </span>
                <form action="/auth/signout" method="post">
                  <Button type="submit" variant="secondary">
                    Sign out
                  </Button>
                </form>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {sessionExpired ? (
        <div
          role="alert"
          className="border-b border-hairline bg-surface"
        >
          <div className="mx-auto flex max-w-[var(--token-content-max)] flex-wrap items-center justify-between gap-[var(--token-space-3)] border-l-[length:var(--token-seam-width)] border-l-warn px-[var(--token-space-4)] py-[var(--token-space-3)]">
            <p className="font-data text-[length:var(--token-text-sm)] text-warn">
              Your session expired. Please sign in again to continue.
            </p>
            <Link
              href="/auth/signin"
              className="inline-flex min-h-[var(--token-target-min)] items-center rounded-[var(--token-radius-control)] border border-gold bg-gold px-[var(--token-space-4)] font-data text-[length:var(--token-text-sm)] font-medium text-[var(--token-text-on-accent)] hover:bg-subtle hover:text-ink focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2"
            >
              Sign in again
            </Link>
          </div>
        </div>
      ) : null}

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[var(--token-content-max)] flex-1 px-[var(--token-space-4)] py-[var(--token-space-6)] focus:outline-none"
      >
        {children}
      </main>
    </div>
  );
}
