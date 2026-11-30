# Architectural & Engineering Decisions

1. **AI Provider Swap (Gemini Vision & Translation):**
   - Replaced Anthropic Claude with Google Gemini (`@google/genai`, default `GEMINI_MODEL=gemini-2.5-flash`) per build authorization.
   - Gemini's `responseSchema` (Structured Outputs) enforces strict JSON schemas alongside Zod runtime validation, retrying once on invalid output before safely degrading to `NEED MORE`.

2. **Storage & Database Fallback for Immediate Local & Pitch Reliability:**
   - Uses Drizzle ORM with Neon Postgres (`DATABASE_URL`). When `DATABASE_URL` is unset or `DEMO_MODE=replay` is used locally without Postgres, `lib/db/index.ts` transparently operates on a persistent JSON store (`./storage/db.json`) with identical relational semantics so `npm install && npm run dev` works immediately after unzipping.
   - Uploaded and fixture images are stored immutably in `./storage/uploads/` and served via `/api/files/[key]`.

3. **NIBSS NIP Session ID Structure (Check C04):**
   - Standard NIP 30-digit session IDs follow `BBBBBB` (6-digit CBN/NIBSS institution code) + `yyMMddHHmmss` (12-digit WAT timestamp) + `NNNNNNNNNNNN` (12-digit unique sequence).
   - Because Nigerian fintechs and microfinance banks occasionally route through partner switches or emit variable-length references, non-30-digit strings emit a low-severity `warn`, while a mismatched 6-digit institution code or >120s timestamp drift emits a high-severity `fail`.

4. **Flutterwave Integration:**
   - Implemented against Flutterwave v3 REST API (`/v3/payments`, `/v3/transactions/verify_by_reference`, `/v3/transactions/{id}/verify`) behind `FlutterwaveClient` with `SandboxFlutterwaveClient` and `ReplayFlutterwaveClient` swappable via `DEMO_MODE`.
   - Webhooks validate the `verif-hash` header against `FLW_SECRET_HASH`, re-verify transaction status via the API before mutating state, and guarantee idempotency by transaction ID.

5. **UI & Design System:**
   - Zero Tailwind, zero external UI component libraries. Hand-written CSS Variables (`app/globals.css`) and CSS Modules (`*.module.css`) implementing the clerk's desk concept.
