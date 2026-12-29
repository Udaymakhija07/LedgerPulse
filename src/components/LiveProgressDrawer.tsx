"use client";

import React, { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FileCode2,
  Loader2,
  RotateCw,
  X,
  XCircle,
} from "lucide-react";
import { JobStatus } from "@/lib/types";

interface LiveProgressDrawerProps {
  jobId: string;
  status: JobStatus;
  agentMode: "gemini-vision" | "deterministic-agent";
  stageLog: string[];
  explanation: string | null;
  diff: string | null;
  targetFile: string | null;
  reloadCountdown: number | null;
  onReloadNow: () => void;
  onDismiss: () => void;
}

const STEPS: { key: "waiting" | "working" | "done"; label: string }[] = [
  { key: "waiting", label: "Waiting" },
  { key: "working", label: "Working" },
  { key: "done", label: "Result" },
];

export default function LiveProgressDrawer({
  jobId,
  status,
  agentMode,
  stageLog,
  explanation,
  diff,
  targetFile,
  reloadCountdown,
  onReloadNow,
  onDismiss,
}: LiveProgressDrawerProps) {
  const [showDiff, setShowDiff] = useState(true);

  const stepIndex = status === "waiting" ? 0 : status === "working" ? 1 : 2;

  const badgeStyle =
    status === "waiting"
      ? "bg-[#FFF4E8] text-[#9A5410] border-[#FADBB8]"
      : status === "working"
        ? "bg-[#ECF5FF] text-[#1B578F] border-[#CBE1FC]"
        : status === "fixed"
          ? "bg-[#E9F7F2] text-[#0F6954] border-[#C2EADA]"
          : "bg-[#FFF0F3] text-[#9E2A44] border-[#F9CDD7]";

  const statusLabel =
    status === "waiting"
      ? "Waiting"
      : status === "working"
        ? "Working"
        : status === "fixed"
          ? "Fixed"
          : "Not fixed";

  const countdownPct =
    reloadCountdown !== null ? Math.max(0, Math.min(100, (reloadCountdown / 4) * 100)) : 0;

  return (
    <aside
      aria-live="polite"
      aria-label="Agent progress"
      className="fixed bottom-5 right-5 z-50 w-[calc(100vw-2.5rem)] max-w-md overflow-hidden rounded-[24px] border border-slate-200/80 bg-white shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)] animate-pop-in"
    >
      {/* Header */}
      <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-2xl border ${
              status === "fixed"
                ? "border-[#C2EADA] bg-[#E9F7F2] text-[#0F6954]"
                : status === "not_fixed"
                  ? "border-[#F9CDD7] bg-[#FFF0F3] text-[#9E2A44]"
                  : status === "waiting"
                    ? "border-[#FADBB8] bg-[#FFF4E8] text-[#9A5410]"
                    : "border-[#CBE1FC] bg-[#ECF5FF] text-[#1B578F]"
            }`}
          >
            {status === "waiting" && <Clock className="h-4 w-4" aria-hidden="true" />}
            {status === "working" && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            {status === "fixed" && <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />}
            {status === "not_fixed" && <XCircle className="h-4 w-4" aria-hidden="true" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900">
                Bug Agent
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeStyle}`}
              >
                {statusLabel}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
              <span className="font-mono">#{jobId}</span>
              <span aria-hidden="true">·</span>
              <span>
                {agentMode === "gemini-vision"
                  ? "Gemini Vision"
                  : "Local Diagnostics"}
              </span>
            </div>
          </div>
        </div>
        {(status === "fixed" || status === "not_fixed") && (
          <button
            type="button"
            onClick={onDismiss}
            className="focus-ring flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 hover:text-slate-900"
            aria-label="Close progress panel"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-3 gap-2.5 border-b border-slate-100 px-5 py-3.5">
        {STEPS.map((step, idx) => {
          const isComplete =
            idx < stepIndex || status === "fixed" || status === "not_fixed";
          const isActive =
            idx === stepIndex && (status === "waiting" || status === "working");
          const isFailed = idx === 2 && status === "not_fixed";

          return (
            <div key={step.key} className="flex flex-col gap-1.5">
              <div
                className={`h-1.5 w-full rounded-full transition-all duration-300 ${
                  isFailed
                    ? "bg-[#EE728E]"
                    : isComplete
                      ? "bg-[#38B897]"
                      : isActive
                        ? "bg-[#5B9FEF] animate-pulse"
                        : "bg-slate-100"
                }`}
              />
              <span
                className={`text-[11px] font-semibold ${
                  isFailed
                    ? "text-[#9E2A44]"
                    : isComplete
                      ? "text-[#0F6954]"
                      : isActive
                        ? "text-[#1B578F]"
                        : "text-slate-400"
                }`}
              >
                {idx === 2 && status === "fixed"
                  ? "Fixed"
                  : idx === 2 && status === "not_fixed"
                    ? "Not fixed"
                    : step.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Body */}
      <div className="max-h-72 space-y-3 overflow-y-auto px-5 py-4">
        <div className="space-y-2 rounded-2xl bg-[#F6F8FB] p-3.5">
          {stageLog.map((line, i) => (
            <div key={i} className="flex items-start gap-2.5 text-xs text-slate-600">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" aria-hidden="true" />
              <span className="leading-relaxed">{line}</span>
            </div>
          ))}
        </div>

        {explanation && (
          <div
            className={`rounded-2xl border p-3.5 text-xs leading-relaxed ${
              status === "fixed"
                ? "border-[#C2EADA] bg-[#E9F7F2] text-[#0D4A3B]"
                : "border-[#F9CDD7] bg-[#FFF0F3] text-[#7A1D33]"
            }`}
          >
            <div className="mb-1 text-[11px] font-bold opacity-80">
              Explanation
            </div>
            <p>{explanation}</p>
          </div>
        )}

        {diff && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[#141820]">
            <button
              type="button"
              onClick={() => setShowDiff((v) => !v)}
              className="focus-ring flex w-full items-center justify-between bg-[#1B212D] px-3.5 py-2 text-[11px] font-medium text-slate-300 transition hover:bg-[#222A38]"
            >
              <span className="inline-flex items-center gap-1.5 font-mono">
                <FileCode2 className="h-3.5 w-3.5 text-[#38B897]" aria-hidden="true" />
                {targetFile ?? "src/lib/calc-engine.ts"}
              </span>
              {showDiff ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
            {showDiff && (
              <pre className="overflow-x-auto p-3.5 font-mono text-[11px] leading-relaxed">
                {diff.split("\n").map((line, i) => {
                  let cls = "text-slate-400";
                  if (
                    line.startsWith("+ ") ||
                    (line.startsWith("+") && !line.startsWith("+++"))
                  ) {
                    cls = "bg-emerald-500/15 text-emerald-300";
                  } else if (
                    line.startsWith("- ") ||
                    (line.startsWith("-") && !line.startsWith("---"))
                  ) {
                    cls = "bg-rose-500/15 text-rose-300";
                  } else if (line.startsWith("@@")) {
                    cls = "text-sky-300 font-semibold";
                  }
                  return (
                    <div key={i} className={`-mx-3.5 px-3.5 ${cls}`}>
                      {line}
                    </div>
                  );
                })}
              </pre>
            )}
          </div>
        )}
      </div>

      {/* Reload Bar */}
      {status === "fixed" && (
        <div className="border-t border-[#C2EADA] bg-[#E9F7F2]">
          <div className="h-1 w-full bg-[#D3EFE4]">
            <div
              className="h-full bg-[#38B897] transition-all duration-1000 ease-linear"
              style={{ width: `${countdownPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between px-5 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0F6954] tabular-nums">
              <RotateCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              {reloadCountdown !== null && reloadCountdown > 0
                ? `Reloading in ${reloadCountdown}s…`
                : "Reloading now…"}
            </div>
            <button
              type="button"
              onClick={onReloadNow}
              className="focus-ring rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              Reload now
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
