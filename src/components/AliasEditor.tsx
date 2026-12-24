"use client";

import React, { useState } from "react";
import { Button } from "./Button";
import { Input } from "./Input";

export interface AliasEditorProps {
  currentAlias: string | null;
  rawName: string;
  onSave: (alias: string | null) => Promise<void>;
}

/**
 * Alias editor with raw_name placeholder, Save / Remove alias actions,
 * and a 180ms gold seam pulse triggered only after server confirmation.
 */
export function AliasEditor({
  currentAlias,
  rawName,
  onSave,
}: AliasEditorProps) {
  const [prevAlias, setPrevAlias] = useState(currentAlias);
  const [value, setValue] = useState(currentAlias ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pulsing, setPulsing] = useState(false);

  if (currentAlias !== prevAlias) {
    setPrevAlias(currentAlias);
    setValue(currentAlias ?? "");
  }

  function triggerConfirmPulse() {
    setPulsing(true);
    window.setTimeout(() => setPulsing(false), 180);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;

    const trimmed = value.trim();
    const nextAlias = trimmed.length > 0 ? trimmed : null;
    setError(null);
    setBusy(true);

    try {
      await onSave(nextAlias);
      triggerConfirmPulse();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save alias. Try again."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    if (busy || !currentAlias) return;
    setError(null);
    setBusy(true);

    try {
      await onSave(null);
      setValue("");
      triggerConfirmPulse();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not remove alias. Try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={[
        "flex flex-col gap-[var(--token-space-3)] rounded-[var(--token-radius-none)] border border-hairline bg-surface p-[var(--token-space-4)]",
        "border-l-[length:var(--token-seam-width)] transition-[border-color] duration-[var(--token-duration-confirm)] ease-[var(--token-ease-out)] motion-reduce:transition-none",
        pulsing ? "border-l-celadon" : "border-l-gold",
      ].join(" ")}
    >
      <Input
        label="Display name (alias)"
        placeholder={rawName}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        error={error}
        disabled={busy}
        hint="Leave blank to use the original statement name."
      />

      <div className="flex flex-col-reverse gap-[var(--token-space-2)] sm:flex-row sm:justify-end">
        {currentAlias ? (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void handleRemove()}
            className="w-full sm:w-auto"
          >
            Remove alias
          </Button>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          busy={busy}
          busyLabel="Saving…"
          className="w-full sm:w-auto"
        >
          Save alias
        </Button>
      </div>
    </form>
  );
}
