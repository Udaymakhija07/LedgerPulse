import {
  BugDefinition,
  BugFlagKey,
  BugFlags,
  CalculatedSummary,
  CategorySummary,
  Expense,
  ExpenseCategory,
} from "./types";
import { MONTHLY_BUDGET, TAX_RATE } from "./data";

export const BUG_CATALOG: BugDefinition[] = [
  {
    key: "doubleCountFood",
    title: "Food category double-counted",
    symptom:
      "Subtotal is higher than the sum of listed expenses because Food items are added twice.",
    file: "src/lib/calc-engine.ts",
    badCode: `const subtotal = expenses.reduce((sum, item) => {
  return sum + item.amount + (item.category === "Food" ? item.amount : 0);
}, 0);`,
    goodCode: `const subtotal = expenses.reduce((sum, item) => {
  return sum + item.amount;
}, 0);`,
    explanation:
      "Removed the duplicate addition for Food category items in calculateSummary(). Previously every Food expense was added twice to the subtotal, inflating both the Grand Total and Budget Used %.",
    keywords: [
      "double",
      "twice",
      "food",
      "subtotal",
      "grand total",
      "total",
      "too high",
      "higher",
      "extra",
      "math",
      "sum",
      "calculation",
      "mismatch",
      "incorrect",
      "zyada",
      "duguna",
      "hisab",
      "galat",
    ],
  },
  {
    key: "invertTaxSign",
    title: "Tax / GST subtracted instead of added",
    symptom:
      "Grand Total is smaller than Subtotal because the 10% tax is subtracted instead of added.",
    file: "src/lib/calc-engine.ts",
    badCode: `const grandTotal = subtotal - taxAmount;`,
    goodCode: `const grandTotal = subtotal + taxAmount;`,
    explanation:
      "Fixed the sign operator in calculateSummary() so the 10% GST/tax amount is added to the subtotal instead of subtracted when computing Grand Total.",
    keywords: [
      "tax",
      "gst",
      "subtract",
      "subtracted",
      "minus",
      "negative",
      "lower",
      "less",
      "kam",
      "ghata",
    ],
  },
  {
    key: "wrongCurrencySymbol",
    title: "Wrong currency symbol on Remaining Balance",
    symptom:
      "The Remaining Balance card displays '$' instead of '₹', mismatching the rest of the dashboard.",
    file: "src/lib/calc-engine.ts",
    badCode: `const currencySymbolForRemaining = "$";`,
    goodCode: `const currencySymbolForRemaining = "₹";`,
    explanation:
      "Corrected the currency symbol token for the Remaining Balance KPI card from '$' to '₹' so it matches all other monetary figures on the page.",
    keywords: [
      "currency",
      "symbol",
      "dollar",
      "usd",
      "rupee",
      "inr",
      "$",
      "₹",
      "unit",
    ],
  },
  {
    key: "flipBudgetPercent",
    title: "Inverted Budget Used percentage",
    symptom:
      "The Budget Used progress bar shows the remaining percentage (100 - used%) instead of actual usage.",
    file: "src/lib/calc-engine.ts",
    badCode: `const displayBudgetUsedPct = Math.max(0, 100 - budgetUsedPct);`,
    goodCode: `const displayBudgetUsedPct = budgetUsedPct;`,
    explanation:
      "Fixed the Budget Used calculation to display actual spend percentage (grandTotal / MONTHLY_BUDGET * 100) rather than its complement (100 - usedPct).",
    keywords: [
      "percent",
      "percentage",
      "%",
      "gauge",
      "ring",
      "progress",
      "bar",
      "invert",
      "inverted",
      "reverse",
      "flip",
      "flipped",
      "ulta",
    ],
  },
];

export const ALL_CATEGORIES: ExpenseCategory[] = [
  "Food",
  "Travel",
  "Utilities",
  "Shopping",
  "Subscriptions",
];

/**
 * Core calculation function used by the Expense Tracker UI.
 * Any active flag in `bugFlags` introduces a real, visible calculation defect
 * that the AI Bug-Fixing Agent can inspect and patch.
 */
export function calculateSummary(
  expenses: Expense[],
  bugFlags: BugFlags,
  budget: number = MONTHLY_BUDGET
): CalculatedSummary {
  const trueSubtotal = expenses.reduce((sum, item) => sum + item.amount, 0);

  // [BUG HOOK: doubleCountFood]
  const subtotal = expenses.reduce((sum, item) => {
    const foodBonus =
      bugFlags.doubleCountFood && item.category === "Food" ? item.amount : 0;
    return sum + item.amount + foodBonus;
  }, 0);

  const taxAmount = Math.round(subtotal * TAX_RATE);

  // [BUG HOOK: invertTaxSign]
  const grandTotal = bugFlags.invertTaxSign
    ? subtotal - taxAmount
    : subtotal + taxAmount;

  const remaining = budget - grandTotal;
  const rawPct = budget > 0 ? Math.round((grandTotal / budget) * 100) : 0;
  const budgetUsedPct = Math.max(0, rawPct);

  // [BUG HOOK: flipBudgetPercent]
  const displayBudgetUsedPct = bugFlags.flipBudgetPercent
    ? Math.max(0, 100 - budgetUsedPct)
    : budgetUsedPct;

  // [BUG HOOK: wrongCurrencySymbol]
  const currencySymbolForRemaining: "₹" | "$" = bugFlags.wrongCurrencySymbol
    ? "$"
    : "₹";

  const totalsMap = new Map<ExpenseCategory, { total: number; count: number }>();
  for (const cat of ALL_CATEGORIES) {
    totalsMap.set(cat, { total: 0, count: 0 });
  }
  for (const exp of expenses) {
    const prev = totalsMap.get(exp.category) ?? { total: 0, count: 0 };
    totalsMap.set(exp.category, {
      total: prev.total + exp.amount,
      count: prev.count + 1,
    });
  }

  const categoryTotals: CategorySummary[] = ALL_CATEGORIES.map((category) => {
    const entry = totalsMap.get(category) ?? { total: 0, count: 0 };
    return {
      category,
      total: entry.total,
      count: entry.count,
      sharePct:
        trueSubtotal > 0 ? Math.round((entry.total / trueSubtotal) * 100) : 0,
    };
  }).sort((a, b) => b.total - a.total);

  const topCategory =
    categoryTotals.length > 0 && categoryTotals[0].total > 0
      ? categoryTotals[0].category
      : null;

  return {
    subtotal,
    trueSubtotal,
    taxAmount,
    grandTotal,
    remaining,
    budgetUsedPct,
    displayBudgetUsedPct,
    currencySymbolForRemaining,
    categoryTotals,
    topCategory,
    expenseCount: expenses.length,
  };
}

export function formatMoney(amount: number, symbol: "₹" | "$" = "₹"): string {
  const abs = Math.abs(Math.round(amount));
  const formatted =
    symbol === "₹" ? abs.toLocaleString("en-IN") : abs.toLocaleString("en-US");
  return amount < 0 ? `-${symbol}${formatted}` : `${symbol}${formatted}`;
}

export function buildUnifiedDiff(keys: BugFlagKey[]): string {
  const defs = BUG_CATALOG.filter((b) => keys.includes(b.key));
  if (defs.length === 0) return "";
  const chunks = defs.map((def) => {
    const removed = def.badCode
      .split("\n")
      .map((l) => `- ${l}`)
      .join("\n");
    const added = def.goodCode
      .split("\n")
      .map((l) => `+ ${l}`)
      .join("\n");
    return `@@ ${def.title} @@\n${removed}\n${added}`;
  });
  return `--- a/src/lib/calc-engine.ts\n+++ b/src/lib/calc-engine.ts\n${chunks.join("\n\n")}`;
}

/**
 * Generates a readable snapshot of the live calculation code reflecting
 * the currently active bug flags, so the AI Agent (Gemini or local) sees
 * the exact buggy lines.
 */
export function getLiveSourceSnapshot(bugFlags: BugFlags): string {
  return `// src/lib/calc-engine.ts (live active snapshot)
export function calculateSummary(expenses, budget = ${MONTHLY_BUDGET}) {
  ${
    bugFlags.doubleCountFood
      ? `// Active implementation:\n  const subtotal = expenses.reduce((sum, item) => sum + item.amount + (item.category === "Food" ? item.amount : 0), 0);`
      : `const subtotal = expenses.reduce((sum, item) => sum + item.amount, 0);`
  }

  const taxAmount = Math.round(subtotal * ${TAX_RATE});
  ${
    bugFlags.invertTaxSign
      ? `const grandTotal = subtotal - taxAmount; // <-- subtracted!`
      : `const grandTotal = subtotal + taxAmount;`
  }

  const remaining = budget - grandTotal;
  const budgetUsedPct = Math.max(0, Math.round((grandTotal / budget) * 100));
  ${
    bugFlags.flipBudgetPercent
      ? `const displayBudgetUsedPct = Math.max(0, 100 - budgetUsedPct);`
      : `const displayBudgetUsedPct = budgetUsedPct;`
  }
  ${
    bugFlags.wrongCurrencySymbol
      ? `const currencySymbolForRemaining = "$";`
      : `const currencySymbolForRemaining = "₹";`
  }
  return { subtotal, taxAmount, grandTotal, remaining, displayBudgetUsedPct, currencySymbolForRemaining };
}`;
}
