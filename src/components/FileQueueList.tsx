"use client";

import React, { useState } from "react";
import { Button } from "./Button";

export interface QueuedFileItem {
  id: string;
  name: string;
  pageOrder: number;
  status: "queued" | "uploading" | "done" | "error";
  errorMessage?: string;
}

export interface FileQueueListProps {
  files: QueuedFileItem[];
  onReorder: (ids: string[]) => void;
  onRemove?: (id: string) => void;
  disabled?: boolean;
}

const STATUS_LABELS: Record<QueuedFileItem["status"], string> = {
  queued: "Queued",
  uploading: "Uploading…",
  done: "Uploaded",
  error: "Cannot upload",
};

/**
 * Ordered list of statement pages. Supports drag-and-drop and keyboard
 * Move up / Move down controls, plus per-file error + Remove.
 * Hidden when empty (DESIGN §9).
 */
export function FileQueueList({
  files,
  onReorder,
  onRemove,
  disabled = false,
}: FileQueueListProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);

  if (files.length === 0) {
    return null;
  }

  function moveItem(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= files.length) {
      return;
    }
    const next = [...files];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onReorder(next.map((item) => item.id));
  }

  function handleDrop(targetId: string) {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }
    const fromIndex = files.findIndex((item) => item.id === draggedId);
    const toIndex = files.findIndex((item) => item.id === targetId);
    if (fromIndex === -1 || toIndex === -1) {
      setDraggedId(null);
      return;
    }
    const next = [...files];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    setDraggedId(null);
    onReorder(next.map((item) => item.id));
  }

  return (
    <section aria-label="Selected statement pages">
      <ol className="flex flex-col border-t border-hairline">
        {files.map((file, index) => {
          const isError = file.status === "error";
          return (
            <li
              key={file.id}
              draggable={!disabled}
              onDragStart={() => setDraggedId(file.id)}
              onDragOver={(event) => {
                if (!disabled) event.preventDefault();
              }}
              onDrop={() => handleDrop(file.id)}
              onDragEnd={() => setDraggedId(null)}
              className={[
                "flex flex-col gap-[var(--token-space-3)] border-b border-hairline bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)]",
                "sm:flex-row sm:items-center sm:justify-between",
                isError
                  ? "border-l-[length:var(--token-seam-width)] border-l-danger"
                  : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-[var(--token-space-2)]">
                  <span className="font-data text-[length:var(--token-text-xs)] text-muted">
                    Page {file.pageOrder}
                  </span>
                  <span className="break-all font-data text-[length:var(--token-text-md)] text-ink">
                    {file.name}
                  </span>
                </div>
                <p
                  role={isError ? "alert" : undefined}
                  className={[
                    "mt-[var(--token-space-1)] font-data text-[length:var(--token-text-sm)]",
                    isError ? "text-danger" : "text-muted",
                  ].join(" ")}
                >
                  {isError && file.errorMessage
                    ? file.errorMessage
                    : STATUS_LABELS[file.status]}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-[var(--token-space-2)]">
                <Button
                  variant="secondary"
                  disabled={disabled || index === 0}
                  aria-label={`Move ${file.name} up`}
                  onClick={() => moveItem(index, -1)}
                  className="px-[var(--token-space-3)] text-[length:var(--token-text-sm)]"
                >
                  Move up
                </Button>
                <Button
                  variant="secondary"
                  disabled={disabled || index === files.length - 1}
                  aria-label={`Move ${file.name} down`}
                  onClick={() => moveItem(index, 1)}
                  className="px-[var(--token-space-3)] text-[length:var(--token-text-sm)]"
                >
                  Move down
                </Button>
                {onRemove ? (
                  <Button
                    variant="destructive"
                    disabled={disabled && !isError}
                    aria-label={`Remove ${file.name}`}
                    onClick={() => onRemove(file.id)}
                    className="px-[var(--token-space-3)] text-[length:var(--token-text-sm)]"
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
