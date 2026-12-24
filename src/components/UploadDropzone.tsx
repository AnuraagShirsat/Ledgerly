"use client";

import React, { useId, useRef, useState } from "react";
import { Button } from "./Button";

export interface UploadDropzoneProps {
  onFilesSelected: (files: File[]) => void;
  maxFiles: number;
  acceptedTypes: string[];
  disabled?: boolean;
  currentCount?: number;
}

/**
 * Statement upload drop area with file picker and phone camera capture.
 * Shows gold dashed border on drag-over and disables while uploading.
 */
export function UploadDropzone({
  onFilesSelected,
  maxFiles,
  acceptedTypes,
  disabled = false,
  currentCount = 0,
}: UploadDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const remaining = Math.max(0, maxFiles - currentCount);
  const isFull = remaining === 0;
  const isDisabled = disabled || isFull;

  function emitFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0 || isDisabled) {
      return;
    }
    const next = Array.from(fileList).slice(0, remaining);
    if (next.length > 0) {
      onFilesSelected(next);
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      onDragOver={(event) => {
        if (isDisabled) return;
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        if (!isDisabled) {
          emitFiles(event.dataTransfer.files);
        }
      }}
      className={[
        "flex flex-col items-start gap-[var(--token-space-4)] rounded-[var(--token-radius-none)] border p-[var(--token-space-6)]",
        "transition-colors duration-[var(--token-duration-fast)] ease-[var(--token-ease-out)] motion-reduce:transition-none",
        isDisabled
          ? "border-hairline bg-canvas text-muted"
          : isDragging
            ? "border-dashed border-gold bg-subtle"
            : "border-control bg-surface",
      ].join(" ")}
    >
      <div className="flex flex-col gap-[var(--token-space-1)]">
        <h2
          id={headingId}
          className="font-display text-[length:var(--token-text-lg)] font-semibold leading-[var(--token-leading-tight)] text-ink"
        >
          Add a PDF, JPG or PNG
        </h2>
        <p className="font-data text-[length:var(--token-text-sm)] text-muted">
          {isFull
            ? `Maximum of ${maxFiles} pages reached. Remove one to add another.`
            : `Drop statement pages here, choose files, or take a photo. Up to ${maxFiles} pages, 4 MB total.`}
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={acceptedTypes.join(",")}
        disabled={isDisabled}
        aria-label="Choose PDF, JPG or PNG files"
        className="sr-only"
        onChange={(event) => {
          emitFiles(event.target.files);
          event.target.value = "";
        }}
      />

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        disabled={isDisabled}
        aria-label="Take a photo of a statement page"
        className="sr-only"
        onChange={(event) => {
          emitFiles(event.target.files);
          event.target.value = "";
        }}
      />

      <div className="flex w-full flex-col gap-[var(--token-space-3)] sm:flex-row">
        <Button
          variant="primary"
          disabled={isDisabled}
          onClick={() => fileInputRef.current?.click()}
          className="w-full sm:w-auto"
        >
          Choose files
        </Button>
        <Button
          variant="secondary"
          disabled={isDisabled}
          onClick={() => cameraInputRef.current?.click()}
          className="w-full sm:hidden"
        >
          Take photo
        </Button>
      </div>
    </section>
  );
}
