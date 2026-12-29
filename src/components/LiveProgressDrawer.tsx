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
      ? "bg-[#FDE9D2] text-[#8E4A16] border-[#F0C89E]"
      : status === "working"
        ? "bg-[#E7EFF9] text-[#285282] border-[#C5D8F0]"
        : status === "fixed"
          ? "bg-[#E0F2EA] text-[#1A5D46] border-[#B4DAC8]"
          : "bg-[#FCE8E8] text-[#8F2828] border-[#EDBFBF]";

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
      className="fixed bottom-5 right-5 z-50 w-[calc(100vw-2.5rem)] max-w-md overflow-hidden rounded-[24px] border border-[#E6C9B7]/70 bg-[#1B1726]/95 text-[#F6ECE4] shadow-2xl backdrop-blur-2xl animate-pop-in"
    >
      {/* Header */}
      <div className="flex items-start justify-between border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10 text-[#F4A270]">
            {status === "waiting" && <Clock className="h-4 w-4" aria-hidden="true" />}
            {status === "working" && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            {status === "fixed" && <Check className="h-4 w-4 text-[#7DD3B0]" strokeWidth={2.5} aria-hidden="true" />}
            {status === "not_fixed" && <XCircle className="h-4 w-4 text-rose-300" aria-hidden="true" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-semibold text-white">
                Bug Agent
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${badgeStyle}`}
              >
                {statusLabel}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#C8B9C2]">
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
            className="focus-ring flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[#C8B9C2] transition hover:bg-white/20 hover:text-white"
            aria-label="Close progress drawer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-3 gap-2.5 border-b border-white/10 px-5 py-3.5">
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
                    ? "bg-rose-400"
                    : isComplete
                      ? "bg-[#7DD3B0]"
                      : isActive
                        ? "bg-[#F4A270] animate-pulse"
                        : "bg-white/10"
                }`}
              />
              <span
                className={`text-[11px] font-semibold ${
                  isFailed
                    ? "text-rose-300"
                    : isComplete
                      ? "text-[#A6E3CD]"
                      : isActive
                        ? "text-[#F9C79B]"
                        : "text-white/40"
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
        <div className="space-y-1.5 rounded-2xl bg-black/25 p-3.5">
          {stageLog.map((line, i) => (
            <div key={i} className="flex items-start gap-2.5 text-xs text-[#E4D8D2]">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F4A270]" aria-hidden="true" />
              <span className="leading-relaxed">{line}</span>
            </div>
          ))}
        </div>

        {explanation && (
          <div
            className={`rounded-2xl border p-3.5 text-xs leading-relaxed ${
              status === "fixed"
                ? "border-[#7DD3B0]/30 bg-[#7DD3B0]/12 text-[#E5F7EF]"
                : "border-rose-300/30 bg-rose-400/12 text-rose-100"
            }`}
          >
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wider opacity-80">
              Agent Explanation
            </div>
            <p>{explanation}</p>
          </div>
        )}

        {diff && (
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0D0B14]">
            <button
              type="button"
              onClick={() => setShowDiff((v) => !v)}
              className="focus-ring flex w-full items-center justify-between bg-white/[0.06] px-3.5 py-2 text-[11px] font-medium text-[#E4D8D2] transition hover:bg-white/10"
            >
              <span className="inline-flex items-center gap-1.5 font-mono">
                <FileCode2 className="h-3.5 w-3.5 text-[#F4A270]" aria-hidden="true" />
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
                    cls = "text-amber-200 font-semibold";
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
        <div className="border-t border-[#7DD3B0]/20 bg-[#7DD3B0]/12">
          <div className="h-1 w-full bg-black/20">
            <div
              className="h-full bg-[#7DD3B0] transition-all duration-1000 ease-linear"
              style={{ width: `${countdownPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between px-5 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#D6F5E8] tabular-nums">
              <RotateCw className="h-3.5 w-3.5 animate-spin text-[#7DD3B0]" aria-hidden="true" />
              {reloadCountdown !== null && reloadCountdown > 0
                ? `Reloading in ${reloadCountdown}s…`
                : "Reloading…"}
            </div>
            <button
              type="button"
              onClick={onReloadNow}
              className="focus-ring rounded-full bg-[#F4A270] px-3.5 py-1.5 text-xs font-bold text-[#1E141A] transition hover:brightness-110"
            >
              Reload now
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
