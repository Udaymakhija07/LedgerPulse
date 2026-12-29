"use client";

import React, { useEffect, useRef, useState } from "react";
import { RotateCcw, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { BUG_CATALOG } from "@/lib/calc-engine";
import { BugFlagKey, BugFlags } from "@/lib/types";

interface BugLabPopoverProps {
  bugFlags: BugFlags;
  onToggleBug: (key: BugFlagKey) => void;
  onResetDemo: () => void;
}

export default function BugLabPopover({
  bugFlags,
  onToggleBug,
  onResetDemo,
}: BugLabPopoverProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  const activeCount = Object.values(bugFlags).filter(Boolean).length;

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`focus-ring inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition-all ${
          activeCount > 0
            ? "border-[#FADBB8] bg-[#FFF4E8] text-[#9A5410] shadow-sm hover:bg-[#FFEBD6]"
            : "border-slate-200/80 bg-white text-slate-700 shadow-pill hover:bg-slate-50"
        }`}
      >
        {activeCount > 0 ? (
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
        )}
        <span>Bug Lab</span>
        {activeCount > 0 && (
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F0A054] px-1.5 text-[11px] font-bold text-white tabular-nums">
            {activeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-12 z-40 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-[22px] border border-slate-200/80 bg-white shadow-[0_24px_60px_-18px_rgba(15,23,42,0.22)] animate-pop-in"
        >
          <div className="border-b border-slate-100 px-5 py-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">
                Bug Lab
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                {activeCount}/4 active
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Toggle real defects to test the screenshot, annotation, and auto-reload loop anytime.
            </p>
          </div>

          <div className="divide-y divide-slate-100 px-2 py-1">
            {BUG_CATALOG.map((bug) => {
              const active = bugFlags[bug.key];
              return (
                <button
                  key={bug.key}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={active}
                  onClick={() => onToggleBug(bug.key)}
                  className="focus-ring flex w-full items-start justify-between gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-slate-50"
                >
                  <div>
                    <div className="text-[13px] font-semibold text-slate-900">
                      {bug.title}
                    </div>
                    <div className="mt-0.5 text-xs leading-snug text-slate-500">
                      {bug.symptom}
                    </div>
                  </div>
                  {/* iOS-style Soft Toggle Switch */}
                  <span
                    className={`mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                      active ? "bg-[#F0A054]" : "bg-slate-200"
                    }`}
                  >
                    <span
                      className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                        active ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="border-t border-slate-100 bg-slate-50/70 p-3">
            <button
              type="button"
              onClick={() => {
                onResetDemo();
                setOpen(false);
              }}
              className="focus-ring inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset demo data &amp; default bug
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
