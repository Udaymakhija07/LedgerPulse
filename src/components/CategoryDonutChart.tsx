"use client";

import React, { useState } from "react";
import { CategorySummary, ExpenseCategory } from "@/lib/types";
import { formatMoney } from "@/lib/calc-engine";
import CategoryIcon, { CAT_ACCENTS } from "./CategoryIcon";

interface CategoryDonutChartProps {
  categories: CategorySummary[];
  trueSubtotal: number;
  isDark?: boolean;
}

export default function CategoryDonutChart({
  categories,
  trueSubtotal,
  isDark = false,
}: CategoryDonutChartProps) {
  const [hovered, setHovered] = useState<ExpenseCategory | null>(null);

  const active = categories.filter((c) => c.total > 0);
  const radius = 64;
  const strokeWidth = 16;
  const circumference = 2 * Math.PI * radius;
  const gap = active.length > 1 ? 5 : 0;

  let cumulativeOffset = 0;
  const segments = active.map((cat) => {
    const fraction = trueSubtotal > 0 ? cat.total / trueSubtotal : 0;
    const rawLen = fraction * circumference;
    const dashLen = Math.max(0, rawLen - gap);
    const offset = -cumulativeOffset;
    cumulativeOffset += rawLen;
    return { ...cat, dashLen, offset };
  });

  const activeRow = hovered
    ? categories.find((c) => c.category === hovered) ?? null
    : null;

  return (
    <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12">
      {/* Donut Ring */}
      <div className="flex justify-center md:col-span-5">
        <div className="relative h-48 w-48">
          <svg
            viewBox="0 0 168 168"
            className="h-full w-full -rotate-90"
            role="img"
            aria-label="Category spending distribution"
          >
            <circle
              cx="84"
              cy="84"
              r={radius}
              fill="none"
              stroke="var(--sun-track)"
              strokeWidth={strokeWidth}
            />
            {segments.map((seg) => {
              const color = CAT_ACCENTS[seg.category].hex;
              const isActive = hovered === seg.category;
              const isDimmed = hovered !== null && !isActive;
              return (
                <circle
                  key={seg.category}
                  cx="84"
                  cy="84"
                  r={radius}
                  fill="none"
                  stroke={color}
                  strokeWidth={isActive ? strokeWidth + 4 : strokeWidth}
                  strokeDasharray={`${seg.dashLen} ${circumference}`}
                  strokeDashoffset={seg.offset}
                  strokeLinecap="round"
                  className="transition-all duration-200"
                  style={{ opacity: isDimmed ? 0.28 : 1, cursor: "pointer" }}
                  onMouseEnter={() => setHovered(seg.category)}
                  onMouseLeave={() => setHovered(null)}
                />
              );
            })}
          </svg>

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span
              className="text-xs font-medium"
              style={{ color: "var(--sun-muted)" }}
            >
              {activeRow ? activeRow.category : "Line items"}
            </span>
            <span
              className="mt-0.5 font-display text-2xl font-semibold tracking-tight tabular-nums"
              style={{ color: "var(--sun-text)" }}
            >
              {activeRow
                ? formatMoney(activeRow.total)
                : formatMoney(trueSubtotal)}
            </span>
            <span
              className="mt-0.5 text-[11px] font-semibold tabular-nums"
              style={{ color: "var(--sun-accent)" }}
            >
              {activeRow ? `${activeRow.sharePct}% share` : `${active.length} active`}
            </span>
          </div>
        </div>
      </div>

      {/* Category Rows */}
      <div className="space-y-2 md:col-span-7">
        {categories.map((row) => {
          const accent = CAT_ACCENTS[row.category].hex;
          const isHovered = hovered === row.category;
          return (
            <button
              key={row.category}
              type="button"
              onMouseEnter={() => setHovered(row.category)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(row.category)}
              onBlur={() => setHovered(null)}
              className="focus-ring flex w-full items-center gap-3.5 rounded-2xl px-3 py-2.5 text-left transition-all"
              style={{
                backgroundColor: isHovered
                  ? "var(--sun-accent-soft)"
                  : "transparent",
              }}
            >
              <CategoryIcon category={row.category} size="sm" isDark={isDark} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span
                    className="font-semibold"
                    style={{ color: "var(--sun-text)" }}
                  >
                    {row.category}{" "}
                    <span
                      className="ml-1 text-xs font-normal"
                      style={{ color: "var(--sun-muted)" }}
                    >
                      ({row.count})
                    </span>
                  </span>
                  <span
                    className="font-bold tabular-nums"
                    style={{ color: "var(--sun-text)" }}
                  >
                    {formatMoney(row.total)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2.5">
                  <div
                    className="h-2 flex-1 overflow-hidden rounded-full"
                    style={{ backgroundColor: "var(--sun-track)" }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${row.sharePct}%`,
                        backgroundColor: accent,
                      }}
                    />
                  </div>
                  <span
                    className="w-9 text-right text-xs font-medium tabular-nums"
                    style={{ color: "var(--sun-muted)" }}
                  >
                    {row.sharePct}%
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
