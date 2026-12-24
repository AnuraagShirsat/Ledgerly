"use client";

import React, { useEffect, useId, useRef } from "react";
import { Button } from "./Button";

export interface DialogProps {
  /** Whether the modal dialog is visible. */
  isOpen: boolean;
  /** Called when the user presses Escape, clicks the scrim, or presses Close. */
  onClose: () => void;
  /** Accessible dialog heading. */
  title: string;
  /** Optional short description rendered below the title. */
  description?: string;
  /** Dialog body and action controls. */
  children: React.ReactNode;
  /** Prevent closing via Escape, scrim click, or close button (e.g. while submitting). */
  closeDisabled?: boolean;
}

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
  ).filter((el) => !el.hasAttribute("aria-hidden"));
}

/**
 * Accessible modal dialog with 0px radius, control-colour border, scrim backdrop,
 * Escape-to-close, focus trapping, and focus restoration on close.
 */
export function Dialog({
  isOpen,
  onClose,
  title,
  description,
  children,
  closeDisabled = false,
}: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const panel = panelRef.current;
    if (panel) {
      const focusables = getFocusableElements(panel);
      const target = focusables[0] ?? panel;
      target.focus();
    }

    return () => {
      document.body.style.overflow = previousOverflow;
      const previous = previousFocusRef.current;
      if (previous && document.contains(previous)) {
        previous.focus();
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (!closeDisabled) {
          event.preventDefault();
          onClose();
        }
        return;
      }

      if (event.key !== "Tab" || !panelRef.current) {
        return;
      }

      const focusables = getFocusableElements(panelRef.current);
      if (focusables.length === 0) {
        event.preventDefault();
        panelRef.current.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !panelRef.current.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !panelRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, closeDisabled]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--token-scrim)] p-[var(--token-space-4)]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !closeDisabled) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className="w-full max-w-md rounded-[var(--token-radius-none)] border border-control bg-surface p-[var(--token-space-6)] text-ink focus:outline-none"
      >
        <div className="flex items-start justify-between gap-[var(--token-space-4)]">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-display text-[length:var(--token-text-lg)] font-semibold leading-[var(--token-leading-tight)] text-ink"
            >
              {title}
            </h2>
            {description ? (
              <p
                id={descriptionId}
                className="mt-[var(--token-space-2)] font-data text-[length:var(--token-text-sm)] text-muted"
              >
                {description}
              </p>
            ) : null}
          </div>
          <Button
            variant="secondary"
            aria-label="Close dialog"
            disabled={closeDisabled}
            onClick={onClose}
            className="shrink-0 px-[var(--token-space-3)]"
          >
            ×
          </Button>
        </div>
        <div className="mt-[var(--token-space-4)]">{children}</div>
      </div>
    </div>
  );
}
