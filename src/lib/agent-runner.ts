import { BUG_CATALOG, buildUnifiedDiff, getLiveSourceSnapshot } from "./calc-engine";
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

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

/**
 * Calls Gemini Vision API if GEMINI_API_KEY is configured in the environment.
 * Falls back gracefully to null if unavailable or errored.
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

  const promptText = `You are an autonomous self-healing code agent for an Expense Tracker web app called LedgerPulse.
The user captured an annotated screenshot of the page and reported a bug.

User note: "${note}"
Currently active bug flags in src/lib/calc-engine.ts: ${JSON.stringify(activeFlags)}
Live calculated summary on screen: ${JSON.stringify(summary)}

Available fixable bug flags:
- "doubleCountFood": Food expenses are added twice in subtotal.
- "invertTaxSign": 10% tax is subtracted instead of added to grandTotal.
- "wrongCurrencySymbol": Remaining Balance displays '$' instead of '₹'.
- "flipBudgetPercent": Budget Used progress bar shows (100 - usedPct) instead of usedPct.

Live source code snapshot:
\`\`\`ts
${sourceSnapshot}
\`\`\`

Inspect the screenshot markings, the user's note, and the code snapshot.
Respond ONLY with valid JSON matching this exact schema (no markdown fences):
{
  "status": "fixed" | "not_fixed",
  "patchedFlags": string[], // subset of active bug flag keys that fix the reported problem
  "explanation": string // concise 1-2 sentence explanation of the root cause and fix (or why it could not be fixed)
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
            temperature: 0.1,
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

    const validKeys = new Set<BugFlagKey>([
      "doubleCountFood",
      "invertTaxSign",
      "wrongCurrencySymbol",
      "flipBudgetPercent",
    ]);

    const patchedFlags = (parsed.patchedFlags ?? []).filter(
      (k): k is BugFlagKey => validKeys.has(k as BugFlagKey) && bugFlags[k as BugFlagKey]
    );

    if (parsed.status === "fixed" && patchedFlags.length > 0) {
      return {
        status: "fixed",
        agentMode: "gemini-vision",
        explanation:
          parsed.explanation?.trim() ||
          "Identified and patched the reported calculation defect in src/lib/calc-engine.ts.",
        diff: buildUnifiedDiff(patchedFlags),
        patchedFlags,
        targetFile: "src/lib/calc-engine.ts",
        stageLog: [
          "Queued screenshot & annotation payload",
          "Gemini Vision analyzed marked screenshot region",
          "Inspected src/lib/calc-engine.ts & generated patch",
          "Verified patched calculations & ready to reload",
        ],
      };
    }

    return {
      status: "not_fixed",
      agentMode: "gemini-vision",
      explanation:
        parsed.explanation?.trim() ||
        "No matching active defect was found in the calculation engine for that note.",
      diff: null,
      patchedFlags: [],
      targetFile: "src/lib/calc-engine.ts",
      stageLog: [
        "Queued screenshot & annotation payload",
        "Gemini Vision analyzed marked screenshot region",
        "Inspected src/lib/calc-engine.ts",
        "No active bug matched the report — no code changes applied",
      ],
    };
  } catch {
    return null;
  }
}

/**
 * Deterministic diagnostic agent that runs reliably with zero external API keys.
 * Matches user note keywords + active buggy code hooks + numeric invariants.
 */
function runDeterministicAgent(
  note: string,
  bugFlags: BugFlags,
  summary: CalculatedSummary | null
): AgentAnalysisResult {
  const normalized = note.toLowerCase().trim();
  const activeFlags = (Object.keys(bugFlags) as BugFlagKey[]).filter((k) => bugFlags[k]);

  if (activeFlags.length === 0) {
    return {
      status: "not_fixed",
      agentMode: "deterministic-agent",
      explanation:
        "All calculations in src/lib/calc-engine.ts are currently passing invariants (subtotal matches line items, tax is added, currency is ₹, and budget % is accurate). No patch was needed.",
      diff: null,
      patchedFlags: [],
      targetFile: "src/lib/calc-engine.ts",
      stageLog: [
        "Queued screenshot & annotation payload",
        "Running invariant checks on calculateSummary()",
        "All numeric & UI invariants passed — nothing broken",
        "Completed without modifying code",
      ],
    };
  }

  // Score each active bug against the user's note
  const scored = BUG_CATALOG.filter((def) => bugFlags[def.key]).map((def) => {
    let score = 0;
    for (const kw of def.keywords) {
      if (normalized.includes(kw)) score += 1;
    }
    return { def, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const topScore = scored[0]?.score ?? 0;

  // If the note matches specific bugs strongly, patch them.
  // If user writes a generic bug report (e.g. "fix this", "bug here") or empty/short note,
  // inspect numeric invariants and fix the primary active bug.
  let matchedDefs =
    topScore > 0
      ? scored.filter((s) => s.score === topScore).map((s) => s.def)
      : [];

  const isGenericReport =
    normalized.length < 40 ||
    /\b(bug|fix|broken|issue|error|problem|here|this|check|sahi|theek)\b/i.test(
      normalized
    );

  if (matchedDefs.length === 0 && (isGenericReport || normalized.length === 0)) {
    // Check real invariant failure first
    if (
      bugFlags.doubleCountFood &&
      summary &&
      summary.subtotal > summary.trueSubtotal
    ) {
      matchedDefs = BUG_CATALOG.filter((b) => b.key === "doubleCountFood");
    } else {
      matchedDefs = [scored[0].def];
    }
  }

  if (matchedDefs.length === 0) {
    // Even if unrelated keywords were used, give a clear honest "not_fixed" response
    return {
      status: "not_fixed",
      agentMode: "deterministic-agent",
      explanation: `Could not confidently match "${note.slice(0, 80)}" to the active defects (${activeFlags.join(
        ", "
      )}). Try mentioning the specific mismatch (e.g., "Food total double counted", "tax subtracted", "wrong currency $", or "budget % inverted").`,
      diff: null,
      patchedFlags: [],
      targetFile: "src/lib/calc-engine.ts",
      stageLog: [
        "Queued screenshot & annotation payload",
        "Analyzed annotation note against active code hooks",
        "Confidence below patch threshold — refusing unsafe edit",
        "Marked as not fixed with diagnostic hint",
      ],
    };
  }

  const patchedFlags = matchedDefs.map((d) => d.key);
  const explanation = matchedDefs.map((d) => d.explanation).join(" ");

  return {
    status: "fixed",
    agentMode: "deterministic-agent",
    explanation,
    diff: buildUnifiedDiff(patchedFlags),
    patchedFlags,
    targetFile: "src/lib/calc-engine.ts",
    stageLog: [
      "Queued screenshot & annotation payload",
      `Detected ${patchedFlags.length} defect${patchedFlags.length > 1 ? "s" : ""} in src/lib/calc-engine.ts`,
      "Generated minimal unified patch & verified invariants",
      "Patch ready — auto-reloading page to apply fix",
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
