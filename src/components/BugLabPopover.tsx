"use client";

import React, { useEffect, useRef, useState } from "react";
import { RotateCcw, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { BUG_CATALOG } from "@/lib/calc-engine";
import { BugFlagKey, BugFlags } from "@/lib/types";

interface BugLabPopoverProps {
  bugFlags: BugFlags;
  onToggleBug: (key: BugFlagKey) => void;
  onResetDemo: () => void;
  isDark?: boolean;
}

export default function BugLabPopover({
  bugFlags,
  onToggleBug,
  onResetDemo,
  isDark = false,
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
        className="focus-ring inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-xs font-semibold transition-all"
        style={{
          backgroundColor:
            activeCount > 0 ? "var(--sun-accent-soft)" : "var(--sun-card)",
          border: "1px solid var(--sun-border)",
          color: "var(--sun-text)",
        }}
      >
        {activeCount > 0 ? (
          <SlidersHorizontal
            className="h-3.5 w-3.5"
            style={{ color: "var(--sun-accent)" }}
            aria-hidden="true"
          />
        ) : (
          <ShieldCheck
            className="h-3.5 w-3.5"
            style={{ color: isDark ? "#7DD3B0" : "#2D6A54" }}
            aria-hidden="true"
          />
        )}
        <span className="hidden sm:inline">Bug Lab</span>
        {activeCount > 0 && (
          <span
            className="inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums"
            style={{
              backgroundColor: "var(--sun-accent)",
              color: "var(--sun-accent-text)",
            }}
          >
            {activeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-12 z-40 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-[22px] border shadow-2xl backdrop-blur-2xl animate-pop-in"
          style={{
            backgroundColor: isDark
              ? "rgba(22, 20, 38, 0.94)"
              : "rgba(255, 250, 245, 0.96)",
            borderColor: isDark
              ? "rgba(235, 195, 180, 0.18)"
              : "rgba(180, 128, 96, 0.28)",
            color: isDark ? "#F5EDE6" : "#261814",
          }}
        >
          <div
            className="border-b px-5 py-4"
            style={{
              borderColor: isDark
                ? "rgba(255,255,255,0.08)"
                : "rgba(180,128,96,0.18)",
            }}
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-semibold">
                Demo Bug Lab
              </span>
              <span className="font-mono text-[11px] opacity-65 tabular-nums">
                {activeCount}/4 active
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed opacity-75">
              Toggle real defects on or off to re-test screenshot capture, marking, and auto-reload.
            </p>
          </div>

          <div className="p-2">
            {BUG_CATALOG.map((bug) => {
              const active = bugFlags[bug.key];
              return (
                <button
                  key={bug.key}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={active}
                  onClick={() => onToggleBug(bug.key)}
                  className="focus-ring flex w-full items-start justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <div>
                    <div className="text-[13px] font-semibold">{bug.title}</div>
                    <div className="mt-0.5 text-xs leading-snug opacity-70">
                      {bug.symptom}
                    </div>
                  </div>
                  <span
                    className="mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors"
                    style={{
                      backgroundColor: active
                        ? "var(--sun-accent)"
                        : isDark
                          ? "rgba(255,255,255,0.18)"
                          : "rgba(38,24,20,0.16)",
                    }}
                  >
                    <span
                      className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${
                        active ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </span>
                </button>
              );
            })}
          </div>

          <div
            className="border-t p-3"
            style={{
              borderColor: isDark
                ? "rgba(255,255,255,0.08)"
                : "rgba(180,128,96,0.18)",
            }}
          >
            <button
              type="button"
              onClick={() => {
                onResetDemo();
                setOpen(false);
              }}
              className="focus-ring inline-flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition hover:opacity-85"
              style={{
                borderColor: isDark
                  ? "rgba(255,255,255,0.16)"
                  : "rgba(180,128,96,0.28)",
              }}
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
