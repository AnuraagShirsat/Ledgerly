"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Button } from "./Button";

export interface ToastOptions {
  /** Message announced in the status region. */
  message: string;
  /** Optional action button label (e.g. "Undo"). */
  actionLabel?: string;
  /** Callback invoked when the action button is pressed. */
  onAction?: () => void | Promise<void>;
  /** Auto-dismiss duration in ms. Defaults to 8000ms per DESIGN §7. */
  durationMs?: number;
}

interface ToastRecord extends ToastOptions {
  id: string;
  durationMs: number;
}

interface ToastContextValue {
  showToast: (options: ToastOptions) => string;
  dismissToast: (id: string) => void;
}

const DEFAULT_TOAST_DURATION_MS = 8000;

const ToastContext = createContext<ToastContextValue | null>(null);

/**
 * Hook to trigger and dismiss accessible status toasts.
 */
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastRecord;
  onDismiss: (id: string) => void;
}) {
  const [paused, setPaused] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const remainingRef = useRef(toast.durationMs);
  const startedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (paused || actionBusy) {
      if (startedAtRef.current !== null) {
        remainingRef.current = Math.max(
          0,
          remainingRef.current - (Date.now() - startedAtRef.current)
        );
        startedAtRef.current = null;
      }
      return;
    }

    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      onDismiss(toast.id);
    }, remainingRef.current);

    return () => {
      window.clearTimeout(timer);
      if (startedAtRef.current !== null) {
        remainingRef.current = Math.max(
          0,
          remainingRef.current - (Date.now() - startedAtRef.current)
        );
        startedAtRef.current = null;
      }
    };
  }, [paused, actionBusy, toast.id, onDismiss]);

  async function handleAction() {
    if (!toast.onAction || actionBusy) {
      return;
    }
    setActionBusy(true);
    try {
      await toast.onAction();
    } finally {
      onDismiss(toast.id);
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setPaused(false);
        }
      }}
      className={[
        "pointer-events-auto flex w-full max-w-md items-center justify-between gap-[var(--token-space-3)]",
        "rounded-[var(--token-radius-none)] border border-control bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)] text-ink",
        toast.actionLabel
          ? "border-l-[length:var(--token-seam-width)] border-l-gold"
          : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <p className="font-data text-[length:var(--token-text-sm)] text-ink">
        {toast.message}
      </p>
      <div className="flex shrink-0 items-center gap-[var(--token-space-2)]">
        {toast.actionLabel && toast.onAction ? (
          <Button
            variant="secondary"
            busy={actionBusy}
            busyLabel="Undoing…"
            onClick={handleAction}
            className="px-[var(--token-space-3)] text-[length:var(--token-text-sm)]"
          >
            {toast.actionLabel}
          </Button>
        ) : null}
        <Button
          variant="secondary"
          aria-label="Dismiss notification"
          onClick={() => onDismiss(toast.id)}
          className="px-[var(--token-space-3)] text-[length:var(--token-text-sm)]"
        >
          ×
        </Button>
      </div>
    </div>
  );
}

/**
 * Provides toast state and renders the accessible bottom-right toast stack.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const counterRef = useRef(0);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback((options: ToastOptions) => {
    counterRef.current += 1;
    const id = `toast-${counterRef.current}`;
    const durationMs = options.durationMs ?? DEFAULT_TOAST_DURATION_MS;
    setToasts((prev) => [...prev, { ...options, id, durationMs }]);
    return id;
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div
        aria-label="Notifications"
        className="pointer-events-none fixed right-[var(--token-space-4)] bottom-[var(--token-space-4)] left-[var(--token-space-4)] z-50 flex flex-col items-end gap-[var(--token-space-2)] sm:left-auto"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
