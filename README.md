# ConfirmAm — Payment-Truth Desk for Informal Commerce

Built for **AI Startup Challenge 2026 (AI in Nigeria x Flutterwave) · Lagos**.

## Quickstart (Under 10 Commands)

```bash
unzip confirmam.zip && cd confirmam
cp .env.example .env
npm install
npm run fixtures
npm run seed
npm run dev
```

Open `http://localhost:3000`. By default `DEMO_MODE=replay` is enabled so every fixture, visual inspection box, duplicate check, and Flutterwave payment link simulation runs offline with deterministic latency and zero external failure risk.

To run with live Gemini Vision and Flutterwave Sandbox:
1. Set `GEMINI_API_KEY`, `FLW_SECRET_KEY`, `FLW_PUBLIC_KEY`, and `DEMO_MODE=live` in `.env`.
2. Run `npm test` for verification engine unit tests and `npm run test:e2e` for the Playwright end-to-end demo check.

## 3-Minute Pitch Script

- **0:00 – 0:30 (The Problem):** Buyer sends a transfer screenshot at 6pm saying *"I don pay."* Seller has 30 seconds to decide whether to release goods.
- **0:30 – 1:15 (Clean Receipt -> CONSISTENT):** Select **Ada Okafor**, set expectation `25000 for 2 wigs`, drop `01_clean_receipt.png`. Fields print line-by-line, checks run, stamp lands **CONSISTENT** — honestly stating screenshot analysis cannot confirm funds arrived.
- **1:15 – 1:45 (Edited Receipt -> FLAGGED):** Drop `02_edited_amount.png`. Near-duplicate dHash + visual tamper markup flag lands on the edited amount box. Stamp lands **FLAGGED**.
- **1:45 – 2:15 (Cross-Seller Replay -> DUPLICATE):** Switch seller to **Ibrahim Musa (Dispatch)** and drop `01_clean_receipt.png` again. Stamp lands **DUPLICATE** (*"Same receipt reached another seller"*).
- **2:15 – 2:45 (Verifiable Resolution -> CONFIRMED):** Return to Ada's clean case, switch language to **PCM (Pidgin)**, click **Send buyer a pay link**, click **Simulate buyer payment** (or pay via Flutterwave test card), and watch the stamp flip live to **CONFIRMED** via SSE without page refresh.
- **2:45 – 3:00 (Ledger & Roadmap):** Press `G` then `L` to open the daily merchant ledger, then show the printable A4 dispute case file (`/dispute/[id]`).
