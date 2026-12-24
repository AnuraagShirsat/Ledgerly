"use client";

import React from "react";
import { Skeleton } from "./Skeleton";

export interface PieSlice {
  label: string;
  value: number;
}

export interface ExpensePieChartProps {
  slices: PieSlice[];
  loading?: boolean;
  error?: string | null;
}

const SLICE_COLORS = [
  "var(--token-chart-1)",
  "var(--token-chart-2)",
  "var(--token-chart-3)",
  "var(--token-chart-4)",
  "var(--token-chart-other)",
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildArcPath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
  return [
    `M ${cx} ${cy}`,
    `L ${start.x.toFixed(2)} ${start.y.toFixed(2)}`,
    `A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

/**
 * Inline SVG expense distribution pie chart: Top 4 payees + Other,
 * 2px gaps between slices, and text legend with names and percentages.
 */
export function ExpensePieChart({
  slices,
  loading = false,
  error = null,
}: ExpensePieChartProps) {
  if (loading) {
    return (
      <section
        aria-label="Expense distribution"
        className="rounded-[var(--token-radius-none)] border border-hairline bg-surface p-[var(--token-space-4)]"
      >
        <Skeleton variant="circle" label="Loading chart…" />
      </section>
    );
  }

  const positiveSlices = slices
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value);

  const total = positiveSlices.reduce((sum, s) => sum + s.value, 0);
  if (positiveSlices.length === 0 || total <= 0) {
    return null;
  }

  const topFour = positiveSlices.slice(0, 4);
  const restTotal = positiveSlices
    .slice(4)
    .reduce((sum, s) => sum + s.value, 0);

  const grouped: PieSlice[] =
    restTotal > 0 ? [...topFour, { label: "Other", value: restTotal }] : topFour;

  const computed = grouped.map((slice, index) => ({
    ...slice,
    percent: (slice.value / total) * 100,
    color:
      slice.label === "Other" && index === 4
        ? "var(--token-chart-other)"
        : (SLICE_COLORS[index] ?? "var(--token-chart-other)"),
  }));

  let currentAngle = 0;

  return (
    <section
      aria-label="Where it went"
      className="flex flex-col gap-[var(--token-space-4)] rounded-[var(--token-radius-none)] border border-hairline bg-surface p-[var(--token-space-4)]"
    >
      <h2 className="font-display text-[length:var(--token-text-lg)] font-semibold leading-[var(--token-leading-tight)] text-ink">
        Where it went
      </h2>

      {!error ? (
        <div className="flex justify-center">
          <svg
            viewBox="0 0 200 200"
            className="h-48 w-48"
            role="img"
            aria-label="Expense distribution pie chart"
          >
            {computed.length === 1 ? (
              <circle cx="100" cy="100" r="90" fill={computed[0].color} />
            ) : (
              computed.map((slice) => {
                const sweep = (slice.value / total) * 360;
                const startAngle = currentAngle;
                const endAngle = currentAngle + sweep;
                currentAngle = endAngle;
                return (
                  <path
                    key={slice.label}
                    d={buildArcPath(100, 100, 90, startAngle, endAngle)}
                    fill={slice.color}
                    stroke="var(--token-bg-surface)"
                    strokeWidth={2}
                  />
                );
              })
            )}
          </svg>
        </div>
      ) : (
        <p
          role="alert"
          className="font-data text-[length:var(--token-text-xs)] text-muted"
        >
          {error}
        </p>
      )}

      <ul className="flex flex-col gap-[var(--token-space-2)] border-t border-hairline pt-[var(--token-space-3)]">
        {computed.map((slice) => (
          <li
            key={slice.label}
            className="flex items-baseline justify-between gap-[var(--token-space-3)] font-data text-[length:var(--token-text-sm)]"
          >
            <span className="flex min-w-0 items-center gap-[var(--token-space-2)] text-ink">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 shrink-0 rounded-[var(--token-radius-none)]"
                style={{ backgroundColor: slice.color }}
              />
              <span className="break-words">{slice.label}</span>
            </span>
            <span className="shrink-0 tabular-nums text-muted">
              {slice.percent.toFixed(1)}%
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
