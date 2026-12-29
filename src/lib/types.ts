export type ExpenseCategory =
  | "Food"
  | "Travel"
  | "Utilities"
  | "Shopping"
  | "Subscriptions";

export interface Expense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  note?: string;
}

export interface BugFlags {
  /** Bug 1: Food expenses are counted twice in the subtotal */
  doubleCountFood: boolean;
  /** Bug 2: Tax/GST (10%) is subtracted instead of added to the grand total */
  invertTaxSign: boolean;
  /** Bug 3: Remaining balance card displays USD ($) instead of INR (₹) */
  wrongCurrencySymbol: boolean;
  /** Bug 4: Budget progress bar computes (100 - usedPct) instead of usedPct */
  flipBudgetPercent: boolean;
}

export type BugFlagKey = keyof BugFlags;

export interface BugDefinition {
  key: BugFlagKey;
  title: string;
  symptom: string;
  file: string;
  badCode: string;
  goodCode: string;
  explanation: string;
  keywords: string[];
}

export interface CategorySummary {
  category: ExpenseCategory;
  total: number;
  count: number;
  sharePct: number;
}

export interface CalculatedSummary {
  subtotal: number;
  trueSubtotal: number;
  taxAmount: number;
  grandTotal: number;
  remaining: number;
  budgetUsedPct: number;
  displayBudgetUsedPct: number;
  currencySymbolForRemaining: "₹" | "$";
  categoryTotals: CategorySummary[];
  topCategory: ExpenseCategory | null;
  expenseCount: number;
}

export type JobStatus = "waiting" | "working" | "fixed" | "not_fixed";

export interface BugJob {
  id: string;
  status: JobStatus;
  createdAt: number;
  updatedAt: number;
  note: string;
  screenshotPreview?: string;
  agentMode: "gemini-vision" | "deterministic-agent";
  stageLog: string[];
  explanation: string | null;
  diff: string | null;
  patchedFlags: BugFlagKey[];
  targetFile: string | null;
}

export interface BugHistoryEntry {
  id: string;
  timestamp: string;
  note: string;
  status: "fixed" | "not_fixed";
  agentMode: "gemini-vision" | "deterministic-agent";
  explanation: string;
  diff: string | null;
  patchedFlags: BugFlagKey[];
  screenshotThumbnail?: string;
}
