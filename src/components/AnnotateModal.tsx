"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Eraser,
  Pencil,
  Send,
  Square,
  Undo2,
  X,
} from "lucide-react";

type Tool = "pen" | "rect";

interface AnnotateModalProps {
  screenshotUrl: string;
  onClose: () => void;
  onSubmit: (annotatedDataUrl: string, note: string) => Promise<void>;
}

const COLORS = [
  { name: "Crimson", value: "#E11D48" },
  { name: "Sunset", value: "#EA580C" },
  { name: "Gold", value: "#D97706" },
  { name: "Violet", value: "#7C3AED" },
];

const QUICK_NOTES = [
  "Total is higher than the sum of expenses — Food looks double counted",
  "GST / tax is being subtracted instead of added to Grand Total",
  "Remaining Balance shows $ instead of ₹",
  "Budget Used % bar is inverted",
];

export default function AnnotateModal({
  screenshotUrl,
  onClose,
  onSubmit,
}: AnnotateModalProps) {
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState<string>("#E11D48");
  const [lineWidth, setLineWidth] = useState<number>(5);
  const [note, setNote] = useState<string>("");
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [hasMarked, setHasMarked] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [canvasDims, setCanvasDims] = useState<{ w: number; h: number }>({
    w: 1200,
    h: 700,
  });

  const historyRef = useRef<ImageData[]>([]);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const rectSnapshotRef = useRef<ImageData | null>(null);

  useEffect(() => {
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || 1200;
      const h = img.naturalHeight || 700;
      setCanvasDims({ w, h });

      const base = baseCanvasRef.current;
      const draw = drawCanvasRef.current;
      if (base && draw) {
        base.width = w;
        base.height = h;
        draw.width = w;
        draw.height = h;
        const bctx = base.getContext("2d");
        if (bctx) {
          bctx.clearRect(0, 0, w, h);
          bctx.drawImage(img, 0, 0, w, h);
        }
        const dctx = draw.getContext("2d");
        if (dctx) {
          dctx.clearRect(0, 0, w, h);
          historyRef.current = [];
        }
      }
    };
    img.src = screenshotUrl;
  }, [screenshotUrl]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const pushHistory = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    historyRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (historyRef.current.length > 20) historyRef.current.shift();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    pushHistory();

    const { x, y } = getCoords(e);
    startPointRef.current = { x, y };
    setIsDrawing(true);
    setHasMarked(true);

    const scaledWidth = Math.max(lineWidth, Math.round((canvas.width / 1000) * lineWidth));

    ctx.strokeStyle = color;
    ctx.lineWidth = scaledWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (tool === "pen") {
      ctx.beginPath();
      ctx.moveTo(x, y);
    } else {
      rectSnapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { x, y } = getCoords(e);
    if (tool === "pen") {
      ctx.lineTo(x, y);
      ctx.stroke();
    } else if (tool === "rect" && startPointRef.current && rectSnapshotRef.current) {
      ctx.putImageData(rectSnapshotRef.current, 0, 0);
      const sx = startPointRef.current.x;
      const sy = startPointRef.current.y;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(lineWidth, Math.round((canvas.width / 1000) * lineWidth));
      ctx.strokeRect(sx, sy, x - sx, y - sy);
    }
  };

  const handlePointerUp = () => {
    setIsDrawing(false);
    startPointRef.current = null;
    rectSnapshotRef.current = null;
  };

  const handleUndo = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const prev = historyRef.current.pop();
    if (prev) {
      ctx.putImageData(prev, 0, 0);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    if (historyRef.current.length === 0) setHasMarked(false);
  };

  const handleClear = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    pushHistory();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasMarked(false);
  };

  const handleSend = async () => {
    if (!note.trim()) {
      setError("Please add a short note describing what looks wrong.");
      noteInputRef.current?.focus();
      return;
    }
    setError(null);
    setIsSubmitting(true);

    try {
      const maxWidth = 1280;
      const ratio = canvasDims.w > maxWidth ? maxWidth / canvasDims.w : 1;
      const outW = Math.round(canvasDims.w * ratio);
      const outH = Math.round(canvasDims.h * ratio);

      const merged = document.createElement("canvas");
      merged.width = outW;
      merged.height = outH;
      const mctx = merged.getContext("2d");
      if (mctx && baseCanvasRef.current && drawCanvasRef.current) {
        mctx.drawImage(baseCanvasRef.current, 0, 0, outW, outH);
        mctx.drawImage(drawCanvasRef.current, 0, 0, outW, outH);
      }

      const dataUrl = merged.toDataURL("image/jpeg", 0.85);
      await onSubmit(dataUrl, note.trim());
    } catch {
      setError("Failed to submit report. Please try again.");
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#191220]/55 p-3 backdrop-blur-md sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="annotate-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[26px] border border-[#E8C8B4]/50 bg-[#FFF9F4] text-[#261814] shadow-2xl animate-pop-in">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EBD5C5] px-6 py-4">
          <div>
            <h2
              id="annotate-modal-title"
              className="font-display text-lg font-semibold tracking-tight"
            >
              Mark the bug on screenshot
            </h2>
            <p className="text-xs text-[#6C4C3E]">
              Circle or box the problem area, then tell the agent what looks off.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className="focus-ring flex h-9 w-9 items-center justify-center rounded-full bg-[#F5E4D6] text-[#6C4C3E] transition hover:bg-[#ECD3BF] hover:text-[#261814]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EBD5C5] bg-[#FAEFE5] px-6 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-[#EDD9C9] p-0.5">
              <button
                type="button"
                onClick={() => setTool("pen")}
                className={`focus-ring inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition ${
                  tool === "pen"
                    ? "bg-[#261814] text-[#FFF9F4]"
                    : "text-[#6C4C3E] hover:text-[#261814]"
                }`}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Draw
              </button>
              <button
                type="button"
                onClick={() => setTool("rect")}
                className={`focus-ring inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition ${
                  tool === "rect"
                    ? "bg-[#261814] text-[#FFF9F4]"
                    : "text-[#6C4C3E] hover:text-[#261814]"
                }`}
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                Box
              </button>
            </div>

            <div className="mx-1 hidden h-5 w-px bg-[#DFC3B0] sm:block" />

            <div className="flex items-center gap-1.5" role="group" aria-label="Ink color">
              {COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setColor(c.value)}
                  className={`focus-ring h-6 w-6 rounded-full border-2 transition ${
                    color === c.value
                      ? "scale-110 border-[#261814] shadow-sm"
                      : "border-white ring-1 ring-[#DFC3B0]"
                  }`}
                  style={{ backgroundColor: c.value }}
                  title={c.name}
                  aria-label={`Select ${c.name} color`}
                  aria-pressed={color === c.value}
                />
              ))}
            </div>

            <div className="mx-1 hidden h-5 w-px bg-[#DFC3B0] sm:block" />

            <div className="flex items-center gap-1" role="group" aria-label="Brush size">
              {[3, 5, 8].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setLineWidth(sz)}
                  className={`focus-ring rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    lineWidth === sz
                      ? "bg-[#261814] text-[#FFF9F4]"
                      : "text-[#6C4C3E] hover:bg-[#EDD9C9]"
                  }`}
                >
                  {sz === 3 ? "S" : sz === 5 ? "M" : "L"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-full border border-[#DFC3B0] bg-white/80 px-3 text-xs font-semibold text-[#5C3D31] transition hover:bg-white"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              Undo
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-full border border-[#DFC3B0] bg-white/80 px-3 text-xs font-semibold text-[#5C3D31] transition hover:bg-white"
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          </div>
        </div>

        {/* Canvas */}
        <div className="relative flex flex-1 flex-col items-center justify-center overflow-auto bg-[#2B2030] p-4">
          {!hasMarked && (
            <div className="mb-2.5 whitespace-nowrap rounded-full bg-white/10 px-3.5 py-1 text-[11px] font-medium text-[#FFF4E8]">
              Drag directly on the screenshot below to circle or box the issue
            </div>
          )}
          <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-2xl border border-white/15 shadow-2xl">
            <canvas
              ref={baseCanvasRef}
              className="block h-auto max-h-[44vh] w-auto max-w-full"
            />
            <canvas
              ref={drawCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
            />
          </div>
        </div>

        {/* Note & Submit */}
        <div className="border-t border-[#EBD5C5] bg-[#FFF9F4] px-6 py-4">
          <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
            {QUICK_NOTES.map((qn) => (
              <button
                key={qn}
                type="button"
                onClick={() => {
                  setNote(qn);
                  setError(null);
                }}
                className="focus-ring max-w-full truncate rounded-full border border-[#E6CEBC] bg-[#F7EADF] px-3 py-1 text-[11px] font-medium text-[#5C3D31] transition hover:border-[#CC5838] hover:text-[#261814]"
              >
                {qn.length > 36 ? qn.slice(0, 36) + "…" : qn}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="bug-note"
                className="mb-1.5 block text-xs font-semibold text-[#5C3D31]"
              >
                Short note for the agent
              </label>
              <textarea
                ref={noteInputRef}
                id="bug-note"
                rows={2}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g. Subtotal looks too high — Food expenses seem counted twice."
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "bug-note-error" : undefined}
                className="focus-ring w-full resize-none rounded-2xl border border-[#DFC3B0] bg-white px-4 py-2.5 text-sm text-[#261814] placeholder:text-[#A38172] focus:border-[#CC5838]"
              />
            </div>

            <button
              type="button"
              onClick={handleSend}
              disabled={isSubmitting}
              className="focus-ring inline-flex h-[64px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#CC5838] px-6 text-sm font-semibold text-[#FFF9F4] shadow-lg transition hover:bg-[#B84C2F] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {isSubmitting ? "Sending..." : "Send to Agent"}
            </button>
          </div>

          {error && (
            <div
              id="bug-note-error"
              role="alert"
              className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#B42318]"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
