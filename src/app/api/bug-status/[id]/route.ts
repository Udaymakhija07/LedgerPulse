import { NextRequest, NextResponse } from "next/server";
import type { AgentAnalysisResult } from "@/lib/agent-runner";
import type { JobStatus } from "@/lib/types";

export const runtime = "nodejs";

interface StoredJob {
  id: string;
  createdAt: number;
  note: string;
  result: AgentAnalysisResult;
}

declare global {
  // eslint-disable-next-line no-var
  var __ledgerpulseJobs: Map<string, StoredJob> | undefined;
}

function getJob(id: string, token: string | null): StoredJob | null {
  const fromMem = globalThis.__ledgerpulseJobs?.get(id);
  if (fromMem) return fromMem;

  if (token) {
    try {
      const decoded = JSON.parse(
        Buffer.from(token, "base64url").toString("utf8")
      ) as StoredJob;
      if (decoded && decoded.id === id && decoded.result) {
        return decoded;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const token = req.nextUrl.searchParams.get("token");

  const job = getJob(id, token);
  if (!job) {
    return NextResponse.json({ error: "Bug job not found." }, { status: 404 });
  }

  const elapsedMs = Date.now() - job.createdAt;

  // Live progressive lifecycle so the user clearly watches:
  // waiting -> working -> fixed | not_fixed
  let status: JobStatus;
  let stageLog: string[];
  let explanation: string | null = null;
  let diff: string | null = null;
  let patchedFlags: string[] = [];
  let targetFile: string | null = null;

  if (elapsedMs < 1300) {
    status = "waiting";
    stageLog = [job.result.stageLog[0] ?? "Queued screenshot & note"];
  } else if (elapsedMs < 3600) {
    status = "working";
    stageLog = job.result.stageLog.slice(0, 3);
  } else {
    status = job.result.status;
    stageLog = job.result.stageLog;
    explanation = job.result.explanation;
    diff = job.result.diff;
    patchedFlags = job.result.patchedFlags;
    targetFile = job.result.targetFile;
  }

  return NextResponse.json({
    id: job.id,
    status,
    elapsedMs,
    agentMode: job.result.agentMode,
    stageLog,
    explanation,
    diff,
    patchedFlags,
    targetFile,
  });
}
