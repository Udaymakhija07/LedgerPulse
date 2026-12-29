"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  PenLine,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import {
  ALL_CATEGORIES,
  calculateSummary,
  formatMoney,
} from "@/lib/calc-engine";
import {
  DEFAULT_BUG_FLAGS,
  INITIAL_EXPENSES,
  MONTHLY_BUDGET,
  TAX_RATE,
} from "@/lib/data";
import {
  BugFlagKey,
  BugFlags,
  BugHistoryEntry,
  Expense,
  ExpenseCategory,
  JobStatus,
} from "@/lib/types";
import {
  consumeJustFixedBanner,
  loadBugFlags,
  loadBugHistory,
  loadExpenses,
  saveBugFlags,
  saveBugHistory,
  saveExpenses,
  setJustFixedBanner,
} from "@/lib/storage";
import AnnotateModal from "./AnnotateModal";
import LiveProgressDrawer from "./LiveProgressDrawer";
import BugLabPopover from "./BugLabPopover";
import CategoryDonutChart from "./CategoryDonutChart";
import CategoryIcon from "./CategoryIcon";

interface ActiveJobState {
  id: string;
  token: string;
  status: JobStatus;
  agentMode: "gemini-vision" | "deterministic-agent";
  stageLog: string[];
  explanation: string | null;
  diff: string | null;
  targetFile: string | null;
  patchedFlags: BugFlagKey[];
}

export default function ExpenseDashboard() {
  const captureRootRef = useRef<HTMLDivElement | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reloadTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<"overview" | "history">("overview");
  const [expenses, setExpenses] = useState<Expense[]>(INITIAL_EXPENSES);
  const [bugFlags, setBugFlags] = useState<BugFlags>(DEFAULT_BUG_FLAGS);
  const [history, setHistory] = useState<BugHistoryEntry[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<ExpenseCategory | "All">("All");
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [newCategory, setNewCategory] = useState<ExpenseCategory>("Food");
  const [newDate, setNewDate] = useState("2026-12-29");

  const [isCapturing, setIsCapturing] = useState(false);
  const [capturedScreenshot, setCapturedScreenshot] = useState<string | null>(null);
  const [activeJob, setActiveJob] = useState<ActiveJobState | null>(null);
  const [reloadCountdown, setReloadCountdown] = useState<number | null>(null);
  const [justFixedBanner, setJustFixedBannerState] = useState<{
    explanation: string;
    patchedCount: number;
    agentMode: string;
  } | null>(null);

  useEffect(() => {
    setExpenses(loadExpenses());
    setBugFlags(loadBugFlags());
    setHistory(loadBugHistory());
    const banner = consumeJustFixedBanner();
    if (banner) setJustFixedBannerState(banner);
    setMounted(true);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (reloadTimerRef.current) clearInterval(reloadTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!showAddForm) return;
    titleInputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowAddForm(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showAddForm]);

  const summary = useMemo(
    () => calculateSummary(expenses, bugFlags, MONTHLY_BUDGET),
    [expenses, bugFlags]
  );

  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((item) => {
        const matchesCat =
          selectedCategory === "All" || item.category === selectedCategory;
        const q = searchQuery.trim().toLowerCase();
        const matchesSearch =
          !q ||
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          (item.note ?? "").toLowerCase().includes(q);
        return matchesCat && matchesSearch;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, selectedCategory, searchQuery]);

  const activeBugCount = useMemo(
    () => Object.values(bugFlags).filter(Boolean).length,
    [bugFlags]
  );

  const avgExpense =
    summary.expenseCount > 0
      ? Math.round(summary.trueSubtotal / summary.expenseCount)
      : 0;

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(newAmount);
    if (!newTitle.trim() || !Number.isFinite(amountNum) || amountNum <= 0) return;

    const next: Expense[] = [
      {
        id: `exp-${Date.now()}`,
        title: newTitle.trim(),
        category: newCategory,
        amount: Math.round(amountNum),
        date: newDate || "2026-12-29",
      },
      ...expenses,
    ];
    setExpenses(next);
    saveExpenses(next);
    setNewTitle("");
    setNewAmount("");
    setShowAddForm(false);
  };

  const handleDeleteExpense = (id: string) => {
    const next = expenses.filter((e) => e.id !== id);
    setExpenses(next);
    saveExpenses(next);
  };

  const handleToggleBug = (key: BugFlagKey) => {
    const next: BugFlags = { ...bugFlags, [key]: !bugFlags[key] };
    setBugFlags(next);
    saveBugFlags(next);
  };

  const handleResetDemo = () => {
    setExpenses(INITIAL_EXPENSES);
    saveExpenses(INITIAL_EXPENSES);
    setBugFlags(DEFAULT_BUG_FLAGS);
    saveBugFlags(DEFAULT_BUG_FLAGS);
    setHistory([]);
    saveBugHistory([]);
    setJustFixedBannerState(null);
  };

  const handleReportBugClick = async () => {
    if (isCapturing || !captureRootRef.current) return;
    setIsCapturing(true);
    setJustFixedBannerState(null);

    try {
      await new Promise((r) => setTimeout(r, 60));
      const dataUrl = await toPng(captureRootRef.current, {
        cacheBust: true,
        backgroundColor: "#F3F4F8",
        pixelRatio: 1.25,
        filter: (node) => {
          if (node instanceof HTMLElement && node.dataset.excludeCapture === "true") {
            return false;
          }
          return true;
        },
      });
      setCapturedScreenshot(dataUrl);
    } catch (err) {
      console.error("Screenshot capture failed:", err);
      const fallback = document.createElement("canvas");
      fallback.width = 1000;
      fallback.height = 560;
      const ctx = fallback.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#F3F4F8";
        ctx.fillRect(0, 0, 1000, 560);
        ctx.fillStyle = "#0F172A";
        ctx.font = "bold 24px sans-serif";
        ctx.fillText("LedgerPulse — Expense Dashboard Snapshot", 48, 72);
        ctx.fillStyle = "#475569";
        ctx.font = "16px sans-serif";
        ctx.fillText(`Subtotal: ${formatMoney(summary.subtotal)}`, 48, 130);
        ctx.fillText(`True item sum: ${formatMoney(summary.trueSubtotal)}`, 48, 165);
        ctx.fillText(`GST (10%): ${formatMoney(summary.taxAmount)}`, 48, 200);
        ctx.fillText(`Grand total: ${formatMoney(summary.grandTotal)}`, 48, 235);
        ctx.fillText(
          `Remaining: ${formatMoney(summary.remaining, summary.currencySymbolForRemaining)}`,
          48,
          270
        );
        ctx.fillText(`Budget used: ${summary.displayBudgetUsedPct}%`, 48, 305);
      }
      setCapturedScreenshot(fallback.toDataURL("image/png"));
    } finally {
      setIsCapturing(false);
    }
  };

  const triggerReload = useCallback(() => {
    if (reloadTimerRef.current) clearInterval(reloadTimerRef.current);
    window.location.reload();
  }, []);

  const handleSubmitReport = async (annotatedDataUrl: string, note: string) => {
    setCapturedScreenshot(null);

    const res = await fetch("/api/report-bug", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        screenshot: annotatedDataUrl,
        note,
        bugFlags,
        summary,
      }),
    });

    if (!res.ok) {
      throw new Error("Failed to send bug report");
    }

    const data = (await res.json()) as {
      id: string;
      status: JobStatus;
      agentMode: "gemini-vision" | "deterministic-agent";
      jobToken: string;
    };

    setActiveJob({
      id: data.id,
      token: data.jobToken,
      status: "waiting",
      agentMode: data.agentMode,
      stageLog: ["Queued screenshot & annotation payload"],
      explanation: null,
      diff: null,
      targetFile: null,
      patchedFlags: [],
    });

    if (pollTimerRef.current) clearInterval(pollTimerRef.current);

    pollTimerRef.current = setInterval(async () => {
      try {
        const pollRes = await fetch(
          `/api/bug-status/${encodeURIComponent(data.id)}?token=${encodeURIComponent(
            data.jobToken
          )}`,
          { cache: "no-store" }
        );
        if (!pollRes.ok) return;

        const job = (await pollRes.json()) as {
          id: string;
          status: JobStatus;
          agentMode: "gemini-vision" | "deterministic-agent";
          stageLog: string[];
          explanation: string | null;
          diff: string | null;
          patchedFlags: BugFlagKey[];
          targetFile: string | null;
        };

        setActiveJob((prev) =>
          prev
            ? {
                ...prev,
                status: job.status,
                agentMode: job.agentMode,
                stageLog: job.stageLog,
                explanation: job.explanation,
                diff: job.diff,
                patchedFlags: job.patchedFlags ?? [],
                targetFile: job.targetFile,
              }
            : null
        );

        if (job.status === "fixed" || job.status === "not_fixed") {
          if (pollTimerRef.current) {
            clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }

          const newEntry: BugHistoryEntry = {
            id: job.id,
            timestamp: new Date().toLocaleString("en-IN", {
              dateStyle: "medium",
              timeStyle: "short",
            }),
            note,
            status: job.status,
            agentMode: job.agentMode,
            explanation: job.explanation ?? "",
            diff: job.diff,
            patchedFlags: job.patchedFlags ?? [],
            screenshotThumbnail: annotatedDataUrl,
          };
          setHistory((prev) => {
            const next = [newEntry, ...prev];
            saveBugHistory(next);
            return next;
          });

          if (job.status === "fixed" && job.patchedFlags.length > 0) {
            const updatedFlags: BugFlags = { ...bugFlags };
            for (const flag of job.patchedFlags) {
              updatedFlags[flag] = false;
            }
            saveBugFlags(updatedFlags);
            setBugFlags(updatedFlags);

            setJustFixedBanner({
              explanation: job.explanation ?? "Bug patched successfully.",
              patchedCount: job.patchedFlags.length,
              agentMode: job.agentMode,
            });

            let secs = 4;
            setReloadCountdown(secs);
            if (reloadTimerRef.current) clearInterval(reloadTimerRef.current);
            reloadTimerRef.current = setInterval(() => {
              secs -= 1;
              setReloadCountdown(secs);
              if (secs <= 0) {
                triggerReload();
              }
            }, 1000);
          }
        }
      } catch (err) {
        console.error("Status poll failed:", err);
      }
    }, 650);
  };

  if (!mounted) {
    return (
      <div className="bg-porcelain-canvas flex min-h-screen items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-900 border-t-transparent" />
      </div>
    );
  }

  const subtotalMismatch = summary.subtotal !== summary.trueSubtotal;
  const gaugeRadius = 46;
  const gaugeCirc = 2 * Math.PI * gaugeRadius;
  const gaugeClamped = Math.min(100, Math.max(0, summary.displayBudgetUsedPct));
  const gaugeOffset = gaugeCirc * (1 - gaugeClamped / 100);
  const gaugeColor = bugFlags.flipBudgetPercent
    ? "#EE728E"
    : summary.displayBudgetUsedPct > 85
      ? "#EE728E"
      : summary.displayBudgetUsedPct > 65
        ? "#F0A054"
        : "#38B897";

  return (
    <div
      ref={captureRootRef}
      className="bg-porcelain-canvas min-h-screen pb-28 text-slate-900"
    >
      {/* Floating Apple-Style Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-900/[0.05] bg-[#F3F4F8]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-[70px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Brand */}
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className="focus-ring flex items-center gap-3 rounded-2xl pr-2"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-slate-900 text-white shadow-sm">
              <Wallet className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden="true" />
            </span>
            <div className="text-left leading-tight">
              <div className="text-[15px] font-bold tracking-tight text-slate-900">
                LedgerPulse
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                December 2026
              </div>
            </div>
          </button>

          {/* Centered Floating Segmented Pill Nav */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 rounded-full border border-slate-200/80 bg-white/80 p-1 shadow-pill backdrop-blur sm:flex"
          >
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              aria-current={activeTab === "overview" ? "page" : undefined}
              className={`focus-ring rounded-full px-4 py-1.5 text-[13px] font-semibold transition-all ${
                activeTab === "overview"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              aria-current={activeTab === "history" ? "page" : undefined}
              className={`focus-ring inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-all ${
                activeTab === "history"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>Fix history</span>
              {history.length > 0 && (
                <span
                  className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums ${
                    activeTab === "history"
                      ? "bg-white/20 text-white"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {history.length}
                </span>
              )}
            </button>
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            <BugLabPopover
              bugFlags={bugFlags}
              onToggleBug={handleToggleBug}
              onResetDemo={handleResetDemo}
            />
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="focus-ring inline-flex h-10 items-center gap-1.5 rounded-full bg-slate-900 px-4 text-[13px] font-semibold text-white shadow-sm transition hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Add</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        {/* Mobile Segmented Switch */}
        <div className="mb-5 flex rounded-full border border-slate-200/80 bg-white p-1 shadow-pill sm:hidden">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`focus-ring flex-1 rounded-full py-2 text-xs font-semibold transition ${
              activeTab === "overview"
                ? "bg-slate-900 text-white"
                : "text-slate-600"
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`focus-ring flex-1 rounded-full py-2 text-xs font-semibold transition ${
              activeTab === "history"
                ? "bg-slate-900 text-white"
                : "text-slate-600"
            }`}
          >
            Fix history ({history.length})
          </button>
        </div>

        {/* Post-Reload Confirmation Toast Card */}
        {justFixedBanner && (
          <div className="mb-5 flex items-start justify-between gap-4 rounded-[22px] border border-[#C2EADA] bg-[#E9F7F2] px-5 py-4 shadow-sm animate-pop-in">
            <div className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#38B897] text-white">
                <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
              </span>
              <div>
                <div className="text-sm font-bold text-[#0D4A3B]">
                  Bug fixed &amp; page reloaded — {justFixedBanner.patchedCount}{" "}
                  issue{justFixedBanner.patchedCount > 1 ? "s" : ""} resolved
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-[#0F6954]">
                  {justFixedBanner.explanation}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setJustFixedBannerState(null)}
              className="focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#0F6954] hover:bg-[#D3EFE4]"
              aria-label="Dismiss banner"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {activeTab === "overview" ? (
          <div className="space-y-6">
            {/* Hero Apple-Card Inspired Bento Grid */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Signature Satin Titanium Wallet Card (6 cols) */}
              <div className="titanium-card relative flex flex-col justify-between overflow-hidden rounded-[28px] p-6 text-white sm:p-7 lg:col-span-6">
                {/* Top row: Card chip + Status */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {/* Subtle Metallic Card Chip */}
                    <svg
                      width="36"
                      height="26"
                      viewBox="0 0 36 26"
                      fill="none"
                      aria-hidden="true"
                      className="opacity-85"
                    >
                      <rect
                        x="0.75"
                        y="0.75"
                        width="34.5"
                        height="24.5"
                        rx="5.25"
                        fill="rgba(255,255,255,0.08)"
                        stroke="rgba(255,255,255,0.28)"
                        strokeWidth="1.2"
                      />
                      <line x1="0.75" y1="9" x2="35.25" y2="9" stroke="rgba(255,255,255,0.2)" />
                      <line x1="0.75" y1="17" x2="35.25" y2="17" stroke="rgba(255,255,255,0.2)" />
                      <line x1="12" y1="0.75" x2="12" y2="25.25" stroke="rgba(255,255,255,0.2)" />
                      <line x1="24" y1="0.75" x2="24" y2="25.25" stroke="rgba(255,255,255,0.2)" />
                    </svg>
                    <div>
                      <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">
                        Grand Total
                      </div>
                      <div className="text-xs font-medium text-slate-300">
                        Incl. {TAX_RATE * 100}% GST
                      </div>
                    </div>
                  </div>

                  {activeBugCount === 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      All clear
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleReportBugClick}
                      className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-amber-300/35 bg-amber-400/15 px-3 py-1 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-400/25"
                    >
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      {activeBugCount} bug{activeBugCount > 1 ? "s" : ""} active
                    </button>
                  )}
                </div>

                {/* Big Hero Spend Number */}
                <div className="my-7">
                  <div className="text-4xl font-extrabold tracking-tight text-white tabular-nums sm:text-[52px] sm:leading-none">
                    {formatMoney(summary.grandTotal)}
                  </div>
                </div>

                {/* Formula Translucent Sub-Pills */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div
                    className={`rounded-2xl border px-3.5 py-2.5 ${
                      subtotalMismatch
                        ? "border-rose-300/40 bg-rose-400/15"
                        : "border-white/10 bg-white/[0.06]"
                    }`}
                  >
                    <div className="text-[11px] text-slate-300/80">Subtotal</div>
                    <div
                      className={`mt-0.5 text-sm font-bold tabular-nums ${
                        subtotalMismatch ? "text-rose-200" : "text-white"
                      }`}
                    >
                      {formatMoney(summary.subtotal)}
                    </div>
                  </div>

                  <div
                    className={`rounded-2xl border px-3.5 py-2.5 ${
                      bugFlags.invertTaxSign
                        ? "border-rose-300/40 bg-rose-400/15"
                        : "border-white/10 bg-white/[0.06]"
                    }`}
                  >
                    <div className="text-[11px] text-slate-300/80">
                      GST ({TAX_RATE * 100}%)
                    </div>
                    <div
                      className={`mt-0.5 text-sm font-bold tabular-nums ${
                        bugFlags.invertTaxSign ? "text-rose-200" : "text-white"
                      }`}
                    >
                      {bugFlags.invertTaxSign ? "−" : "+"}
                      {formatMoney(summary.taxAmount)}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5">
                    <div className="text-[11px] text-slate-300/80">Item Sum</div>
                    <div className="mt-0.5 text-sm font-bold text-emerald-300 tabular-nums">
                      {formatMoney(summary.trueSubtotal)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Middle Stacked Ceramic Tiles (3 cols) */}
              <div className="flex flex-col gap-4 lg:col-span-3">
                <div
                  className={`bento-tile bento-tile-hover flex flex-1 flex-col justify-between rounded-[26px] p-5 ${
                    bugFlags.wrongCurrencySymbol
                      ? "!border-[#F9CDD7] !bg-[#FFF7F8]"
                      : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">
                      Remaining
                    </span>
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-2xl ${
                        bugFlags.wrongCurrencySymbol
                          ? "bg-[#FFF0F3] text-[#9E2A44]"
                          : "bg-[#E9F7F2] text-[#0F6954]"
                      }`}
                    >
                      <TrendingUp className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="mt-4">
                    <div
                      className={`text-2xl font-extrabold tracking-tight tabular-nums ${
                        bugFlags.wrongCurrencySymbol || summary.remaining < 0
                          ? "text-[#9E2A44]"
                          : "text-slate-900"
                      }`}
                    >
                      {formatMoney(
                        summary.remaining,
                        summary.currencySymbolForRemaining
                      )}
                    </div>
                    <div className="mt-1 text-xs font-medium text-slate-500">
                      {bugFlags.wrongCurrencySymbol
                        ? "Wrong currency symbol"
                        : summary.remaining < 0
                          ? "Over monthly cap"
                          : "Left to spend"}
                    </div>
                  </div>
                </div>

                <div className="bento-tile bento-tile-hover flex flex-1 flex-col justify-between rounded-[26px] p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">
                      Monthly Budget
                    </span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#ECF5FF] text-[#1B578F]">
                      <Wallet className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="mt-4">
                    <div className="text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                      {formatMoney(MONTHLY_BUDGET)}
                    </div>
                    <div className="mt-1 text-xs font-medium text-slate-500 tabular-nums">
                      {summary.expenseCount} items · avg {formatMoney(avgExpense)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Budget Gauge Ceramic Tile (3 cols) */}
              <div
                className={`bento-tile bento-tile-hover flex flex-col items-center justify-between rounded-[26px] p-6 text-center lg:col-span-3 ${
                  bugFlags.flipBudgetPercent
                    ? "!border-[#F9CDD7] !bg-[#FFF7F8]"
                    : ""
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">
                    Budget Used
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      bugFlags.flipBudgetPercent
                        ? "bg-[#FFF0F3] text-[#9E2A44]"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {bugFlags.flipBudgetPercent ? "Inverted" : "Dec"}
                  </span>
                </div>

                <div className="relative my-3 h-32 w-32">
                  <svg
                    viewBox="0 0 112 112"
                    className="h-full w-full -rotate-90"
                    role="img"
                    aria-label={`Budget used ${summary.displayBudgetUsedPct} percent`}
                  >
                    <circle
                      cx="56"
                      cy="56"
                      r={gaugeRadius}
                      fill="none"
                      stroke="#EEF1F6"
                      strokeWidth="11"
                    />
                    <circle
                      cx="56"
                      cy="56"
                      r={gaugeRadius}
                      fill="none"
                      stroke={gaugeColor}
                      strokeWidth="11"
                      strokeLinecap="round"
                      strokeDasharray={gaugeCirc}
                      strokeDashoffset={gaugeOffset}
                      className="transition-all duration-500"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                      {summary.displayBudgetUsedPct}%
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">
                      used
                    </span>
                  </div>
                </div>

                <div className="text-xs font-medium text-slate-500 tabular-nums">
                  {summary.topCategory
                    ? `Top: ${summary.topCategory}`
                    : "No spending yet"}
                </div>
              </div>
            </section>

            {/* Lower Bento Content Grid */}
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Transactions Tile (8 cols) */}
              <div className="bento-tile overflow-hidden rounded-[28px] lg:col-span-8">
                <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div>
                    <h2 className="text-base font-bold tracking-tight text-slate-900">
                      Expenses
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      {filteredExpenses.length} recorded · true sum{" "}
                      <span className="font-semibold text-slate-800">
                        {formatMoney(summary.trueSubtotal)}
                      </span>
                    </p>
                  </div>

                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search..."
                      aria-label="Search expenses"
                      className="focus-ring h-9 w-full rounded-full border border-slate-200/80 bg-[#F6F8FB] pl-9 pr-4 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-300 focus:bg-white sm:w-52"
                    />
                  </div>
                </div>

                {/* Soft Capsule Filter Pills */}
                <div className="flex gap-1.5 overflow-x-auto border-b border-slate-100 bg-[#FAFBFD] px-5 py-3 sm:px-6">
                  {(["All", ...ALL_CATEGORIES] as const).map((cat) => {
                    const active = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`focus-ring whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "bg-slate-900 text-white shadow-sm"
                            : "bg-white text-slate-600 ring-1 ring-slate-200/80 hover:bg-slate-50 hover:text-slate-900"
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                {/* Wallet-Style Icon Rows */}
                <div className="divide-y divide-slate-100 px-2 py-1 sm:px-3">
                  {filteredExpenses.length === 0 ? (
                    <div className="py-16 text-center text-xs font-medium text-slate-400">
                      No expenses match your filter.
                    </div>
                  ) : (
                    filteredExpenses.map((exp) => {
                      const isFoodBug =
                        bugFlags.doubleCountFood && exp.category === "Food";
                      return (
                        <div
                          key={exp.id}
                          className="group flex items-center justify-between gap-4 rounded-2xl px-3 py-3.5 transition-colors hover:bg-[#F7F9FC]"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3.5">
                            <CategoryIcon category={exp.category} />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-sm font-semibold text-slate-900">
                                  {exp.title}
                                </span>
                                {isFoodBug && (
                                  <span className="rounded-full border border-[#FADBB8] bg-[#FFF4E8] px-2 py-0.5 text-[10px] font-bold text-[#9A5410]">
                                    2× counted
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-xs text-slate-500">
                                <span>{exp.category}</span>
                                <span className="mx-1.5 text-slate-300">·</span>
                                <span className="tabular-nums">{exp.date}</span>
                                {exp.note && (
                                  <span className="hidden text-slate-400 sm:inline">
                                    {" "}
                                    · {exp.note}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 tabular-nums">
                              {formatMoney(exp.amount)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteExpense(exp.id)}
                              className="focus-ring flex h-8 w-8 items-center justify-center rounded-full text-slate-400 opacity-70 transition hover:bg-[#FFF0F3] hover:text-[#9E2A44] group-hover:opacity-100 sm:opacity-0 sm:focus-visible:opacity-100"
                              aria-label={`Delete ${exp.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right Column: Category Ring + Loop Card (4 cols) */}
              <div className="flex flex-col gap-5 lg:col-span-4">
                <div className="bento-tile rounded-[28px] p-6">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-base font-bold tracking-tight text-slate-900">
                      Spending
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">
                      By category
                    </span>
                  </div>
                  <CategoryDonutChart
                    categories={summary.categoryTotals}
                    trueSubtotal={summary.trueSubtotal}
                  />
                </div>

                {/* Friendly Self-Healing Card */}
                <div className="bento-tile rounded-[28px] p-6">
                  <h3 className="text-sm font-bold tracking-tight text-slate-900">
                    How fixing works
                  </h3>
                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    {[
                      { num: "01", label: "Report", bg: "bg-[#ECF5FF] text-[#1B578F]" },
                      { num: "02", label: "Mark", bg: "bg-[#FFF4E8] text-[#9A5410]" },
                      { num: "03", label: "Watch", bg: "bg-[#F3EEFF] text-[#583D94]" },
                      { num: "04", label: "Reload", bg: "bg-[#E9F7F2] text-[#0F6954]" },
                    ].map((item) => (
                      <div
                        key={item.num}
                        className="rounded-2xl border border-slate-100 bg-[#FAFBFD] p-3"
                      >
                        <span
                          className={`inline-flex rounded-lg px-2 py-0.5 font-mono text-[10px] font-bold ${item.bg}`}
                        >
                          {item.num}
                        </span>
                        <div className="mt-2 text-xs font-bold text-slate-800">
                          {item.label}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>
        ) : (
          /* Fix History View */
          <section className="space-y-5 animate-pop-in">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                Fix history
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Every annotated bug report, explanation, and code patch applied to the ledger.
              </p>
            </div>

            {history.length === 0 ? (
              <div className="bento-tile rounded-[28px] px-6 py-20 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                  <PenLine className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="mt-4 text-base font-bold text-slate-900">
                  No reports yet
                </div>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                  Head back to Overview and tap{" "}
                  <strong className="font-semibold text-slate-800">
                    Report a bug
                  </strong>{" "}
                  to capture a screenshot and watch the agent fix it.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("overview")}
                  className="focus-ring mt-5 inline-flex h-10 items-center rounded-full bg-slate-900 px-5 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  Back to Overview
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {history.map((entry) => (
                  <article
                    key={entry.id}
                    className="bento-tile overflow-hidden rounded-[26px] p-5 sm:p-6"
                  >
                    <div className="flex flex-col gap-5 sm:flex-row">
                      {entry.screenshotThumbnail && (
                        <div className="aspect-video w-full shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-[#F3F4F8] sm:w-64">
                          <img
                            src={entry.screenshotThumbnail}
                            alt={`Annotated screenshot for bug report ${entry.id}`}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              entry.status === "fixed"
                                ? "border-[#C2EADA] bg-[#E9F7F2] text-[#0F6954]"
                                : "border-[#F9CDD7] bg-[#FFF0F3] text-[#9E2A44]"
                            }`}
                          >
                            {entry.status === "fixed" ? "Fixed" : "Not fixed"}
                          </span>
                          <span className="font-mono text-slate-400">
                            #{entry.id}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500">{entry.timestamp}</span>
                        </div>

                        <p className="mt-2.5 text-sm font-bold text-slate-900">
                          &ldquo;{entry.note}&rdquo;
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {entry.explanation}
                        </p>

                        {entry.diff && (
                          <pre className="mt-3.5 overflow-x-auto rounded-2xl bg-[#141820] p-3.5 font-mono text-[11px] leading-relaxed text-slate-300">
                            {entry.diff.split("\n").map((line, i) => {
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
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Add Expense Modal */}
      {showAddForm && (
        <div
          data-exclude-capture="true"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-expense-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-md"
        >
          <form
            onSubmit={handleAddExpense}
            className="w-full max-w-md rounded-[26px] border border-white/80 bg-white p-6 shadow-[0_32px_90px_-24px_rgba(15,23,42,0.35)] animate-pop-in"
          >
            <div className="mb-5 flex items-center justify-between">
              <h3
                id="add-expense-title"
                className="text-base font-bold text-slate-900"
              >
                Add expense
              </h3>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="focus-ring flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="exp-title"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Title
                </label>
                <input
                  ref={titleInputRef}
                  id="exp-title"
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Weekend dinner"
                  className="focus-ring h-11 w-full rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="exp-amount"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Amount (₹)
                  </label>
                  <input
                    id="exp-amount"
                    type="number"
                    required
                    min={1}
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    placeholder="450"
                    className="focus-ring h-11 w-full rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 text-sm font-semibold text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-slate-400 focus:bg-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="exp-category"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Category
                  </label>
                  <select
                    id="exp-category"
                    value={newCategory}
                    onChange={(e) =>
                      setNewCategory(e.target.value as ExpenseCategory)
                    }
                    className="focus-ring h-11 w-full rounded-2xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm font-medium text-slate-900 focus:border-slate-400 focus:bg-white"
                  >
                    {ALL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label
                  htmlFor="exp-date"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Date
                </label>
                <input
                  id="exp-date"
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="focus-ring h-11 w-full rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 text-sm text-slate-900 tabular-nums focus:border-slate-400 focus:bg-white"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="focus-ring h-10 rounded-full border border-slate-200 px-5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="focus-ring h-10 rounded-full bg-slate-900 px-5 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                Save expense
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Floating Satin Pill "Report a bug" CTA */}
      {!activeJob && !capturedScreenshot && (
        <button
          data-exclude-capture="true"
          type="button"
          onClick={handleReportBugClick}
          disabled={isCapturing}
          className="focus-ring fixed bottom-5 right-5 z-40 inline-flex h-12 items-center gap-2.5 rounded-full bg-slate-900 px-5 text-[13px] font-semibold text-white shadow-float transition hover:-translate-y-0.5 hover:bg-slate-800 disabled:opacity-70"
        >
          {isCapturing ? (
            <>
              <Camera className="h-4 w-4 animate-pulse" aria-hidden="true" />
              <span>Capturing…</span>
            </>
          ) : (
            <>
              <PenLine className="h-4 w-4" aria-hidden="true" />
              <span>Report a bug</span>
            </>
          )}
        </button>
      )}

      {/* Step 2: Annotation Modal */}
      {capturedScreenshot && (
        <div data-exclude-capture="true">
          <AnnotateModal
            screenshotUrl={capturedScreenshot}
            onClose={() => setCapturedScreenshot(null)}
            onSubmit={handleSubmitReport}
          />
        </div>
      )}

      {/* Step 4 & 5: Live Progress Drawer + Auto-Reload */}
      {activeJob && (
        <div data-exclude-capture="true">
          <LiveProgressDrawer
            jobId={activeJob.id}
            status={activeJob.status}
            agentMode={activeJob.agentMode}
            stageLog={activeJob.stageLog}
            explanation={activeJob.explanation}
            diff={activeJob.diff}
            targetFile={activeJob.targetFile}
            reloadCountdown={reloadCountdown}
            onReloadNow={triggerReload}
            onDismiss={() => setActiveJob(null)}
          />
        </div>
      )}
    </div>
  );
}
