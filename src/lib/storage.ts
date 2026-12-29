import { BugFlags, BugHistoryEntry, Expense } from "./types";
import { DEFAULT_BUG_FLAGS, INITIAL_EXPENSES } from "./data";

export const STORAGE_KEYS = {
  expenses: "ledgerpulse_expenses_v1",
  bugFlags: "ledgerpulse_bug_flags_v1",
  history: "ledgerpulse_bug_history_v1",
  justFixedToast: "ledgerpulse_just_fixed_toast_v1",
};

export function loadExpenses(): Expense[] {
  if (typeof window === "undefined") return INITIAL_EXPENSES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.expenses);
    if (!raw) return INITIAL_EXPENSES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : INITIAL_EXPENSES;
  } catch {
    return INITIAL_EXPENSES;
  }
}

export function saveExpenses(expenses: Expense[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.expenses, JSON.stringify(expenses));
  } catch {
    // ignore quota errors
  }
}

export function loadBugFlags(): BugFlags {
  if (typeof window === "undefined") return DEFAULT_BUG_FLAGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.bugFlags);
    if (!raw) return DEFAULT_BUG_FLAGS;
    const parsed = JSON.parse(raw) as Partial<BugFlags>;
    return {
      doubleCountFood: Boolean(parsed.doubleCountFood),
      invertTaxSign: Boolean(parsed.invertTaxSign),
      wrongCurrencySymbol: Boolean(parsed.wrongCurrencySymbol),
      flipBudgetPercent: Boolean(parsed.flipBudgetPercent),
    };
  } catch {
    return DEFAULT_BUG_FLAGS;
  }
}

export function saveBugFlags(flags: BugFlags): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.bugFlags, JSON.stringify(flags));
  } catch {
    // ignore quota errors
  }
}

export function loadBugHistory(): BugHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.history);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBugHistory(entries: BugHistoryEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    // Keep last 12 entries to stay safely within localStorage quota
    window.localStorage.setItem(
      STORAGE_KEYS.history,
      JSON.stringify(entries.slice(0, 12))
    );
  } catch {
    // ignore quota errors
  }
}

export function setJustFixedBanner(payload: {
  explanation: string;
  patchedCount: number;
  agentMode: string;
}): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      STORAGE_KEYS.justFixedToast,
      JSON.stringify(payload)
    );
  } catch {
    // ignore
  }
}

export function consumeJustFixedBanner(): {
  explanation: string;
  patchedCount: number;
  agentMode: string;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEYS.justFixedToast);
    if (!raw) return null;
    window.sessionStorage.removeItem(STORAGE_KEYS.justFixedToast);
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
