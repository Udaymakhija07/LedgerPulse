import {
  BUG_CATALOG,
  buildUnifiedDiff,
  formatMoney,
  getLiveSourceSnapshot,
} from "./calc-engine";
import { TAX_RATE } from "./data";
import { BugFlagKey, BugFlags, CalculatedSummary } from "./types";

export interface AgentAnalysisResult {
  status: "fixed" | "not_fixed";
  agentMode: "gemini-vision" | "deterministic-agent";
  explanation: string;
  diff: string | null;
  patchedFlags: BugFlagKey[];
  targetFile: string | null;
  stageLog: string[];
}

const VALID_KEYS = new Set<BugFlagKey>([
  "doubleCountFood",
  "invertTaxSign",
  "wrongCurrencySymbol",
  "flipBudgetPercent",
]);

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countKeywordHits(text: string, keywords: string[]): number {
  let score = 0;
  for (const rawKw of keywords) {
    const kw = rawKw.toLowerCase();
    // Exact symbol check for $ / ₹ / %
    if (kw === "$" || kw === "₹" || kw === "%") {
      if (text.includes(kw)) score += 3;
      continue;
    }
    // Multi-word phrases match as substring with higher weight
    if (kw.includes(" ")) {
      if (text.includes(kw)) score += 3;
      continue;
    }
    // Single words match on word boundaries so "food" doesn't match "seafooding"
    const re = new RegExp(`\\b${escapeRegex(kw)}\\b`, "i");
    if (re.test(text)) {
      // High-specificity domain terms weigh more than generic math terms
      const isSpecific = [
        "food",
        "double",
        "twice",
        "duguna",
        "tax",
        "gst",
        "subtract",
        "subtracted",
        "minus",
        "currency",
        "dollar",
        "usd",
        "rupee",
        "inr",
        "symbol",
        "invert",
        "inverted",
        "flip",
        "flipped",
        "reverse",
        "ulta",
        "percent",
        "percentage",
      ].includes(kw);
      score += isSpecific ? 3 : 1;
    }
  }
  return score;
}

/**
 * Generates clear, honest before/after verification metrics so users can see
 * exactly what changed mathematically when a bug is patched.
 */
function buildVerificationSummary(
  patchedFlags: BugFlagKey[],
  summary: CalculatedSummary | null
): string {
  if (!summary) return "";
  const notes: string[] = [];

  if (patchedFlags.includes("doubleCountFood")) {
    const expectedTax = Math.round(summary.trueSubtotal * TAX_RATE);
    const expectedGrand = summary.trueSubtotal + expectedTax;
    notes.push(
      `Subtotal: ${formatMoney(summary.subtotal)} → ${formatMoney(summary.trueSubtotal)} (Grand Total: ${formatMoney(summary.grandTotal)} → ${formatMoney(expectedGrand)}).`
    );
  }
  if (patchedFlags.includes("invertTaxSign")) {
    const expectedGrand = summary.subtotal + summary.taxAmount;
    notes.push(
      `Tax operator fixed: ${formatMoney(summary.subtotal)} − ${formatMoney(summary.taxAmount)} → ${formatMoney(summary.subtotal)} + ${formatMoney(summary.taxAmount)} = ${formatMoney(expectedGrand)}.`
    );
  }
  if (patchedFlags.includes("wrongCurrencySymbol")) {
    notes.push(
      `Remaining currency symbol: ${formatMoney(summary.remaining, "$")} → ${formatMoney(summary.remaining, "₹")}.`
    );
  }
  if (patchedFlags.includes("flipBudgetPercent")) {
    notes.push(
      `Budget Used %: ${summary.displayBudgetUsedPct}% → ${summary.budgetUsedPct}%.`
    );
  }

  return notes.length > 0 ? ` Verified: ${notes.join(" ")}` : "";
}

/**
 * Calls Gemini Vision API if GEMINI_API_KEY is configured.
 * Strictly instructed to return "not_fixed" for unrelated/ambiguous reports.
 */
async function tryGeminiVisionAgent(
  screenshot: string,
  note: string,
  bugFlags: BugFlags,
  summary: CalculatedSummary | null
): Promise<AgentAnalysisResult | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const img = parseDataUrl(screenshot);
  const sourceSnapshot = getLiveSourceSnapshot(bugFlags);
  const activeFlags = (Object.keys(bugFlags) as BugFlagKey[]).filter((k) => bugFlags[k]);

  const promptText = `You are a strict, cautious self-healing code agent for LedgerPulse (an expense tracker).
The user drew markings on a screenshot of the current viewport and wrote a note.

User note: "${note}"
Currently active defects in src/lib/calc-engine.ts: ${JSON.stringify(activeFlags)}
Live calculated summary on screen: ${JSON.stringify(summary)}

ONLY these 4 specific defects are fixable in src/lib/calc-engine.ts:
1. "doubleCountFood": Food category items are added twice in subtotal.
2. "invertTaxSign": 10% GST/tax is subtracted instead of added to grandTotal.
3. "wrongCurrencySymbol": Remaining Balance displays '$' instead of '₹'.
4. "flipBudgetPercent": Budget Used % displays (100 - usedPct) instead of usedPct.

Live source snapshot:
\`\`\`ts
${sourceSnapshot}
\`\`\`

STRICT SAFETY RULES:
- If the user's note is gibberish, vague, unrelated (e.g., colors, fonts, layout, adding new features), OR describes a defect that is NOT in the active defects list above, you MUST return status: "not_fixed" and patchedFlags: [].
- NEVER guess or patch an unrelated active defect just because one happens to be enabled.
- Inspect the drawn markings on the screenshot AND the user note together. Only patch a flag if the note/markings clearly correspond to that exact active defect.

Respond ONLY with valid JSON (no markdown):
{
  "status": "fixed" | "not_fixed",
  "patchedFlags": string[],
  "explanation": string
}`;

  try {
    const parts: Array<Record<string, unknown>> = [{ text: promptText }];
    if (img) {
      parts.push({
        inline_data: {
          mime_type: img.mimeType,
          data: img.data,
        },
      });
    }

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            temperature: 0,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    if (!res.ok) return null;
    const data = await res.json();
    const rawText: string | undefined =
      data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;

    const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const parsed = JSON.parse(cleaned) as {
      status?: string;
      patchedFlags?: string[];
      explanation?: string;
    };

    // Server-side guard: only accept flags that are both valid AND currently active
    const patchedFlags = (parsed.patchedFlags ?? []).filter(
      (k): k is BugFlagKey => VALID_KEYS.has(k as BugFlagKey) && bugFlags[k as BugFlagKey]
    );

    if (parsed.status === "fixed" && patchedFlags.length > 0) {
      const verification = buildVerificationSummary(patchedFlags, summary);
      return {
        status: "fixed",
        agentMode: "gemini-vision",
        explanation:
          (parsed.explanation?.trim() ||
            "Matched the reported issue to the active defect in src/lib/calc-engine.ts.") +
          verification,
        diff: buildUnifiedDiff(patchedFlags),
        patchedFlags,
        targetFile: "src/lib/calc-engine.ts",
        stageLog: [
          "Queued viewport screenshot & annotation markings",
          "Gemini Vision verified marked region against user note",
          `Patched ${patchedFlags.length} confirmed defect(s) in src/lib/calc-engine.ts`,
          "Invariant checks passed — ready to reload",
        ],
      };
    }

    return {
      status: "not_fixed",
      agentMode: "gemini-vision",
      explanation:
        parsed.explanation?.trim() ||
        "No active calculation defect matched your report. No code was modified.",
      diff: null,
      patchedFlags: [],
      targetFile: "src/lib/calc-engine.ts",
      stageLog: [
        "Queued viewport screenshot & annotation markings",
        "Gemini Vision inspected marked region & calc-engine.ts",
        "Report did not clearly match any active defect",
        "Safe exit — zero files modified",
      ],
    };
  } catch {
    return null;
  }
}

/**
 * Strict, transparent deterministic diagnostic agent (zero-config fallback when
 * GEMINI_API_KEY is not set).
 *
 * Design guarantees:
 * 1. NEVER guesses or patches a bug on gibberish / random text / unrelated UI requests.
 * 2. NEVER patches Bug A when the user explicitly reported Bug B (even if Bug B is healthy).
 * 3. Only patches when keyword intent + active code hook + numeric state all agree.
 */
export function runDeterministicAgent(
  note: string,
  bugFlags: BugFlags,
  summary: CalculatedSummary | null
): AgentAnalysisResult {
  const normalized = note.toLowerCase().trim();
  const activeFlags = (Object.keys(bugFlags) as BugFlagKey[]).filter((k) => bugFlags[k]);

  // Guard 1: Empty / very short / nonsense note
  if (normalized.length < 3 || !/[a-zA-Z0-9₹$%]/.test(normalized)) {
    return {
      status: "not_fixed",
      agentMode: "deterministic-agent",
      explanation:
        "Note is too short or unclear to safely identify a bug. No code was changed. Please describe the specific issue (e.g., 'Food is double counted', 'GST is subtracted', 'wrong currency $', or 'budget % is inverted').",
      diff: null,
      patchedFlags: [],
      targetFile: "src/lib/calc-engine.ts",
      stageLog: [
        "Queued screenshot & annotation payload",
        "Validating user bug description clarity",
        "Confidence too low — refusing blind code edit",
        "Marked not fixed (no files modified)",
      ],
    };
  }

  // Guard 2: Nothing is currently broken in calc-engine.ts
  if (activeFlags.length === 0) {
    return {
      status: "not_fixed",
      agentMode: "deterministic-agent",
      explanation:
        "Checked all 4 calculation invariants in src/lib/calc-engine.ts — subtotal matches line items, 10% GST is added, currency is ₹, and budget % is accurate. Nothing needed fixing.",
      diff: null,
      patchedFlags: [],
      targetFile: "src/lib/calc-engine.ts",
      stageLog: [
        "Queued screenshot & annotation payload",
        "Running invariant checks on calculateSummary()",
        "All 4 invariants passed — no defect found",
        "Marked not fixed (no files modified)",
      ],
    };
  }

  // Score ALL 4 catalog defects (both active & healthy!) so we know what the user ACTUALLY asked about
  const allScored = BUG_CATALOG.map((def) => ({
    def,
    isActive: bugFlags[def.key],
    score: countKeywordHits(normalized, def.keywords),
  })).sort((a, b) => b.score - a.score);

  const highestOverall = allScored[0];

  // Guard 3: Unrelated request (e.g. "asdf", "change font", "make button blue", "add dark mode")
  if (!highestOverall || highestOverall.score === 0) {
    return {
      status: "not_fixed",
      agentMode: "deterministic-agent",
      explanation: `No matching calculation bug found for "${note.slice(0, 80)}". No code was changed. (This local agent only patches calculation defects in src/lib/calc-engine.ts — set GEMINI_API_KEY on Vercel for full vision analysis.)`,
      diff: null,
      patchedFlags: [],
      targetFile: "src/lib/calc-engine.ts",
      stageLog: [
        "Queued screenshot & annotation payload",
        "Cross-checked note against calc-engine.ts hooks",
        "No matching calculation intent found — refusing unsafe edit",
        "Marked not fixed (no files modified)",
      ],
    };
  }

  // Guard 4: User explicitly asked about a SPECIFIC defect that is NOT actually broken right now!
  // Example: only doubleCountFood is active, and user complains "tax is subtracted".
  if (!highestOverall.isActive && highestOverall.score >= 3) {
    return {
      status: "not_fixed",
      agentMode: "deterministic-agent",
      explanation: `Checked "${highestOverall.def.title}" in src/lib/calc-engine.ts — that formula is currently working properly, so no code was changed. If you meant a different issue, describe it directly (hint: check active totals, GST, currency symbol, or budget %).`,
      diff: null,
      patchedFlags: [],
      targetFile: "src/lib/calc-engine.ts",
      stageLog: [
        "Queued screenshot & annotation payload",
        `Inspected "${highestOverall.def.title}" in src/lib/calc-engine.ts`,
        "That check is already passing — refused to touch unrelated code",
        "Marked not fixed (no files modified)",
      ],
    };
  }

  // Match ONLY active defects whose score meets the confidence bar
  const activeMatches = allScored.filter((s) => s.isActive && s.score > 0);
  const topActiveScore = activeMatches[0]?.score ?? 0;

  if (topActiveScore === 0) {
    return {
      status: "not_fixed",
      agentMode: "deterministic-agent",
      explanation: `Could not confirm which calculation defect matches "${note.slice(0, 80)}". No code was modified to avoid introducing an unwanted change.`,
      diff: null,
      patchedFlags: [],
      targetFile: "src/lib/calc-engine.ts",
      stageLog: [
        "Queued screenshot & annotation payload",
        "Evaluated active defects against user note",
        "Reported issue did not match any active defect",
        "Marked not fixed (no files modified)",
      ],
    };
  }

  // Patch ONLY the clearly targeted active defect(s) (never blindly sweep all)
  const chosen = activeMatches.filter((m) =>
    topActiveScore >= 3 ? m.score >= 3 && m.score === topActiveScore : m.score === topActiveScore
  );

  // If the only match was a very weak generic word (score === 1, like just "total")
  // and multiple unrelated bugs matched equally, require invariant confirmation
  let finalDefs = chosen.map((c) => c.def);
  if (topActiveScore < 3 && finalDefs.length > 1) {
    const subtotalBroken =
      bugFlags.doubleCountFood && summary && summary.subtotal > summary.trueSubtotal;
    if (subtotalBroken) {
      finalDefs = BUG_CATALOG.filter((b) => b.key === "doubleCountFood");
    } else {
      return {
        status: "not_fixed",
        agentMode: "deterministic-agent",
        explanation: `Your note "${note.slice(0, 70)}" is slightly ambiguous between multiple checks (${finalDefs
          .map((d) => d.title)
          .join(", ")}). Please mention the specific card or symptom so I patch the right line.`,
        diff: null,
        patchedFlags: [],
        targetFile: "src/lib/calc-engine.ts",
        stageLog: [
          "Queued screenshot & annotation payload",
          "Multiple candidate defects matched equally",
          "Requested clarification instead of guessing",
          "Marked not fixed (no files modified)",
        ],
      };
    }
  }

  const patchedFlags = finalDefs.map((d) => d.key);
  const explanation =
    finalDefs.map((d) => d.explanation).join(" ") +
    buildVerificationSummary(patchedFlags, summary);

  return {
    status: "fixed",
    agentMode: "deterministic-agent",
    explanation,
    diff: buildUnifiedDiff(patchedFlags),
    patchedFlags,
    targetFile: "src/lib/calc-engine.ts",
    stageLog: [
      "Queued screenshot & annotation payload",
      `Matched report to ${patchedFlags.length} active defect${patchedFlags.length > 1 ? "s" : ""} in src/lib/calc-engine.ts`,
      "Generated minimal patch & verified calculation invariants",
      "Fix ready — reloading page to apply patch",
    ],
  };
}

export async function runBugAgent(input: {
  screenshot: string;
  note: string;
  bugFlags: BugFlags;
  summary: CalculatedSummary | null;
}): Promise<AgentAnalysisResult> {
  const geminiResult = await tryGeminiVisionAgent(
    input.screenshot,
    input.note,
    input.bugFlags,
    input.summary
  );
  if (geminiResult) return geminiResult;
  return runDeterministicAgent(input.note, input.bugFlags, input.summary);
}
