"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import {
  AlertCircle,
  ArrowDown,
  Camera,
  Check,
  CheckCircle2,
  Moon,
  PenLine,
  Plus,
  Search,
  Sun,
  Sunrise,
  Sunset,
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
import { computeSunsetVars, getPhaseLabel } from "@/lib/sunset-theme";
import Live3DScene from "./Live3DScene";
import Tilt3DCard from "./Tilt3DCard";
import FormulaInspector from "./FormulaInspector";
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

  // Scroll-driven sunset -> midnight state
  const [scrollState, setScrollState] = useState(() => ({
    progress: 0,
    isDark: false,
    starOpacity: 0,
    sunTranslateY: 0,
    sunScale: 1,
    phase: "golden" as "golden" | "sunset" | "twilight" | "midnight",
    phaseLabel: "Golden Hour",
  }));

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

  // Apply scroll-interpolated CSS custom properties at 60fps
  const applyScrollTheme = useCallback((progress: number) => {
    const { vars, isDark, starOpacity, sunTranslateY, sunScale } =
      computeSunsetVars(progress);
    const root = document.documentElement;
    for (const [k, v] of Object.entries(vars)) {
      root.style.setProperty(k, v);
    }
    const { label, phase } = getPhaseLabel(progress);
    setScrollState({
      progress,
      isDark,
      starOpacity,
      sunTranslateY,
      sunScale,
      phase,
      phaseLabel: label,
    });
  }, []);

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

  // Scroll listener for live Golden Hour -> Sunset -> Twilight -> Midnight morph
  useEffect(() => {
    if (!mounted) return;
    let rafId = 0;

    const update = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const p = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      applyScrollTheme(p);
    };

    const onScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [mounted, activeTab, applyScrollTheme]);

  // Smooth scroll-reveal observer for each section band
  useEffect(() => {
    if (!mounted) return;
    const els = Array.from(document.querySelectorAll(".reveal-card"));
    if (els.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );

    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [mounted, activeTab]);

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
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const sy = window.scrollY;
      const bgColor = scrollState.isDark ? "#0B0D1B" : "#FBE0C6";

      // Capture the page then crop strictly to the CURRENT visible viewport
      // so tall scroll pages appear crisp and widescreen inside the annotation modal.
      const fullDataUrl = await toPng(captureRootRef.current, {
        cacheBust: true,
        backgroundColor: bgColor,
        pixelRatio: 1,
        filter: (node) => {
          if (node instanceof HTMLElement && node.dataset.excludeCapture === "true") {
            return false;
          }
          return true;
        },
      });

      const croppedDataUrl = await new Promise<string>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const outW = Math.min(vw, img.naturalWidth || vw);
          const outH = Math.min(vh, img.naturalHeight || vh);
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(fullDataUrl);
            return;
          }
          // Paint matching sky gradient fallback behind cropped area
          const grad = ctx.createLinearGradient(0, 0, 0, outH);
          grad.addColorStop(0, getComputedStyle(document.documentElement).getPropertyValue("--sky-top").trim() || bgColor);
          grad.addColorStop(0.5, getComputedStyle(document.documentElement).getPropertyValue("--sky-mid").trim() || bgColor);
          grad.addColorStop(1, getComputedStyle(document.documentElement).getPropertyValue("--sky-bot").trim() || bgColor);
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, outW, outH);

          const maxSy = Math.max(0, img.naturalHeight - outH);
          const cropY = Math.min(sy, maxSy);
          ctx.drawImage(img, 0, cropY, outW, outH, 0, 0, outW, outH);
          resolve(canvas.toDataURL("image/png"));
        };
        img.onerror = () => resolve(fullDataUrl);
        img.src = fullDataUrl;
      });

      setCapturedScreenshot(croppedDataUrl);
    } catch (err) {
      console.error("Screenshot capture failed:", err);
      const fallback = document.createElement("canvas");
      fallback.width = 1000;
      fallback.height = 560;
      const ctx = fallback.getContext("2d");
      if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, 0, 560);
        grad.addColorStop(0, "#FDF4E8");
        grad.addColorStop(0.55, "#DB8A80");
        grad.addColorStop(1, "#181830");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1000, 560);
        ctx.fillStyle = "#261814";
        ctx.font = "600 28px Georgia, serif";
        ctx.fillText("LedgerPulse — Snapshot", 48, 76);
        ctx.font = "18px sans-serif";
        ctx.fillText(`Subtotal: ${formatMoney(summary.subtotal)}`, 48, 140);
        ctx.fillText(`True item sum: ${formatMoney(summary.trueSubtotal)}`, 48, 175);
        ctx.fillText(`GST (10%): ${formatMoney(summary.taxAmount)}`, 48, 210);
        ctx.fillText(`Grand total: ${formatMoney(summary.grandTotal)}`, 48, 245);
        ctx.fillText(
          `Remaining: ${formatMoney(summary.remaining, summary.currencySymbolForRemaining)}`,
          48,
          280
        );
        ctx.fillText(`Budget used: ${summary.displayBudgetUsedPct}%`, 48, 315);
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

    if (!res.ok) throw new Error("Failed to send bug report");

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
              if (secs <= 0) triggerReload();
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
      <div className="flex min-h-screen items-center justify-center bg-[#FDF4E8]">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#CC5838] border-t-transparent" />
      </div>
    );
  }

  const subtotalMismatch = summary.subtotal !== summary.trueSubtotal;
  const gaugeRadius = 48;
  const gaugeCirc = 2 * Math.PI * gaugeRadius;
  const gaugeClamped = Math.min(100, Math.max(0, summary.displayBudgetUsedPct));
  const gaugeOffset = gaugeCirc * (1 - gaugeClamped / 100);

  const PhaseIcon =
    scrollState.phase === "golden"
      ? Sunrise
      : scrollState.phase === "sunset"
        ? Sun
        : scrollState.phase === "twilight"
          ? Sunset
          : Moon;

  return (
    <div ref={captureRootRef} className="relative min-h-screen">
      {/* Real-Time Interactive Mathematical 3D WebGL Sunset -> Midnight World */}
      <Live3DScene
        scrollProgress={scrollState.progress}
        starOpacity={scrollState.starOpacity}
        categoryShares={summary.categoryTotals.map((c) => c.sharePct / 100)}
      />

      {/* Scroll-Reactive Sticky Navbar */}
      <header className="sun-nav-bar sticky top-0 z-30">
        {/* Ultra-thin scroll progress hairline */}
        <div
          className="h-[2px] w-full transition-all duration-75"
          style={{ backgroundColor: "var(--sun-track)" }}
        >
          <div
            className="h-full"
            style={{
              width: `${Math.round(scrollState.progress * 100)}%`,
              background: "var(--sun-accent)",
            }}
          />
        </div>

        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          {/* Brand */}
          <button
            type="button"
            onClick={() => {
              setActiveTab("overview");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="focus-ring flex items-center gap-2.5 rounded-full pr-2"
          >
            <img
              src="/logo.png"
              alt="LedgerPulse logo"
              className="h-9 w-9 shrink-0 object-contain drop-shadow-sm"
            />
            <span
              className="font-display text-lg font-semibold tracking-tight"
              style={{ color: "var(--sun-text)" }}
            >
              LedgerPulse
            </span>
          </button>

          {/* Center Nav Pill */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 rounded-full p-1 sm:flex"
            style={{
              backgroundColor: "var(--sun-card)",
              border: "1px solid var(--sun-border)",
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              className="focus-ring rounded-full px-4 py-1.5 text-xs font-semibold transition-all"
              style={{
                backgroundColor:
                  activeTab === "overview" ? "var(--sun-accent)" : "transparent",
                color:
                  activeTab === "overview"
                    ? "var(--sun-accent-text)"
                    : "var(--sun-muted)",
              }}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className="focus-ring inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all"
              style={{
                backgroundColor:
                  activeTab === "history" ? "var(--sun-accent)" : "transparent",
                color:
                  activeTab === "history"
                    ? "var(--sun-accent-text)"
                    : "var(--sun-muted)",
              }}
            >
              Fix History
              {history.length > 0 && (
                <span className="rounded-full bg-black/15 px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
                  {history.length}
                </span>
              )}
            </button>
          </nav>

          {/* Right Controls: Live Sky Phase + Bug Lab + Add */}
          <div className="flex items-center gap-2">
            <span
              className="hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold md:inline-flex"
              style={{
                backgroundColor: "var(--sun-card)",
                border: "1px solid var(--sun-border)",
                color: "var(--sun-muted)",
              }}
              title="Scroll down to transition from Golden Hour to Midnight"
            >
              <PhaseIcon
                className="h-3.5 w-3.5"
                style={{ color: "var(--sun-accent)" }}
                aria-hidden="true"
              />
              {scrollState.phaseLabel}
            </span>

            <BugLabPopover
              bugFlags={bugFlags}
              onToggleBug={handleToggleBug}
              onResetDemo={handleResetDemo}
              isDark={scrollState.isDark}
            />

            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="focus-ring sun-accent-btn inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Add</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Foreground */}
      <main className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Mobile Tab Switch */}
        <div
          className="mt-5 flex rounded-full p-1 sm:hidden"
          style={{
            backgroundColor: "var(--sun-card)",
            border: "1px solid var(--sun-border)",
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className="focus-ring flex-1 rounded-full py-2 text-xs font-semibold"
            style={{
              backgroundColor:
                activeTab === "overview" ? "var(--sun-accent)" : "transparent",
              color:
                activeTab === "overview"
                  ? "var(--sun-accent-text)"
                  : "var(--sun-muted)",
            }}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className="focus-ring flex-1 rounded-full py-2 text-xs font-semibold"
            style={{
              backgroundColor:
                activeTab === "history" ? "var(--sun-accent)" : "transparent",
              color:
                activeTab === "history"
                  ? "var(--sun-accent-text)"
                  : "var(--sun-muted)",
            }}
          >
            Fix History ({history.length})
          </button>
        </div>

        {/* Post-Reload Confirmation Banner */}
        {justFixedBanner && (
          <div className="sun-glass mt-6 flex items-start justify-between gap-4 rounded-3xl px-5 py-4 animate-pop-in">
            <div className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#2D7A5E] text-white">
                <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
              </span>
              <div>
                <div
                  className="font-display text-sm font-semibold"
                  style={{ color: "var(--sun-text)" }}
                >
                  Bug fixed &amp; page reloaded — {justFixedBanner.patchedCount}{" "}
                  issue{justFixedBanner.patchedCount > 1 ? "s" : ""} resolved
                </div>
                <p
                  className="mt-0.5 text-xs leading-relaxed"
                  style={{ color: "var(--sun-muted)" }}
                >
                  {justFixedBanner.explanation}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setJustFixedBannerState(null)}
              className="focus-ring rounded-full p-1.5 opacity-70 hover:opacity-100"
              aria-label="Dismiss banner"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {activeTab === "overview" ? (
          <div>
            {/* BAND 1 — GOLDEN HOUR: Scenic Atmospheric Hero */}
            <section className="flex min-h-[76vh] flex-col items-center justify-center py-16 text-center sm:py-24">
              <div
                className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold backdrop-blur-md"
                style={{
                  backgroundColor: "var(--sun-card)",
                  border: "1px solid var(--sun-border)",
                  color: "var(--sun-muted)",
                }}
              >
                {activeBugCount === 0 ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#2D7A5E]" aria-hidden="true" />
                    December 2026 · All calculations verified
                  </>
                ) : (
                  <>
                    <AlertCircle
                      className="h-3.5 w-3.5"
                      style={{ color: "var(--sun-accent)" }}
                      aria-hidden="true"
                    />
                    December 2026 · {activeBugCount} active calculation{" "}
                    {activeBugCount === 1 ? "bug" : "bugs"}
                  </>
                )}
              </div>

              <h1
                className="mt-6 font-display text-5xl font-semibold tracking-tight tabular-nums sm:text-7xl lg:text-[84px] lg:leading-[1.02]"
                style={{ color: "var(--sun-text)" }}
              >
                {formatMoney(summary.grandTotal)}
              </h1>

              <p
                className="mt-3 max-w-xl text-sm font-medium sm:text-base"
                style={{ color: "var(--sun-muted)" }}
              >
                Grand total including {TAX_RATE * 100}% GST across{" "}
                {summary.expenseCount} recorded expenses. Scroll down as the sun sets into your midnight ledger.
              </p>

              {/* Inline Transparent Calculation Pills */}
              <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5 text-xs font-semibold tabular-nums sm:text-[13px]">
                <span
                  className="sun-glass rounded-full px-4 py-2"
                  style={{
                    color: subtotalMismatch ? "#9E241C" : "var(--sun-text)",
                    borderColor: subtotalMismatch
                      ? "rgba(200, 62, 52, 0.5)"
                      : "var(--sun-border)",
                  }}
                >
                  Subtotal: {formatMoney(summary.subtotal)}
                </span>
                <span
                  className="sun-glass rounded-full px-4 py-2"
                  style={{
                    color: bugFlags.invertTaxSign ? "#9E241C" : "var(--sun-text)",
                    borderColor: bugFlags.invertTaxSign
                      ? "rgba(200, 62, 52, 0.5)"
                      : "var(--sun-border)",
                  }}
                >
                  GST ({TAX_RATE * 100}%): {bugFlags.invertTaxSign ? "−" : "+"}
                  {formatMoney(summary.taxAmount)}
                </span>
                <span
                  className="sun-glass rounded-full px-4 py-2"
                  style={{ color: "var(--sun-text)" }}
                >
                  Item Sum: {formatMoney(summary.trueSubtotal)}
                </span>
              </div>

              {/* Hero CTAs */}
              <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleReportBugClick}
                  className="focus-ring sun-accent-btn inline-flex h-12 items-center gap-2 rounded-full px-6 text-sm font-semibold"
                >
                  <PenLine className="h-4 w-4" aria-hidden="true" />
                  Report a bug
                </button>
                <a
                  href="#horizon-overview"
                  className="focus-ring sun-glass inline-flex h-12 items-center gap-2 rounded-full px-6 text-sm font-semibold"
                  style={{ color: "var(--sun-text)" }}
                >
                  Explore dusk ledger
                  <ArrowDown className="h-4 w-4 animate-float-slow" aria-hidden="true" />
                </a>
              </div>
            </section>

            {/* BAND 2 — SUNSET GLOW: Horizon KPI Cards */}
            <section id="horizon-overview" className="py-16 sm:py-24">
              <div className="reveal-card mb-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div
                    className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em]"
                    style={{ color: "var(--sun-accent)" }}
                  >
                    Chapter 01 · Sunset
                  </div>
                  <h2
                    className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl"
                    style={{ color: "var(--sun-text)" }}
                  >
                    Budget at a glance
                  </h2>
                </div>
                <p
                  className="max-w-sm text-sm"
                  style={{ color: "var(--sun-muted)" }}
                >
                  Live calculations synced directly to{" "}
                  <code className="rounded bg-black/10 px-1.5 py-0.5 font-mono text-xs">
                    calc-engine.ts
                  </code>
                  .
                </p>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                {/* Remaining Balance */}
                <Tilt3DCard
                  maxTilt={7}
                  className="reveal-card sun-glass flex flex-col justify-between rounded-[28px] p-7"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-xs font-semibold uppercase tracking-wider"
                      style={{ color: "var(--sun-muted)" }}
                    >
                      Remaining
                    </span>
                    <TrendingUp
                      className="h-4 w-4"
                      style={{ color: "var(--sun-accent)" }}
                      aria-hidden="true"
                    />
                  </div>
                  <div
                    className="mt-8 font-display text-4xl font-semibold tracking-tight tabular-nums"
                    style={{
                      color: bugFlags.wrongCurrencySymbol
                        ? "#C03228"
                        : "var(--sun-text)",
                    }}
                  >
                    {formatMoney(
                      summary.remaining,
                      summary.currencySymbolForRemaining
                    )}
                  </div>
                  <p
                    className="mt-2 text-xs font-medium"
                    style={{ color: "var(--sun-muted)" }}
                  >
                    {bugFlags.wrongCurrencySymbol
                      ? "Currency symbol bug detected ($ instead of ₹)"
                      : summary.remaining < 0
                        ? "Spending exceeded monthly budget"
                        : "Still available inside this month's cap"}
                  </p>
                </Tilt3DCard>

                {/* Monthly Budget */}
                <Tilt3DCard
                  maxTilt={7}
                  className="reveal-card sun-glass flex flex-col justify-between rounded-[28px] p-7"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-xs font-semibold uppercase tracking-wider"
                      style={{ color: "var(--sun-muted)" }}
                    >
                      Monthly Cap
                    </span>
                    <Wallet
                      className="h-4 w-4"
                      style={{ color: "var(--sun-accent)" }}
                      aria-hidden="true"
                    />
                  </div>
                  <div
                    className="mt-8 font-display text-4xl font-semibold tracking-tight tabular-nums"
                    style={{ color: "var(--sun-text)" }}
                  >
                    {formatMoney(MONTHLY_BUDGET)}
                  </div>
                  <p
                    className="mt-2 text-xs font-medium tabular-nums"
                    style={{ color: "var(--sun-muted)" }}
                  >
                    {summary.expenseCount} items · avg {formatMoney(avgExpense)} per entry
                  </p>
                </Tilt3DCard>

                {/* Budget Used Radial Gauge */}
                <Tilt3DCard
                  maxTilt={7}
                  className="reveal-card sun-glass flex items-center justify-between gap-4 rounded-[28px] p-7"
                >
                  <div>
                    <span
                      className="text-xs font-semibold uppercase tracking-wider"
                      style={{ color: "var(--sun-muted)" }}
                    >
                      Budget Used
                    </span>
                    <div
                      className="mt-4 font-display text-4xl font-semibold tracking-tight tabular-nums"
                      style={{
                        color: bugFlags.flipBudgetPercent
                          ? "#C03228"
                          : "var(--sun-text)",
                      }}
                    >
                      {summary.displayBudgetUsedPct}%
                    </div>
                    <p
                      className="mt-1.5 text-xs font-medium"
                      style={{ color: "var(--sun-muted)" }}
                    >
                      {bugFlags.flipBudgetPercent
                        ? "Inverted formula bug active"
                        : summary.topCategory
                          ? `Top: ${summary.topCategory}`
                          : "Healthy pacing"}
                    </p>
                  </div>

                  <div className="relative h-28 w-28 shrink-0">
                    <svg
                      viewBox="0 0 116 116"
                      className="h-full w-full -rotate-90"
                      role="img"
                      aria-label={`Budget used ${summary.displayBudgetUsedPct} percent`}
                    >
                      <circle
                        cx="58"
                        cy="58"
                        r={gaugeRadius}
                        fill="none"
                        stroke="var(--sun-track)"
                        strokeWidth="10"
                      />
                      <circle
                        cx="58"
                        cy="58"
                        r={gaugeRadius}
                        fill="none"
                        stroke="var(--sun-accent)"
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray={gaugeCirc}
                        strokeDashoffset={gaugeOffset}
                        className="transition-all duration-500"
                      />
                    </svg>
                    <div
                      className="pointer-events-none absolute inset-0 flex items-center justify-center font-mono text-xs font-semibold tabular-nums"
                      style={{ color: "var(--sun-muted)" }}
                    >
                      {summary.displayBudgetUsedPct}%
                    </div>
                  </div>
                </Tilt3DCard>
              </div>
            </section>

            {/* LIVE CALCULATION ENGINE & FORMULA INSPECTOR */}
            <section id="logic-engine" className="py-12 sm:py-16">
              <FormulaInspector
                summary={summary}
                bugFlags={bugFlags}
                onReportBug={handleReportBugClick}
              />
            </section>

            {/* BAND 3 — ROSE DUSK: Spending Spectrum */}
            <section className="py-16 sm:py-24">
              <Tilt3DCard
                maxTilt={3.5}
                className="reveal-card sun-glass rounded-[32px] p-7 sm:p-10"
              >
                <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <div
                      className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em]"
                      style={{ color: "var(--sun-accent)" }}
                    >
                      Chapter 02 · Dusk
                    </div>
                    <h2
                      className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl"
                      style={{ color: "var(--sun-text)" }}
                    >
                      Where the money flows
                    </h2>
                  </div>
                  <span
                    className="rounded-full px-3.5 py-1.5 text-xs font-semibold tabular-nums"
                    style={{
                      backgroundColor: "var(--sun-accent-soft)",
                      color: "var(--sun-text)",
                    }}
                  >
                    Line-item sum: {formatMoney(summary.trueSubtotal)}
                  </span>
                </div>

                <CategoryDonutChart
                  categories={summary.categoryTotals}
                  trueSubtotal={summary.trueSubtotal}
                  isDark={scrollState.isDark}
                />
              </Tilt3DCard>
            </section>

            {/* BAND 4 — TWILIGHT: Full Expense Ledger */}
            <section id="ledger" className="py-16 sm:py-24">
              <div className="reveal-card mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <div
                    className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em]"
                    style={{ color: "var(--sun-accent)" }}
                  >
                    Chapter 03 · Twilight
                  </div>
                  <h2
                    className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl"
                    style={{ color: "var(--sun-text)" }}
                  >
                    Your expense ledger
                  </h2>
                </div>

                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                    style={{ color: "var(--sun-muted)" }}
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search ledger..."
                    aria-label="Search expenses"
                    className="focus-ring h-10 w-full rounded-full pl-9 pr-4 text-xs font-medium backdrop-blur-md sm:w-60"
                    style={{
                      backgroundColor: "var(--sun-input)",
                      border: "1px solid var(--sun-border)",
                      color: "var(--sun-text)",
                    }}
                  />
                </div>
              </div>

              <div className="reveal-card sun-glass overflow-hidden rounded-[32px]">
                {/* Category Filter Pills */}
                <div
                  className="flex gap-1.5 overflow-x-auto border-b px-5 py-3.5 sm:px-7"
                  style={{ borderColor: "var(--sun-divider)" }}
                >
                  {(["All", ...ALL_CATEGORIES] as const).map((cat) => {
                    const active = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className="focus-ring whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all"
                        style={{
                          backgroundColor: active
                            ? "var(--sun-accent)"
                            : "transparent",
                          color: active
                            ? "var(--sun-accent-text)"
                            : "var(--sun-muted)",
                          border: active
                            ? "1px solid transparent"
                            : "1px solid var(--sun-border)",
                        }}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                {/* Rows */}
                <div
                  className="divide-y px-3 py-1 sm:px-5"
                  style={{ borderColor: "var(--sun-divider)" }}
                >
                  {filteredExpenses.length === 0 ? (
                    <div
                      className="py-16 text-center text-sm"
                      style={{ color: "var(--sun-muted)" }}
                    >
                      No expenses match your filter.
                    </div>
                  ) : (
                    filteredExpenses.map((exp) => {
                      const isFoodBug =
                        bugFlags.doubleCountFood && exp.category === "Food";
                      return (
                        <div
                          key={exp.id}
                          className="group flex items-center justify-between gap-4 rounded-2xl px-3 py-4 transition-colors hover:bg-black/[0.04]"
                          style={{ borderColor: "var(--sun-divider)" }}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3.5">
                            <CategoryIcon
                              category={exp.category}
                              isDark={scrollState.isDark}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className="truncate text-sm font-semibold"
                                  style={{ color: "var(--sun-text)" }}
                                >
                                  {exp.title}
                                </span>
                                {isFoodBug && (
                                  <span
                                    className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                                    style={{
                                      backgroundColor: "var(--sun-accent-soft)",
                                      color: "var(--sun-accent)",
                                    }}
                                  >
                                    2× counted
                                  </span>
                                )}
                              </div>
                              <div
                                className="mt-0.5 text-xs"
                                style={{ color: "var(--sun-muted)" }}
                              >
                                {exp.category} ·{" "}
                                <span className="tabular-nums">{exp.date}</span>
                                {exp.note ? (
                                  <span className="hidden sm:inline">
                                    {" "}
                                    · {exp.note}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <span
                              className="font-display text-base font-semibold tabular-nums"
                              style={{ color: "var(--sun-text)" }}
                            >
                              {formatMoney(exp.amount)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteExpense(exp.id)}
                              className="focus-ring flex h-8 w-8 items-center justify-center rounded-full opacity-60 transition hover:bg-rose-500/15 hover:text-rose-400 group-hover:opacity-100 sm:opacity-0 sm:focus-visible:opacity-100"
                              style={{ color: "var(--sun-muted)" }}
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
            </section>

            {/* BAND 5 — MIDNIGHT STARLIGHT: Self-Healing Finale */}
            <section className="pb-32 pt-16 sm:pt-24">
              <div className="reveal-card sun-glass rounded-[36px] p-8 text-center sm:p-14">
                <div
                  className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em]"
                  style={{ color: "var(--sun-accent)" }}
                >
                  Chapter 04 · Midnight
                </div>
                <h2
                  className="mx-auto mt-3 max-w-2xl font-display text-3xl font-semibold tracking-tight sm:text-5xl"
                  style={{ color: "var(--sun-text)" }}
                >
                  Spot a bug in the dark? Watch it heal itself.
                </h2>
                <p
                  className="mx-auto mt-4 max-w-xl text-sm leading-relaxed sm:text-base"
                  style={{ color: "var(--sun-muted)" }}
                >
                  Every screenshot you mark flows straight to the server agent, patches the calculation engine, and reloads the page clean.
                </p>

                <div className="mt-10 grid grid-cols-1 gap-4 text-left sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      num: "01",
                      title: "Report",
                      desc: "Take a live screenshot at any scroll depth.",
                    },
                    {
                      num: "02",
                      title: "Mark",
                      desc: "Draw directly over the broken number or label.",
                    },
                    {
                      num: "03",
                      title: "Watch",
                      desc: "Track waiting → working → fixed live with diff.",
                    },
                    {
                      num: "04",
                      title: "Reload",
                      desc: "Auto-reloads once verified so the bug is gone.",
                    },
                  ].map((s) => (
                    <Tilt3DCard
                      key={s.num}
                      maxTilt={8}
                      className="rounded-3xl border p-5"
                      baseStyle={{
                        borderColor: "var(--sun-border)",
                        backgroundColor: "rgba(255,255,255,0.03)",
                      }}
                    >
                      <span
                        className="font-mono text-xs font-bold"
                        style={{ color: "var(--sun-accent)" }}
                      >
                        {s.num}
                      </span>
                      <div
                        className="mt-3 font-display text-lg font-semibold"
                        style={{ color: "var(--sun-text)" }}
                      >
                        {s.title}
                      </div>
                      <p
                        className="mt-1 text-xs leading-relaxed"
                        style={{ color: "var(--sun-muted)" }}
                      >
                        {s.desc}
                      </p>
                    </Tilt3DCard>
                  ))}
                </div>

                <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleReportBugClick}
                    className="focus-ring sun-accent-btn inline-flex h-12 items-center gap-2 rounded-full px-7 text-sm font-semibold"
                  >
                    <PenLine className="h-4 w-4" aria-hidden="true" />
                    Capture &amp; report now
                  </button>
                  <button
                    type="button"
                    onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                    className="focus-ring inline-flex h-12 items-center rounded-full px-6 text-sm font-semibold transition hover:opacity-80"
                    style={{
                      border: "1px solid var(--sun-border)",
                      color: "var(--sun-text)",
                    }}
                  >
                    Back to Golden Hour
                  </button>
                </div>
              </div>
            </section>
          </div>
        ) : (
          /* Fix History Page */
          <section className="min-h-[80vh] py-12 animate-pop-in">
            <div className="mb-8">
              <div
                className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em]"
                style={{ color: "var(--sun-accent)" }}
              >
                Audit Log
              </div>
              <h1
                className="mt-2 font-display text-4xl font-semibold tracking-tight"
                style={{ color: "var(--sun-text)" }}
              >
                Fix history
              </h1>
              <p
                className="mt-2 text-sm"
                style={{ color: "var(--sun-muted)" }}
              >
                Every annotated bug report sent to the agent, with screenshots, explanations, and diffs.
              </p>
            </div>

            {history.length === 0 ? (
              <div className="sun-glass rounded-[32px] px-6 py-20 text-center">
                <div
                  className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
                  style={{
                    backgroundColor: "var(--sun-accent-soft)",
                    color: "var(--sun-accent)",
                  }}
                >
                  <PenLine className="h-5 w-5" aria-hidden="true" />
                </div>
                <div
                  className="mt-4 font-display text-xl font-semibold"
                  style={{ color: "var(--sun-text)" }}
                >
                  No reports yet
                </div>
                <p
                  className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed"
                  style={{ color: "var(--sun-muted)" }}
                >
                  Switch to Overview and click{" "}
                  <strong style={{ color: "var(--sun-text)" }}>
                    Report a bug
                  </strong>{" "}
                  to capture a screenshot and run your first self-healing fix.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("overview")}
                  className="focus-ring sun-accent-btn mt-5 inline-flex h-10 items-center rounded-full px-5 text-xs font-semibold"
                >
                  Back to Overview
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {history.map((entry) => (
                  <article
                    key={entry.id}
                    className="sun-glass overflow-hidden rounded-[28px] p-6"
                  >
                    <div className="flex flex-col gap-5 sm:flex-row">
                      {entry.screenshotThumbnail && (
                        <div className="aspect-video w-full shrink-0 overflow-hidden rounded-2xl border border-black/10 sm:w-64">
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
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              entry.status === "fixed"
                                ? "bg-[#2D7A5E]/15 text-[#2D7A5E]"
                                : "bg-rose-500/15 text-rose-500"
                            }`}
                          >
                            {entry.status === "fixed" ? "Fixed" : "Not fixed"}
                          </span>
                          <span
                            className="font-mono"
                            style={{ color: "var(--sun-muted)" }}
                          >
                            #{entry.id}
                          </span>
                          <span style={{ color: "var(--sun-muted)" }}>
                            · {entry.timestamp}
                          </span>
                        </div>

                        <p
                          className="mt-2.5 font-display text-base font-semibold"
                          style={{ color: "var(--sun-text)" }}
                        >
                          &ldquo;{entry.note}&rdquo;
                        </p>
                        <p
                          className="mt-1 text-xs leading-relaxed"
                          style={{ color: "var(--sun-muted)" }}
                        >
                          {entry.explanation}
                        </p>

                        {entry.diff && (
                          <pre className="mt-3.5 overflow-x-auto rounded-2xl bg-[#110F18] p-3.5 font-mono text-[11px] leading-relaxed text-slate-300">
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#191220]/55 p-4 backdrop-blur-md"
        >
          <form
            onSubmit={handleAddExpense}
            className="w-full max-w-md rounded-[28px] border border-[#E8C8B4]/60 bg-[#FFF9F4] p-6 text-[#261814] shadow-2xl animate-pop-in"
          >
            <div className="mb-5 flex items-center justify-between">
              <h3
                id="add-expense-title"
                className="font-display text-lg font-semibold"
              >
                Add expense
              </h3>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="focus-ring flex h-8 w-8 items-center justify-center rounded-full bg-[#F5E4D6] text-[#6C4C3E] hover:bg-[#ECD3BF]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="exp-title"
                  className="mb-1.5 block text-xs font-semibold text-[#5C3D31]"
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
                  placeholder="e.g. Sunset cafe dinner"
                  className="focus-ring h-11 w-full rounded-2xl border border-[#DFC3B0] bg-white px-4 text-sm text-[#261814] placeholder:text-[#A38172] focus:border-[#CC5838]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="exp-amount"
                    className="mb-1.5 block text-xs font-semibold text-[#5C3D31]"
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
                    className="focus-ring h-11 w-full rounded-2xl border border-[#DFC3B0] bg-white px-4 text-sm font-semibold tabular-nums focus:border-[#CC5838]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="exp-category"
                    className="mb-1.5 block text-xs font-semibold text-[#5C3D31]"
                  >
                    Category
                  </label>
                  <select
                    id="exp-category"
                    value={newCategory}
                    onChange={(e) =>
                      setNewCategory(e.target.value as ExpenseCategory)
                    }
                    className="focus-ring h-11 w-full rounded-2xl border border-[#DFC3B0] bg-white px-3.5 text-sm font-medium focus:border-[#CC5838]"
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
                  className="mb-1.5 block text-xs font-semibold text-[#5C3D31]"
                >
                  Date
                </label>
                <input
                  id="exp-date"
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="focus-ring h-11 w-full rounded-2xl border border-[#DFC3B0] bg-white px-4 text-sm tabular-nums focus:border-[#CC5838]"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="focus-ring h-10 rounded-full border border-[#DFC3B0] px-5 text-xs font-semibold text-[#5C3D31] transition hover:bg-[#F5E4D6]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="focus-ring h-10 rounded-full bg-[#CC5838] px-5 text-xs font-semibold text-white transition hover:bg-[#B84C2F]"
              >
                Save expense
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Floating Scroll-Reactive "Report a bug" Pill */}
      {!activeJob && !capturedScreenshot && (
        <button
          data-exclude-capture="true"
          type="button"
          onClick={handleReportBugClick}
          disabled={isCapturing}
          className="focus-ring sun-accent-btn fixed bottom-5 right-5 z-40 inline-flex h-12 items-center gap-2.5 rounded-full px-5 text-[13px] font-semibold disabled:opacity-70"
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
