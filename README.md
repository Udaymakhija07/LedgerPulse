# LedgerPulse — Self-Healing Expense Tracker

A clean 2-page expense tracker built with **Next.js (App Router)**, **TypeScript**, and **Tailwind CSS** that implements the full **Report → Mark → Send → Watch → Reload** self-healing bug loop — ready to deploy straight to **Vercel**.

## How the Self-Healing Loop Works

1. **Report** — Click the floating **Report a bug** button. The app captures a live screenshot of the current page using `html-to-image`.
2. **Mark** — An annotation modal opens where you can draw freehand or place boxes on the screenshot (with Undo, Clear, colors, and brush sizes) and type a short note.
3. **Send** — The annotated screenshot + note + active code snapshot are sent to `POST /api/report-bug`.
4. **Watch** — The page polls `GET /api/bug-status/[id]` and shows live status transitions: `waiting` → `working` → `fixed` (or `not fixed`), along with the AI agent's explanation and unified code diff.
5. **Reload** — Once `fixed`, the patch is persisted and the page automatically reloads with a countdown timer so the bug is gone!

## AI Agent Modes

- **Gemini Vision Agent (optional env var):** Set `GEMINI_API_KEY` in Vercel Environment Variables (or `.env.local`). The server sends the annotated screenshot image + note + `src/lib/calc-engine.ts` snapshot to **Gemini 2.0 Flash** to diagnose and patch the defect.
- **Built-in Diagnostic Code Agent (zero-config fallback):** Works out of the box with no API keys required, inspecting the user's note, numeric invariants, and active bug hooks.

## Built-in Demo Bug Lab

By default, the **Food category double-counted** bug is active on first load so anyone opening the site immediately sees a real calculation mismatch (`Subtotal` is higher than the true sum of listed items).

Use the **Bug Lab** button in the top bar anytime to inject/toggle any of the 4 real bugs:
1. Food category double-counted in Subtotal
2. Tax / GST (10%) subtracted instead of added
3. Wrong currency symbol (`$` instead of `₹`) on Remaining Balance
4. Inverted Budget Used % progress bar

## Run Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deploy to Vercel

1. Push this `ledgerpulse` folder to a GitHub repo (or run `npx vercel` inside it).
2. Import the repo in [Vercel](https://vercel.com/new) — Next.js is auto-detected.
3. *(Optional)* Add `GEMINI_API_KEY` under **Project Settings → Environment Variables** to enable live Gemini Vision analysis.
4. Click **Deploy**.
