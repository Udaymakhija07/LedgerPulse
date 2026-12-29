import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { runBugAgent } from "@/lib/agent-runner";
import { BugFlags, CalculatedSummary } from "@/lib/types";
import { DEFAULT_BUG_FLAGS } from "@/lib/data";

export const runtime = "nodejs";
export const maxDuration = 30;

// In-memory store (persists in local dev & warm serverless containers)
interface StoredJob {
  id: string;
  createdAt: number;
  note: string;
  result: Awaited<ReturnType<typeof runBugAgent>>;
}

declare global {
  // eslint-disable-next-line no-var
  var __ledgerpulseJobs: Map<string, StoredJob> | undefined;
}

const jobStore = globalThis.__ledgerpulseJobs ?? new Map<string, StoredJob>();
globalThis.__ledgerpulseJobs = jobStore;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      screenshot?: string;
      note?: string;
      bugFlags?: Partial<BugFlags>;
      summary?: CalculatedSummary | null;
    };

    const note = (body.note ?? "").toString().trim();
    const screenshot = (body.screenshot ?? "").toString();

    if (!note && !screenshot) {
      return NextResponse.json(
        { error: "Please provide a screenshot and/or a short note." },
        { status: 400 }
      );
    }

    const bugFlags: BugFlags = {
      doubleCountFood: Boolean(body.bugFlags?.doubleCountFood ?? DEFAULT_BUG_FLAGS.doubleCountFood),
      invertTaxSign: Boolean(body.bugFlags?.invertTaxSign ?? false),
      wrongCurrencySymbol: Boolean(body.bugFlags?.wrongCurrencySymbol ?? false),
      flipBudgetPercent: Boolean(body.bugFlags?.flipBudgetPercent ?? false),
    };

    const id = randomUUID().slice(0, 8);
    const createdAt = Date.now();

    // Run real AI agent analysis (Gemini Vision if GEMINI_API_KEY is set, else deterministic diagnostic agent)
    const result = await runBugAgent({
      screenshot,
      note,
      bugFlags,
      summary: body.summary ?? null,
    });

    const job: StoredJob = { id, createdAt, note, result };
    jobStore.set(id, job);

    // Also encode a lightweight serverless-safe token so GET /api/bug-status/[id]
    // works even across stateless Vercel serverless cold starts with zero external DB.
    const tokenPayload = {
      id,
      createdAt,
      note,
      result,
    };
    const jobToken = Buffer.from(JSON.stringify(tokenPayload), "utf8").toString(
      "base64url"
    );

    return NextResponse.json({
      id,
      status: "waiting",
      agentMode: result.agentMode,
      createdAt,
      jobToken,
    });
  } catch (err) {
    console.error("Error in /api/report-bug:", err);
    return NextResponse.json(
      { error: "Failed to start AI bug agent." },
      { status: 500 }
    );
  }
}
