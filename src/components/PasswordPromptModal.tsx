"use client";

import React, { useState } from "react";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { Input } from "./Input";

export interface PasswordPromptModalProps {
  statementId: string;
  isOpen: boolean;
  onSubmit: (password: string) => Promise<void>;
  onClose?: () => void;
  errorMessage?: string;
}

/**
 * Modal for password-protected PDFs (F4).
 * Traps focus, closes on Escape, disables submit when empty, and shows
 * "Your password is not stored".
 */
export function PasswordPromptModal({
  statementId,
  isOpen,
  onSubmit,
  onClose,
  errorMessage,
}: PasswordPromptModalProps) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!password.trim() || busy) {
      return;
    }
    setBusy(true);
    try {
      await onSubmit(password);
      setPassword("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      isOpen={isOpen}
      onClose={() => {
        if (!busy) {
          onClose?.();
        }
      }}
      closeDisabled={busy}
      title="Enter PDF password"
      description="This statement is password-protected. Your password is not stored."
    >
      <form
        onSubmit={handleSubmit}
        data-statement-id={statementId}
        className="flex flex-col gap-[var(--token-space-4)]"
      >
        <Input
          label="PDF password"
          type="password"
          autoComplete="off"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errorMessage ?? null}
          disabled={busy}
        />
        <div className="flex flex-col-reverse gap-[var(--token-space-2)] sm:flex-row sm:justify-end">
          {onClose ? (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={onClose}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
          ) : null}
          <Button
            type="submit"
            variant="primary"
            disabled={!password.trim()}
            busy={busy}
            busyLabel="Unlocking…"
            className="w-full sm:w-auto"
          >
            Unlock
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
