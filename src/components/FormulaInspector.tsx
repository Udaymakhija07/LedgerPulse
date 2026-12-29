"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Code2, ChevronDown, ChevronUp, PenLine } from "lucide-react";
import { formatMoney, getLiveSourceSnapshot } from "@/lib/calc-engine";
import { MONTHLY_BUDGET, TAX_RATE } from "@/lib/data";
import { BugFlags, CalculatedSummary } from "@/lib/types";
import Tilt3DCard from "./Tilt3DCard";

interface FormulaInspectorProps {
  summary: CalculatedSummary;
  bugFlags: BugFlags;
  onReportBug: () => void;
}

export default function FormulaInspector({
  summary,
  bugFlags,
  onReportBug,
}: FormulaInspectorProps) {
  const [showCode, setShowCode] = useState(false);

  const deltaSubtotal = summary.subtotal - summary.trueSubtotal;
  const expectedGrand = summary.subtotal + summary.taxAmount;
  const deltaTax = summary.grandTotal - expectedGrand;

  const rules = [
    {
      id: "doubleCountFood",
      symbol: "Σ",
      label: "Subtotal",
      formula: "Σ item.amount  (i = 1 … n)",
      liveExpr: bugFlags.doubleCountFood
        ? `${formatMoney(summary.trueSubtotal)} + ${formatMoney(deltaSubtotal)} (Food 2×) = ${formatMoney(summary.subtotal)}`
        : `Sum of ${summary.expenseCount} items = ${formatMoney(summary.subtotal)}`,
      deltaLabel: bugFlags.doubleCountFood
        ? `Δ +${formatMoney(deltaSubtotal)}`
        : "Δ ₹0",
      ok: !bugFlags.doubleCountFood,
      bugNote: "Food category items are added twice",
    },
    {
      id: "invertTaxSign",
      symbol: "+",
      label: "Grand Total",
      formula: `Subtotal + round(Subtotal × ${TAX_RATE * 100}%)`,
      liveExpr: bugFlags.invertTaxSign
        ? `${formatMoney(summary.subtotal)} − ${formatMoney(summary.taxAmount)} = ${formatMoney(summary.grandTotal)}`
        : `${formatMoney(summary.subtotal)} + ${formatMoney(summary.taxAmount)} = ${formatMoney(summary.grandTotal)}`,
      deltaLabel: bugFlags.invertTaxSign
        ? `Δ ${formatMoney(deltaTax)}`
        : "Sign OK",
      ok: !bugFlags.invertTaxSign,
      bugNote: "Tax operator is (−) instead of (+)",
    },
    {
      id: "wrongCurrencySymbol",
      symbol: "₹",
      label: "Remaining Balance",
      formula: "Budget − Grand Total  (unit: ₹)",
      liveExpr: `${formatMoney(MONTHLY_BUDGET)} − ${formatMoney(summary.grandTotal)} = ${formatMoney(summary.remaining, summary.currencySymbolForRemaining)}`,
      deltaLabel: bugFlags.wrongCurrencySymbol ? "Unit: $ ≠ ₹" : "Unit: ₹",
      ok: !bugFlags.wrongCurrencySymbol,
      bugNote: "Displaying USD ($) instead of INR (₹)",
    },
    {
      id: "flipBudgetPercent",
      symbol: "%",
      label: "Budget Used %",
      formula: "round((Grand Total ÷ Budget) × 100)",
      liveExpr: bugFlags.flipBudgetPercent
        ? `100% − ${summary.budgetUsedPct}% = ${summary.displayBudgetUsedPct}%`
        : `round(${formatMoney(summary.grandTotal)} ÷ ${formatMoney(MONTHLY_BUDGET)} × 100) = ${summary.displayBudgetUsedPct}%`,
      deltaLabel: bugFlags.flipBudgetPercent
        ? `Shows ${summary.displayBudgetUsedPct}% ≠ ${summary.budgetUsedPct}%`
        : `${summary.displayBudgetUsedPct}% OK`,
      ok: !bugFlags.flipBudgetPercent,
      bugNote: "Complement (100 − used%) rendered",
    },
  ];

  const passingCount = rules.filter((r) => r.ok).length;
  const liveCode = getLiveSourceSnapshot(bugFlags);

  return (
    <Tilt3DCard
      maxTilt={2.5}
      className="reveal-card sun-glass rounded-[32px] p-6 sm:p-9"
    >
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div
            className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em]"
            style={{ color: "var(--sun-accent)" }}
          >
            Live Math Engine · src/lib/calc-engine.ts
          </div>
          <h2
            className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl"
            style={{ color: "var(--sun-text)" }}
          >
            Calculation invariants
          </h2>
          <p
            className="mt-1.5 text-sm"
            style={{ color: "var(--sun-muted)" }}
          >
            Every equation below runs live on your ledger. Failing rules are what the AI agent verifies &amp; patches.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-xs font-semibold tabular-nums ${
              passingCount === 4
                ? "bg-[#2D7A5E]/15 text-[#2D7A5E]"
                : "bg-rose-500/15 text-rose-500"
            }`}
          >
            {passingCount === 4 ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {passingCount}/4 passing
          </span>

          <button
            type="button"
            onClick={() => setShowCode((v) => !v)}
            className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 font-mono text-xs font-semibold transition hover:opacity-85"
            style={{
              borderColor: "var(--sun-border)",
              color: "var(--sun-text)",
            }}
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            {showCode ? "Hide source" : "View live code"}
            {showCode ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* 4 Mathematical Formula Cards */}
      <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-2">
        {rules.map((r) => (
          <div
            key={r.id}
            className="flex flex-col justify-between rounded-3xl border p-5 transition-colors"
            style={{
              borderColor: r.ok ? "var(--sun-border)" : "rgba(210, 68, 56, 0.5)",
              backgroundColor: r.ok
                ? "rgba(255,255,255,0.06)"
                : "rgba(210, 68, 56, 0.08)",
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl font-display text-xl font-semibold"
                  style={{
                    backgroundColor: r.ok
                      ? "var(--sun-accent-soft)"
                      : "rgba(210, 68, 56, 0.16)",
                    color: r.ok ? "var(--sun-accent)" : "#C53A30",
                  }}
                >
                  {r.symbol}
                </span>
                <div>
                  <div
                    className="text-sm font-bold"
                    style={{ color: "var(--sun-text)" }}
                  >
                    {r.label}
                  </div>
                  <div
                    className="font-mono text-[11px]"
                    style={{ color: "var(--sun-muted)" }}
                  >
                    {r.formula}
                  </div>
                </div>
              </div>

              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                  r.ok
                    ? "bg-[#2D7A5E]/15 text-[#2D7A5E]"
                    : "bg-rose-500/18 text-rose-500"
                }`}
              >
                {r.ok ? "PASS" : "FAIL"}
              </span>
            </div>

            <div
              className="mt-4 rounded-2xl border px-3.5 py-2.5 font-mono text-xs tabular-nums"
              style={{
                borderColor: "var(--sun-divider)",
                backgroundColor: "rgba(0,0,0,0.06)",
                color: "var(--sun-text)",
              }}
            >
              {r.liveExpr}
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 text-xs">
              <span
                className="font-medium"
                style={{ color: r.ok ? "var(--sun-muted)" : "#C53A30" }}
              >
                {r.ok ? r.deltaLabel : r.bugNote}
              </span>
              {!r.ok && (
                <button
                  type="button"
                  onClick={onReportBug}
                  className="focus-ring inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition hover:opacity-85"
                  style={{
                    backgroundColor: "var(--sun-accent)",
                    color: "var(--sun-accent-text)",
                  }}
                >
                  <PenLine className="h-3 w-3" aria-hidden="true" />
                  Report this
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Collapsible Live calc-engine.ts Snapshot */}
      {showCode && (
        <div className="mt-6 overflow-hidden rounded-2xl border border-white/15 bg-[#12101B]">
          <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.05] px-4 py-2 font-mono text-[11px] text-[#E6D8D0]">
            <span>src/lib/calc-engine.ts (active runtime snapshot)</span>
            <span className="text-[#F4A270]">Read-only preview</span>
          </div>
          <pre className="overflow-x-auto p-4 font-mono text-[11px] leading-relaxed text-slate-200">
            {liveCode.split("\n").map((line, i) => {
              const isBugLine =
                (bugFlags.doubleCountFood && line.includes('category === "Food"')) ||
                (bugFlags.invertTaxSign && line.includes("subtotal - taxAmount")) ||
                (bugFlags.flipBudgetPercent && line.includes("100 - budgetUsedPct")) ||
                (bugFlags.wrongCurrencySymbol && line.includes('= "$"'));
              return (
                <div
                  key={i}
                  className={`-mx-4 px-4 ${
                    isBugLine ? "bg-rose-500/20 text-rose-200" : ""
                  }`}
                >
                  {line}
                </div>
              );
            })}
          </pre>
        </div>
      )}
    </Tilt3DCard>
  );
}
