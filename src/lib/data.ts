import { Expense, ExpenseCategory, BugFlags } from "./types";

export const MONTHLY_BUDGET = 25000;
export const TAX_RATE = 0.1; // 10% service tax / GST on tracked spending

/**
 * Soft UI Evolution — improved-contrast pastel palette for Bento category tiles.
 */
export const CATEGORY_META: Record<
  ExpenseCategory,
  { color: string; bg: string; bar: string; stroke: string; border: string }
> = {
  Food: {
    color: "text-[#9A5410]",
    bg: "bg-[#FFF3E6]",
    bar: "bg-[#F0A054]",
    stroke: "#F0A054",
    border: "border-[#FADBB8]",
  },
  Travel: {
    color: "text-[#1B578F]",
    bg: "bg-[#ECF5FF]",
    bar: "bg-[#5B9FEF]",
    stroke: "#5B9FEF",
    border: "border-[#CBE1FC]",
  },
  Utilities: {
    color: "text-[#0F6954]",
    bg: "bg-[#E9F7F2]",
    bar: "bg-[#38B897]",
    stroke: "#38B897",
    border: "border-[#C2EADA]",
  },
  Shopping: {
    color: "text-[#583D94]",
    bg: "bg-[#F3EEFF]",
    bar: "bg-[#9778E5]",
    stroke: "#9778E5",
    border: "border-[#DDD2FA]",
  },
  Subscriptions: {
    color: "text-[#9E2A44]",
    bg: "bg-[#FFF0F3]",
    bar: "bg-[#EE728E]",
    stroke: "#EE728E",
    border: "border-[#F9CDD7]",
  },
};

export const INITIAL_EXPENSES: Expense[] = [
  {
    id: "exp-1",
    title: "Canteen & Coffee Run",
    category: "Food",
    amount: 1850,
    date: "2026-12-28",
    note: "Weekly campus meals & iced coffee",
  },
  {
    id: "exp-2",
    title: "Metro Smart Card Recharge",
    category: "Travel",
    amount: 1200,
    date: "2026-12-27",
    note: "Monthly commuter pass",
  },
  {
    id: "exp-3",
    title: "Broadband Fiber Bill",
    category: "Utilities",
    amount: 999,
    date: "2026-12-25",
    note: "200 Mbps home connection",
  },
  {
    id: "exp-4",
    title: "Grocery & Fresh Produce",
    category: "Food",
    amount: 2400,
    date: "2026-12-23",
    note: "Supermarket essentials",
  },
  {
    id: "exp-5",
    title: "Mechanical Keyboard Keycaps",
    category: "Shopping",
    amount: 2150,
    date: "2026-12-21",
    note: "PBT desk upgrade",
  },
  {
    id: "exp-6",
    title: "Cloud & Music Bundle",
    category: "Subscriptions",
    amount: 649,
    date: "2026-12-19",
    note: "Monthly auto-debit",
  },
  {
    id: "exp-7",
    title: "Electricity Bill",
    category: "Utilities",
    amount: 1680,
    date: "2026-12-16",
    note: "Winter billing cycle",
  },
  {
    id: "exp-8",
    title: "Airport Cab Share",
    category: "Travel",
    amount: 860,
    date: "2026-12-12",
    note: "Split 2 ways",
  },
];

/**
 * Default bug state on first visit so evaluators immediately have a real,
 * mathematically visible bug to report & watch the agent heal.
 */
export const DEFAULT_BUG_FLAGS: BugFlags = {
  doubleCountFood: true,
  invertTaxSign: false,
  wrongCurrencySymbol: false,
  flipBudgetPercent: false,
};

export const CLEAN_BUG_FLAGS: BugFlags = {
  doubleCountFood: false,
  invertTaxSign: false,
  wrongCurrencySymbol: false,
  flipBudgetPercent: false,
};
