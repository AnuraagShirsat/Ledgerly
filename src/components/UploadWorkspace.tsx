"use client";

import { useRouter } from "next/navigation";
import React, { useMemo, useRef, useState } from "react";
import { Button } from "./Button";
import { FileQueueList, type QueuedFileItem } from "./FileQueueList";
import { UploadDropzone } from "./UploadDropzone";

const MAX_FILES = 10;
const MAX_TOTAL_BYTES = 4 * 1024 * 1024;
const ACCEPTED_TYPES = [
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  "application/pdf",
  "image/jpeg",
  "image/png",
];

interface PendingFile {
  id: string;
  file: File;
  status: QueuedFileItem["status"];
  errorMessage?: string;
}

function validateFileType(file: File): string | null {
  const mime = file.type.toLowerCase();
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const isPdf = mime === "application/pdf" || ext === "pdf";
  const isJpg =
    mime === "image/jpeg" ||
    mime === "image/jpg" ||
    ext === "jpg" ||
    ext === "jpeg";
  const isPng = mime === "image/png" || ext === "png";

  if (!isPdf && !isJpg && !isPng) {
    return "Unsupported file type. Add a PDF, JPG or PNG.";
  }
  if (file.size === 0) {
    return "This file is empty. Remove it and choose another.";
  }
  return null;
}

/**
 * Interactive Upload screen workspace: dropzone, camera, page ordering,
 * per-file validation, and POST /api/statements submission.
 */
export function UploadWorkspace() {
  const router = useRouter();
  const counterRef = useRef(0);
  const [items, setItems] = useState<PendingFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const totalBytes = useMemo(
    () => items.reduce((sum, item) => sum + item.file.size, 0),
    [items]
  );
  const isOverSize = totalBytes > MAX_TOTAL_BYTES;
  const hasFileErrors = items.some((item) => item.status === "error");

  function handleFilesSelected(files: File[]) {
    setSubmitError(null);
    setItems((prev) => {
      const available = Math.max(0, MAX_FILES - prev.length);
      const added: PendingFile[] = files.slice(0, available).map((file) => {
        counterRef.current += 1;
        const typeError = validateFileType(file);
        return {
          id: `file-${counterRef.current}`,
          file,
          status: typeError ? "error" : "queued",
          errorMessage: typeError ?? undefined,
        };
      });
      return [...prev, ...added];
    });
  }

  function handleReorder(orderedIds: string[]) {
    setItems((prev) => {
      const byId = new Map(prev.map((item) => [item.id, item]));
      return orderedIds
        .map((id) => byId.get(id))
        .filter((item): item is PendingFile => Boolean(item));
    });
  }

  function handleRemove(id: string) {
    setSubmitError(null);
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  async function handleSubmit() {
    if (uploading || items.length === 0 || hasFileErrors || isOverSize) {
      return;
    }

    setUploading(true);
    setSubmitError(null);
    setItems((prev) => prev.map((item) => ({ ...item, status: "uploading" })));

    try {
      const formData = new FormData();
      items.forEach((item, index) => {
        formData.append("files[]", item.file);
        formData.append("page_order", String(index + 1));
      });

      const response = await fetch("/api/statements", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        const message =
          response.status === 413 || body.error === "payload_too_large"
            ? "Total upload size exceeds 4 MB. Remove a page and try again."
            : body.error === "unsupported_file_type"
              ? "One of the files is not a supported PDF, JPG or PNG."
              : response.status === 401
                ? "Your session expired. Please sign in again."
                : "Could not upload this statement. Please try again.";

        setSubmitError(message);
        setItems((prev) =>
          prev.map((item) => ({
            ...item,
            status: "queued",
          }))
        );
        setUploading(false);
        return;
      }

      const data = (await response.json()) as { statement_id: string };
      setItems((prev) => prev.map((item) => ({ ...item, status: "done" })));
      router.push(`/review/${data.statement_id}`);
    } catch {
      setSubmitError("Network error while uploading. Please try again.");
      setItems((prev) =>
        prev.map((item) => ({
          ...item,
          status: "queued",
        }))
      );
      setUploading(false);
    }
  }

  const queueItems: QueuedFileItem[] = items.map((item, index) => ({
    id: item.id,
    name: item.file.name,
    pageOrder: index + 1,
    status: item.status,
    errorMessage: item.errorMessage,
  }));

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-[var(--token-space-6)]">
      <div className="flex flex-col gap-[var(--token-space-2)]">
        <h1 className="font-display text-[length:var(--token-text-xl)] font-semibold leading-[var(--token-leading-tight)] text-ink">
          Upload statement
        </h1>
        <p className="font-data text-[length:var(--token-text-sm)] text-muted">
          Add all pages of one statement in order. For photos, keep text sharp
          and well-lit so amounts read cleanly.
        </p>
      </div>

      <div className="border-l-[length:var(--token-seam-width)] border-l-gold bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)]">
        <p className="font-data text-[length:var(--token-text-sm)] text-muted">
          Your statement is read on our server without sending files or
          contents to an outside AI service. Uploaded files are deleted after
          processing. You can delete your statement or all data any time from
          Statements.
        </p>
      </div>

      <UploadDropzone
        onFilesSelected={handleFilesSelected}
        maxFiles={MAX_FILES}
        acceptedTypes={ACCEPTED_TYPES}
        disabled={uploading}
        currentCount={items.length}
      />

      {isOverSize ? (
        <p
          role="alert"
          className="border-l-[length:var(--token-seam-width)] border-l-danger bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)] font-data text-[length:var(--token-text-sm)] text-danger"
        >
          Selected files total {(totalBytes / (1024 * 1024)).toFixed(1)} MB,
          which exceeds the 4 MB limit. Remove a file to continue.
        </p>
      ) : null}

      <FileQueueList
        files={queueItems}
        onReorder={handleReorder}
        onRemove={handleRemove}
        disabled={uploading}
      />

      {submitError ? (
        <p
          role="alert"
          className="border-l-[length:var(--token-seam-width)] border-l-danger bg-surface px-[var(--token-space-4)] py-[var(--token-space-3)] font-data text-[length:var(--token-text-sm)] text-danger"
        >
          {submitError}
        </p>
      ) : null}

      {items.length > 0 ? (
        <div className="flex flex-col gap-[var(--token-space-3)] sm:flex-row sm:items-center sm:justify-between">
          <p className="font-data text-[length:var(--token-text-sm)] text-muted">
            {items.length} {items.length === 1 ? "page" : "pages"} selected (
            {(totalBytes / 1024).toFixed(0)} KB)
          </p>
          <Button
            variant="primary"
            busy={uploading}
            busyLabel="Uploading…"
            disabled={hasFileErrors || isOverSize}
            onClick={handleSubmit}
            className="w-full sm:w-auto"
          >
            Read statement
          </Button>
        </div>
      ) : null}
    </div>
  );
}
