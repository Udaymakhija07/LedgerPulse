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
  { name: "Coral", value: "#E11D48" },
  { name: "Amber", value: "#D97706" },
  { name: "Blue", value: "#2563EB" },
  { name: "Graphite", value: "#0F172A" },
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-3 backdrop-blur-md sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="annotate-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[26px] border border-white/80 bg-white shadow-[0_32px_90px_-24px_rgba(15,23,42,0.35)] animate-pop-in">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2
              id="annotate-modal-title"
              className="text-base font-bold tracking-tight text-slate-900"
            >
              Mark the bug
            </h2>
            <p className="text-xs text-slate-500">
              Draw on the screenshot to highlight the problem, then add a short note.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className="focus-ring flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 hover:text-slate-900"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-[#F8FAFC] px-6 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-slate-200/70 p-0.5">
              <button
                type="button"
                onClick={() => setTool("pen")}
                className={`focus-ring inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition ${
                  tool === "pen"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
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
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                Box
              </button>
            </div>

            <div className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />

            <div className="flex items-center gap-1.5" role="group" aria-label="Ink color">
              {COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setColor(c.value)}
                  className={`focus-ring h-6 w-6 rounded-full border-2 transition ${
                    color === c.value
                      ? "scale-110 border-slate-900 shadow-sm"
                      : "border-white ring-1 ring-slate-300"
                  }`}
                  style={{ backgroundColor: c.value }}
                  title={c.name}
                  aria-label={`Select ${c.name} color`}
                  aria-pressed={color === c.value}
                />
              ))}
            </div>

            <div className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />

            <div className="flex items-center gap-1" role="group" aria-label="Brush size">
              {[3, 5, 8].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setLineWidth(sz)}
                  className={`focus-ring rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    lineWidth === sz
                      ? "bg-slate-900 text-white"
                      : "text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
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
              className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              Undo
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          </div>
        </div>

        {/* Canvas */}
        <div className="relative flex-1 overflow-auto bg-[#ECEFF4] p-4">
          <div className="relative mx-auto w-fit overflow-hidden rounded-2xl border border-slate-200 bg-[#F3F4F8] shadow-bento">
            <canvas
              ref={baseCanvasRef}
              className="block max-h-[44vh] w-auto max-w-full"
            />
            <canvas
              ref={drawCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
            />
            {!hasMarked && (
              <div className="pointer-events-none absolute left-3 top-3 rounded-full bg-slate-900/80 px-3 py-1 text-[11px] font-medium text-white backdrop-blur">
                Drag to circle the broken number
              </div>
            )}
          </div>
        </div>

        {/* Note & Send */}
        <div className="border-t border-slate-100 bg-white px-6 py-4">
          <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
            {QUICK_NOTES.map((qn) => (
              <button
                key={qn}
                type="button"
                onClick={() => {
                  setNote(qn);
                  setError(null);
                }}
                className="focus-ring max-w-full truncate rounded-full bg-slate-100 px-3 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-[#ECF5FF] hover:text-[#1B578F]"
              >
                {qn.length > 36 ? qn.slice(0, 36) + "…" : qn}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="bug-note"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Describe what&apos;s wrong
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
                placeholder="e.g. Subtotal looks too high — Food expenses are counted twice."
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "bug-note-error" : undefined}
                className="focus-ring w-full resize-none rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white"
              />
            </div>

            <button
              type="button"
              onClick={handleSend}
              disabled={isSubmitting}
              className="focus-ring inline-flex h-[64px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-slate-900 px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {isSubmitting ? "Sending..." : "Send to Agent"}
            </button>
          </div>

          {error && (
            <div
              id="bug-note-error"
              role="alert"
              className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-rose-600"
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
