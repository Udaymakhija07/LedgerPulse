"use client";

import React, { useState } from "react";
import { CategorySummary, ExpenseCategory } from "@/lib/types";
import { CATEGORY_META } from "@/lib/data";
import { formatMoney } from "@/lib/calc-engine";
import CategoryIcon from "./CategoryIcon";

interface CategoryBreakdownProps {
  categories: CategorySummary[];
  trueSubtotal: number;
}

export default function CategoryDonutChart({
  categories,
  trueSubtotal,
}: CategoryBreakdownProps) {
  const [hovered, setHovered] = useState<ExpenseCategory | null>(null);

  const active = categories.filter((c) => c.total > 0);
  const radius = 56;
  const strokeWidth = 15;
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
    <div className="space-y-5">
      {/* Crisp Pastel SVG Ring */}
      <div className="flex items-center justify-center">
        <div className="relative h-40 w-40">
          <svg
            viewBox="0 0 148 148"
            className="h-full w-full -rotate-90"
            role="img"
            aria-label="Category spend breakdown ring chart"
          >
            <circle
              cx="74"
              cy="74"
              r={radius}
              fill="none"
              stroke="#EEF1F6"
              strokeWidth={strokeWidth}
            />
            {segments.map((seg) => {
              const meta = CATEGORY_META[seg.category];
              const isActive = hovered === seg.category;
              const isDimmed = hovered !== null && !isActive;
              return (
                <circle
                  key={seg.category}
                  cx="74"
                  cy="74"
                  r={radius}
                  fill="none"
                  stroke={meta.stroke}
                  strokeWidth={isActive ? strokeWidth + 3 : strokeWidth}
                  strokeDasharray={`${seg.dashLen} ${circumference}`}
                  strokeDashoffset={seg.offset}
                  strokeLinecap="round"
                  className="transition-all duration-200"
                  style={{ opacity: isDimmed ? 0.25 : 1, cursor: "pointer" }}
                  onMouseEnter={() => setHovered(seg.category)}
                  onMouseLeave={() => setHovered(null)}
                />
              );
            })}
          </svg>

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[11px] font-medium text-slate-400">
              {activeRow ? activeRow.category : "Line items"}
            </span>
            <span className="mt-0.5 text-lg font-bold tracking-tight text-slate-900 tabular-nums">
              {activeRow
                ? formatMoney(activeRow.total)
                : formatMoney(trueSubtotal)}
            </span>
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              {activeRow ? `${activeRow.sharePct}%` : `${active.length} categories`}
            </span>
          </div>
        </div>
      </div>

      {/* Rounded Tactile Category Rows */}
      <div className="space-y-1.5">
        {categories.map((row) => {
          const meta = CATEGORY_META[row.category];
          const isHovered = hovered === row.category;
          return (
            <button
              key={row.category}
              type="button"
              onMouseEnter={() => setHovered(row.category)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(row.category)}
              onBlur={() => setHovered(null)}
              className={`focus-ring flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition-colors ${
                isHovered ? "bg-[#F4F6FA]" : "hover:bg-[#F8F9FC]"
              }`}
            >
              <CategoryIcon category={row.category} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="font-semibold text-slate-800">
                    {row.category}
                  </span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatMoney(row.total)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${meta.bar} transition-all duration-300`}
                      style={{ width: `${row.sharePct}%` }}
                    />
                  </div>
                  <span className="w-8 text-right text-[11px] font-medium text-slate-400 tabular-nums">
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
