# Ledgerly: Architecture

This document explains *how* CONTRACT.md's entities, endpoints and AI operations are wired together and deployed, inside PRD.md's constraints (5–6 days, free services only, public deployment, no bank linking, Indian-bank statements only). Where PRD.md or CONTRACT.md leave a decision open, it is resolved here and marked **ASSUMPTION**.

---

## 1. System overview

```mermaid
flowchart LR
  subgraph Client["Browser (Next.js, client components)"]
    UI[Upload / Review / Ranked List / Payee Detail]
  end

  subgraph Vercel["Vercel (Next.js App Router, Hobby/free)"]
    APIRoutes["/api/* route handlers\n(CRUD, validation, RLS-scoped queries)"]
  end

  subgraph Supabase["Supabase (free tier)"]
    Auth[Supabase Auth\nGoogle OAuth]
    DB[(Postgres\nRLS enabled)]
    Storage[(Storage bucket\nstatement-uploads)]
    EdgeFn["Edge Function: process-statement\n(Deno, up to 150s)"]
  end

  subgraph AI["AI providers"]
    Gemini[Gemini API\nfree tier]
    Groq[Groq API\nfallback]
  end

  UI -- session cookie --> Auth
  UI -- "upload files" --> Storage
  UI -- "REST calls" --> APIRoutes
  APIRoutes -- "CRUD" --> DB
  APIRoutes -- "invoke, statement_id" --> EdgeFn
  EdgeFn -- "read file" --> Storage
  EdgeFn -- "extract_transactions,\nidentify_payee" --> Gemini
  EdgeFn -- "fallback on error/timeout" --> Groq
  EdgeFn -- "write rows,\nverify_totals (plain TS)" --> DB
  EdgeFn -- "delete object" --> Storage
```

**Key architectural decision — where AI processing runs:** CONTRACT.md's §3 latency budget (up to 25s per statement, batched across pages) does not fit inside a Vercel Hobby serverless function's default execution limit. Rather than introduce a paid queue service, the statement-reading pipeline (`extract_transactions` → `identify_payee` → `verify_totals`) runs inside a **Supabase Edge Function**, which has a materially longer execution ceiling on the free tier and already sits next to the Storage bucket it needs to read from. Next.js API routes stay thin: they validate input, write/read Postgres, and invoke the Edge Function — they never call Gemini/Groq directly. **ASSUMPTION** — CONTRACT.md specified the AI operations' contracts but not their runtime; this is the resolution.

---

## 2. Processing pipeline (upload → ranked list)

```mermaid
sequenceDiagram
    participant U as Browser
    participant API as Next.js /api/statements
    participant S as Supabase Storage
    participant E as Edge Function
    participant G as Gemini (→ Groq fallback)
    participant D as Postgres

    U->>API: POST /api/statements (files[])
    API->>S: upload each page, status=uploading
    API->>D: insert statements(status=processing), statement_files rows
    API-->>U: 201 {statement_id, status: processing}
    API->>E: invoke process-statement(statement_id)
    Note over API,E: fire-and-forget; U polls GET /api/statements/:id

    E->>S: fetch page files
    alt any file password-protected
        E->>D: statements.status = needs_password
        E-->>U: (via poll) prompt for password
        U->>API: PATCH /api/statements/:id/password
        API->>E: resume invoke
    end

    E->>G: extract_transactions(pages)
    alt Gemini times out or malformed JSON
        E->>G: retry same provider (1x)
        alt still fails
            E->>G: call Groq instead
        end
    end
    G-->>E: ExtractTransactionsOutput (Zod-validated)
    E->>G: identify_payee (batched per statement)
    G-->>E: IdentifyPayeeOutput per row
    E->>E: verify_totals (plain TS, no AI call)
    E->>D: insert transactions, upsert payees (auto-merge by identifier only)
    E->>D: statements.status = needs_review (or ready if nothing flagged)
    E->>S: delete uploaded files (success or failure path)
    U->>API: GET /api/statements/:id (poll)
    API-->>U: flagged_rows + totals_match_status
```

Polling interval: 2s, client-side, stopped once `status` leaves `processing`/`needs_password`. **ASSUMPTION** — no websocket/Supabase Realtime subscription is used, to keep the free-tier footprint and build time minimal; Realtime is a documented future upgrade if 2s polling feels sluggish at demo time.

---

## 3. Deployment architecture

| Layer | Service | Tier | Notes |
|---|---|---|---|
| Frontend + API routes | Vercel | Hobby (free) | Next.js App Router; API routes are thin CRUD, no long-running work |
| Statement processing | Supabase Edge Functions | Free tier | Runs the AI pipeline; only service invoked with the uploaded file |
| Auth | Supabase Auth | Free tier | Google OAuth only, per PRD non-goals |
| Database | Supabase Postgres | Free tier | RLS on every user-scoped table (§5) |
| File storage | Supabase Storage | Free tier | Private bucket `statement-uploads`; objects deleted immediately after processing (§4) |
| AI | Gemini API (primary), Groq (fallback) | Free tiers | Called only from the Edge Function, never from the browser or Next.js API routes |

Public URL: a single Vercel deployment (production branch), no staging environment — PRD §3 requires "public website, not localhost," and the 5–6 day window doesn't budget for a separate staging deploy. **ASSUMPTION.**

---

## 4. Data flow and privacy boundary

PRD §8 requires: uploaded files deleted after processing (success or failure), statement contents never in logs/error reports, connections encrypted, and PRD §3 requires statement contents never sent to an outside AI service — the Edge Function's calls to Gemini/Groq are the one deliberate exception the product is built around, so the boundary that actually matters is **no statement content leaves the Gemini/Groq/Supabase trust boundary into generic logging, analytics, or error-tracking tools.**

Concretely:
- Vercel/Next.js server logs: only `statement_id`, `user_id` (hashed in logs), `status` transitions, and HTTP status codes. Never `description_raw`, `payee_raw_name`, or file contents.
- Edge Function logs: same restriction. Errors from Gemini/Groq are logged as `{provider, error_code}`, never the request/response body.
- Error reporting (if added — **ASSUMPTION**, not in PRD): any crash reporting tool must be configured to redact the fields above before this ships; until that's verified, no third-party error tracker is wired in, and failures surface only via `statements.status = 'failed'` plus server logs.
- File lifecycle: `statement_files.storage_path` objects are deleted by the Edge Function at the end of its run, on both the success and failure branches (try/finally semantics). A scheduled Supabase cron job (free tier allows this) sweeps any object older than 1 hour as a backstop in case an Edge Function crashes before its `finally` block runs.
- Password handling (F4): the PDF password is received by the API route, passed to the Edge Function in-memory as part of the invocation payload, used once to open the file, and never written to any table or log.

---

## 5. Security architecture

- **Row-level security**: every user-scoped table (`statements`, `statement_files`, `transactions`, `payees`, `payee_merges`) has an RLS policy `user_id = auth.uid()` for `SELECT`/`UPDATE`/`DELETE`, and `WITH CHECK (user_id = auth.uid())` for `INSERT`. This is what satisfies CONTRACT.md F1 ("a user sees only their own data") — enforced at the database layer, not just in API route code.
- **Service role key**: used only by the Edge Function (to write rows across the processing pipeline before the user "owns" a finished result) and by the backstop cleanup cron job. Never exposed to the client, never used inside a Next.js API route that also handles user input directly — API routes use the user's own session-scoped Supabase client so RLS still applies to them.
- **Storage bucket**: private, not publicly listable; objects addressed only via the `statement_files.storage_path` the owning user's session already has access to through RLS-gated `statement_files` rows.
- **Google OAuth**: Supabase Auth's built-in Google provider (CONTRACT.md §7 ASSUMPTION carried over) — no custom OAuth code to maintain in a 5–6 day window.

---

## 6. Folder structure

```
/app
  /(public)/page.tsx                 — Landing
  /(public)/sample/page.tsx          — F24 sample flow (P1)
  /(app)/upload/page.tsx
  /(app)/review/[statementId]/page.tsx
  /(app)/payees/page.tsx             — Ranked List
  /(app)/payees/[payeeId]/page.tsx   — Payee Detail
  /(app)/statements/page.tsx         — Statements and Data
  /api/statements/route.ts
  /api/statements/[id]/route.ts
  /api/statements/[id]/password/route.ts
  /api/transactions/[id]/route.ts
  /api/transactions/[id]/own-account/route.ts
  /api/payees/route.ts
  /api/payees/[id]/route.ts
  /api/payees/[id]/alias/route.ts
  /api/payees/merge/route.ts
  /api/payees/[id]/unmerge/route.ts
  /api/payees/search/route.ts
  /api/sample/route.ts
/components                           — see CONTRACT.md §5 tree
/lib
  /supabase                           — client + server Supabase factories
  /schemas                            — shared Zod schemas (matches CONTRACT.md §3)
  /ai                                 — Gemini/Groq client wrappers, retry/fallback logic
/supabase
  /functions/process-statement        — the Edge Function (§2 pipeline)
  /migrations                         — schema from CONTRACT.md §1
```

---

## 7. Scaling and quota limits (free tier)

| Resource | Free-tier limit | Relevant to |
|---|---|---|
| Gemini API | Request-per-minute cap varies by model; batching page extraction into one call per statement (not per page) keeps this manageable at <50 users | `extract_transactions`, `identify_payee` |
| Groq | Similar per-minute request caps | Fallback path only — expected low volume |
| Supabase Edge Function | Free tier invocation count + execution time ceiling | One invocation per statement upload |
| Supabase Storage | Free tier storage cap, but files are deleted within seconds of processing, so steady-state usage stays near zero | `statement_files` |
| Vercel Hobby | Serverless function execution count/bandwidth caps | All `/api/*` routes (lightweight, so headroom is large) |

PRD §3 caps users at fewer than 50, which keeps every one of these well under free-tier ceilings; this table exists so a reviewer can confirm that assumption rather than take it on faith.

---

## 8. Observability

- `statements.status` is itself the primary health signal — a dashboard query grouping by status surfaces stuck `processing` rows (a crashed Edge Function) at a glance.
- No third-party APM/analytics tool is introduced (cost + privacy boundary in §4); Supabase's own dashboard (query logs, function invocation logs) is the only operational visibility for this build.

---

## 9. Open architecture questions

- Does the Supabase Edge Function's free-tier execution ceiling comfortably cover a 3-page photo statement (the slower case — OCR-heavy) within PRD §9's <60s target, or does batching need to split across two invocations (extract, then identify+verify)? Needs a Day 1 timing test, alongside CONTRACT.md's own Day-1 go/no-go on reading method.
- If Supabase Realtime is added later to replace polling (§2), RLS policies already in place should extend to Realtime's row-level filters without new policy work — worth confirming rather than assuming.
- The 1-hour cleanup cron (§4) is a backstop; if Edge Function crash rates turn out higher than expected during testing, that window may need to shrink.