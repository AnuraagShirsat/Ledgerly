# Ledgerly: Technical Contract

Stack: Next.js (App Router, TypeScript), Tailwind, Supabase Postgres, Zod, Gemini API (free tier) with Groq fallback.

This contract derives every endpoint and table from PRD.md's user stories (F1–F24). Anything not traceable to a requirement has been cut. Items without a direct PRD basis are marked **ASSUMPTION**.

---

## 1. Entities and database schema

### `users`
| Column | Type | Constraint | Example |
|---|---|---|---|
| id | uuid | PK, default `gen_random_uuid()` | `9c2e...` |
| google_sub | text | unique, not null | `104852...` |
| email | text | not null | `anuraag@gmail.com` |
| created_at | timestamptz | not null, default now() | `2026-12-20T09:00:00Z` |

**ASSUMPTION:** auth itself (F1) is handled by Supabase Auth's Google OAuth provider, not custom code. This table mirrors `auth.users` via a trigger so app tables can FK to a stable `users.id`.

### `statements`
| Column | Type | Constraint | Example |
|---|---|---|---|
| id | uuid | PK | `a1b2...` |
| user_id | uuid | FK → users.id, not null | `9c2e...` |
| status | text | enum: `uploading, processing, needs_password, needs_review, ready, failed` | `needs_review` |
| extracted_total_debit | numeric(12,2) | nullable | `4350.00` |
| statement_declared_total | numeric(12,2) | nullable | `4350.00` |
| totals_match_status | text | enum: `matches, mismatch, unverifiable`, default `unverifiable` | `matches` |
| bank_label | text | nullable, free text (F6 banks: any layout) | `HDFC Bank` |
| uploaded_at | timestamptz | not null, default now() | `2026-12-20T09:01:00Z` |
| deleted_at | timestamptz | nullable (soft delete, F22) | `null` |

### `statement_files`
One row per uploaded page/image, ordered, for F3 (combine several pages/images into one statement).
| Column | Type | Constraint | Example |
|---|---|---|---|
| id | uuid | PK | `f1a1...` |
| statement_id | uuid | FK → statements.id, not null | `a1b2...` |
| page_order | int | not null | `1` |
| source_type | text | enum: `pdf, jpg, png` | `pdf` |
| password_required | boolean | default false (F4) | `false` |
| storage_path | text | not null, points to Supabase Storage object, deleted post-processing | `tmp/a1b2/p1.pdf` |

### `transactions`
| Column | Type | Constraint | Example |
|---|---|---|---|
| id | uuid | PK | `t001...` |
| statement_id | uuid | FK → statements.id, not null | `a1b2...` |
| user_id | uuid | FK → users.id, not null (denormalized for RLS simplicity) | `9c2e...` |
| payee_id | uuid | FK → payees.id, nullable until resolved | `p001...` |
| txn_date | date | not null | `2026-12-15` |
| description_raw | text | not null | `UPI-SWIGGY-swiggy@ybl` |
| amount | numeric(12,2) | not null, > 0 | `349.00` |
| direction | text | enum: `debit, credit`, not null (F12: only debits rank) | `debit` |
| reference_number | text | nullable | `409812233445` |
| is_cash_withdrawal | boolean | default false (F14) | `false` |
| is_own_account | boolean | default false (F15, user-toggleable) | `false` |
| is_uncertain | boolean | default false (F9) | `true` |
| uncertain_reason | text | nullable | `amount illegible in scan` |
| is_corrected | boolean | default false (F10) | `false` |
| dedup_key | text | generated: `sha256(user_id || reference_number)` when reference_number not null, else null (F21) | `e4a1...` |

Constraint: `UNIQUE (user_id, reference_number) WHERE reference_number IS NOT NULL` — this is how two overlapping uploads of the same transaction collapse to one row, while two genuine same-amount payments (which carry different reference numbers) both count. **ASSUMPTION:** statements lacking reference numbers cannot be deduped automatically; those rows stay separate and rely on F9/F10 manual cleanup, consistent with the PRD's own risk table.

### `payees`
| Column | Type | Constraint | Example |
|---|---|---|---|
| id | uuid | PK | `p001...` |
| user_id | uuid | FK → users.id, not null | `9c2e...` |
| identifier | text | nullable, e.g. UPI VPA — the only thing F19 allows auto-merge on | `swiggy@ybl` |
| raw_name | text | not null, first-seen extracted name, always shown (F16) | `SWIGGY LIMITED` |
| alias | text | nullable, user-set display name (F16) | `Food delivery` |
| merged_into_id | uuid | FK → payees.id, nullable (F18); non-null means this payee's totals roll up into another | `null` |
| created_at | timestamptz | not null, default now() | `2026-12-15T10:00:00Z` |

### `payee_merges`
Audit trail so a merge can be reversed (F18: "can be separated again").
| Column | Type | Constraint | Example |
|---|---|---|---|
| id | uuid | PK | `m001...` |
| user_id | uuid | FK → users.id | `9c2e...` |
| primary_payee_id | uuid | FK → payees.id, not null | `p001...` |
| merged_payee_id | uuid | FK → payees.id, not null | `p002...` |
| merged_at | timestamptz | not null, default now() | `2026-12-21T08:00:00Z` |
| unmerged_at | timestamptz | nullable | `null` |

Row-level security on every user-scoped table: `user_id = auth.uid()`, enforced by Supabase RLS policies (serves F1: "a user sees only their own data").

---

## 2. API endpoints

All routes under `/api`. Auth: every endpoint below requires a valid Supabase session unless marked **public**. Request bodies validated with Zod; a validation failure returns `400` with the Zod error.

| Method & Path | Auth | Request | Success | Error | Status codes | Serves |
|---|---|---|---|---|---|---|
| `POST /api/statements` | user | `multipart/form-data`: `files[]`, each tagged with `page_order` | `{ "statement_id": "a1b2", "status": "processing" }` | `{ "error": "unsupported_file_type" }` | 201, 400, 401, 413 | F2, F3, F5 |
| `PATCH /api/statements/:id/password` | user | `{ "password": "string" }` | `{ "status": "processing" }` | `{ "error": "wrong_password" }` | 200, 401, 422 | F4 |
| `GET /api/statements` | user | — | `{ "statements": [{ "id", "status", "uploaded_at", "totals_match_status" }] }` | `{ "error": "unauthorized" }` | 200, 401 | F20, F22 |
| `GET /api/statements/:id` | user | — | `{ "statement": {...}, "flagged_rows": [...] }` | `{ "error": "not_found" }` | 200, 401, 404 | F6–F9, F20 |
| `DELETE /api/statements/:id` | user | — | `{ "deleted": true }` | `{ "error": "not_found" }` | 200, 401, 404 | F22 |
| `DELETE /api/statements` | user | `{ "confirm": true }` | `{ "deleted_count": 7 }` | `{ "error": "confirmation_required" }` | 200, 400, 401 | F22 |
| `PATCH /api/transactions/:id` | user | `{ "amount"?, "payee_raw_name"?, "direction"?, "txn_date"? }` | `{ "transaction": {...}, "totals": { "statement_total": 4350.00 } }` | `{ "error": "not_found" }` | 200, 401, 404 | F10 |
| `POST /api/transactions` | user | `{ "statement_id", "amount", "direction", "txn_date", "payee_raw_name" }` (manual add) | `{ "transaction": {...} }` | `{ "error": "validation_failed" }` | 201, 400, 401 | F10 |
| `DELETE /api/transactions/:id` | user | — | `{ "deleted": true }` | `{ "error": "not_found" }` | 200, 401, 404 | F10 |
| `POST /api/transactions/:id/own-account` | user | `{ "is_own_account": true }` | `{ "transaction": {...} }` | `{ "error": "not_found" }` | 200, 401, 404 | F15 |
| `GET /api/payees` | user | query: `?statement_id=` (omit for combined view) | `{ "payees": [{ "id", "display_name", "total", "count" }], "cash_total": 500.00 }` | `{ "error": "unauthorized" }` | 200, 401 | F11, F12, F14, F20 |
| `GET /api/payees/:id` | user | — | `{ "payee": {...}, "transactions": [...] }` | `{ "error": "not_found" }` | 200, 401, 404 | F13 |
| `PATCH /api/payees/:id/alias` | user | `{ "alias": "string | null" }` | `{ "payee": {...} }` | `{ "error": "not_found" }` | 200, 401, 404 | F16, F17 |
| `POST /api/payees/merge` | user | `{ "primary_payee_id", "merged_payee_id" }` | `{ "primary_payee": {...} }` | `{ "error": "cannot_merge_self" }` | 200, 400, 401, 404 | F18, F19 |
| `POST /api/payees/:id/unmerge` | user | — | `{ "payee": {...} }` | `{ "error": "not_merged" }` | 200, 401, 404 | F18 |
| `GET /api/payees/search` | user | `?q=string` | `{ "payees": [...] }` | `{ "error": "unauthorized" }` | 200, 401 | F23 (P1) |
| `GET /api/sample` | **public** | — | `{ "payees": [...], "statement": {...} }` fixed fixture, not persisted | — | 200 | F24 (P1) |

---

## 3. AI operations

All three run server-side only (PRD §3: statement contents never sent to an outside AI service other than the chosen provider, and never logged — see §8). Gemini free tier is primary; Groq is the fallback on error or timeout.

### 3.1 `extract_transactions`
**Purpose:** turn one statement's raw pages (text-layer PDF, OCR'd scan, or photo) into structured rows. Serves F6, F7, F9.

**Input fields:** `page_images_or_text: string[]` (base64 images or extracted text per page, in `page_order`), `bank_label_hint?: string`.

**Output — Zod schema:**
```typescript
import { z } from "zod";

export const ExtractedTransaction = z.object({
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description_raw: z.string().min(1),
  amount: z.number().positive(),
  direction: z.enum(["debit", "credit"]),
  reference_number: z.string().nullable(),
  payee_raw_name: z.string().min(1),
  is_uncertain: z.boolean(),
  uncertain_reason: z.string().nullable(),
});

export const ExtractTransactionsOutput = z.object({
  transactions: z.array(ExtractedTransaction),
  declared_statement_total: z.number().nullable(),
  bank_detected: z.string().nullable(),
});
```

**Validation rules:** reject the whole batch if `transactions` is empty on a non-empty input (treat as extraction failure, not "no transactions"); every row with `amount <= 0` or unparseable `txn_date` is force-set `is_uncertain: true` rather than dropped (F9: never silently drop or guess).

**Max latency:** 25s per statement (3-page PDF target from PRD §9 is <60s end-to-end, leaving headroom for payee identification + total check).

**Retry rule:** 1 retry on the same provider for a timeout or malformed-JSON response; on a second failure, fall through to Groq; on Groq failure, mark `statements.status = 'failed'` and surface F5's "clear message and a next step."

**Fallback output for demo inputs:** if both providers fail for a statement that matches one of the three seeded demo fixtures (by filename hash), serve the pre-recorded extraction for that fixture so a live demo never shows a hard failure. **ASSUMPTION** — not in PRD, added for demo-day resilience.

### 3.2 `identify_payee`
**Purpose:** normalize a raw description into a payee identifier (UPI VPA where present) and a human-readable name. Serves F7, F19.

**Input fields:** `description_raw: string`, `direction: "debit" | "credit"`.

**Output — Zod schema:**
```typescript
export const IdentifyPayeeOutput = z.object({
  identifier: z.string().nullable(), // UPI VPA or null if none found
  display_name: z.string().min(1),
  is_cash_withdrawal: z.boolean(),
});
```

**Validation rules:** `identifier` is only ever populated from a pattern that looks like a VPA (`handle@bank`) extracted verbatim from `description_raw` — never invented, since F19 forbids merging on anything but a real shared identifier. ATM/cash-language descriptions (`ATM`, `CASH WDL`, `CSH WDL`) force `is_cash_withdrawal: true` and `identifier: null`.

**Max latency:** 2s per row (batched: one call per statement, not per row, to stay inside the 60s budget).

**Retry rule:** 1 retry same provider, then Groq; on total failure, set `payee_raw_name` as `display_name` verbatim and flag `is_uncertain = true` on the transaction rather than blocking the pipeline.

**Fallback output for demo inputs:** same fixture-hash fallback as 3.1.

### 3.3 `verify_totals`
**Purpose:** compare the sum of extracted debits/credits against the statement's own declared total or closing-balance delta. Serves F8.

**Input fields:** `transactions: ExtractedTransaction[]`, `declared_statement_total: number | null`, `opening_balance?: number`, `closing_balance?: number`.

**Output — Zod schema:**
```typescript
export const VerifyTotalsOutput = z.object({
  computed_total_debit: z.number(),
  totals_match_status: z.enum(["matches", "mismatch", "unverifiable"]),
  difference: z.number().nullable(),
});
```

**Validation rules:** `matches` only if `|difference| < 0.01`; if neither `declared_statement_total` nor both balances are present, status must be `unverifiable` — never guessed into `matches`.

**Max latency:** this is arithmetic, not a model call — implemented as plain TypeScript, not an AI operation. Listed here because PRD F8 calls it out as a distinct requirement; latency budget is negligible (<100ms).

**Retry rule:** n/a (deterministic code).

**Fallback output for demo inputs:** n/a.

---

## 4. Routes and navigation map

```mermaid
flowchart TD
  A[Landing] -->|Sign in with Google| B[Upload]
  B -->|files queued, processing| C[Review]
  C -->|totals confirmed / no flags left| D[Ranked List]
  C -->|user leaves flags for later| D
  D -->|open a payee| E[Payee Detail]
  E -->|back| D
  D -->|Statements and Data| F[Statements and Data]
  F -->|select a statement| C
  F -->|delete| D
  D -->|upload another| B
```

---

## 5. Component hierarchy

```
AppShell
├── SignInButton                 (public, on Landing only)
├── LandingHero                  (public)
├── UploadDropzone
│   ├── FileQueueList
│   └── PasswordPromptModal
├── ProcessingProgress
├── ReviewTable
│   └── FlaggedRowEditor
├── RankedPayeeList
│   ├── StatementSelector
│   └── ExpensePieChart
├── PayeeDetailPanel
│   ├── AliasEditor
│   └── MergeDialog
└── DeleteDataDialog
```

Props for the 10 most important components:

| Component | Props |
|---|---|
| `UploadDropzone` | `onFilesSelected: (files: File[]) => void`, `maxFiles: number`, `acceptedTypes: string[]` |
| `FileQueueList` | `files: { name: string; pageOrder: number; status: "queued" \| "uploading" \| "done" \| "error" }[]`, `onReorder: (ids: string[]) => void` |
| `PasswordPromptModal` | `statementId: string`, `isOpen: boolean`, `onSubmit: (password: string) => Promise<void>`, `errorMessage?: string` |
| `ProcessingProgress` | `statementId: string`, `status: StatementStatus`, `elapsedSeconds: number` |
| `ReviewTable` | `rows: FlaggedTransaction[]`, `onCorrect: (id: string, patch: Partial<Transaction>) => void`, `totalsMatchStatus: TotalsMatchStatus` |
| `RankedPayeeList` | `payees: { id: string; displayName: string; total: number; count: number }[]`, `cashTotal: number`, `onSelectPayee: (id: string) => void` |
| `StatementSelector` | `statements: { id: string; label: string }[]`, `selected: string \| "all"`, `onChange: (id: string \| "all") => void` |
| `ExpensePieChart` | `slices: { label: string; value: number }[]` |
| `PayeeDetailPanel` | `payeeId: string`, `rawName: string`, `alias: string \| null`, `transactions: Transaction[]`, `isOwnAccount: boolean` |
| `AliasEditor` | `currentAlias: string \| null`, `rawName: string`, `onSave: (alias: string \| null) => void` |

---

## 6. Error, loading and empty states

| Screen | Loading | Empty | Error |
|---|---|---|---|
| Landing | n/a (static) | n/a | Google OAuth misconfigured → inline message, no sign-in button shown |
| Upload | Per-file upload progress bar | n/a (dropzone always actionable) | Wrong type/oversized/unreadable (F5) → inline message per file + "remove and retry"; password required → `PasswordPromptModal` |
| Review | `ProcessingProgress` spinner with elapsed time | No flagged rows → auto-skip to Ranked List | Extraction failed on both providers → "We couldn't read this statement" + re-upload CTA |
| Ranked List | Skeleton rows while `/api/payees` loads | "No spending yet — upload a statement" + CTA to Upload | Fetch failure → inline retry banner, cached last-good data shown if present |
| Payee Detail | Skeleton transaction rows | n/a (unreachable with zero transactions) | Payee not found (deleted/merged away) → redirect to Ranked List with toast |
| Statements and Data | Skeleton list | "No statements uploaded yet" | Delete failure → inline error, data not removed from UI until confirmed |

---

## 7. Environment variables

| Name | Used in |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | client & server Supabase client init |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client-side Supabase client (session, storage upload) |
| `SUPABASE_SERVICE_ROLE_KEY` | server-only API routes that bypass RLS (e.g. scheduled file deletion) |
| `GEMINI_API_KEY` | `extract_transactions`, `identify_payee` (primary provider) |
| `GROQ_API_KEY` | `extract_transactions`, `identify_payee` (fallback provider) |
| `NEXT_PUBLIC_SITE_URL` | OAuth redirect URL, used in Supabase Auth config |

**ASSUMPTION:** Google OAuth client ID/secret are configured inside the Supabase dashboard, not as app environment variables — standard for Supabase Auth's Google provider.

---

## 8. Seed data plan

8 records, 2 flagged as edge cases.

| # | Type | Detail | Edge case? |
|---|---|---|---|
| 1 | Transaction | UPI debit ₹349.00 to `swiggy@ybl`, ref `409812233445`, clean | No |
| 2 | Transaction | UPI debit ₹1,200.00 to `swiggy@ybl` (same identifier, different ref), demonstrates auto-merge by identifier | No |
| 3 | Transaction | ATM cash withdrawal ₹2,000.00, no identifier, `is_cash_withdrawal: true` | No |
| 4 | Transaction | Own-account transfer ₹5,000.00 to a second account in the same user's name | No |
| 5 | Transaction | UPI debit ₹89.00, **no reference number** — tests that dedup is skipped and the row stays independently correctable | **Yes** |
| 6 | Transaction | Debit ₹450.00 with a garbled/partial description from a poor photo scan, pre-flagged `is_uncertain: true` | **Yes** |
| 7 | Payee | `raw_name: "SWIGGY LIMITED"`, `identifier: "swiggy@ybl"`, `alias: "Food delivery"` — rolls up transactions #1 and #2 |
| 8 | Statement | One statement containing rows 1–6, `totals_match_status: "matches"` |

---

## 9. Risks and open questions

- **Photo/scan reading on a free-tier model** — Gemini free tier may rate-limit or refuse large multi-page image batches; PRD §11 already flags this as the Day-1 go/no-go. If it fails, the fallback is on-device reading before relaxing any constraint.
- **Deduplication without reference numbers** — some Indian bank layouts omit a usable reference number entirely; the current schema cannot auto-dedup those rows across overlapping uploads, relying on F9/F10 manual correction. Open question: is this acceptable for the 3 test banks chosen, or does one of them need a different dedup key (e.g. date + amount + description hash, accepting occasional false merges)?
- **Groq fallback output shape drift** — Groq is not guaranteed to match Gemini's JSON Schema adherence as closely; both `extract_transactions` and `identify_payee` must be validated against the same Zod schema regardless of provider, and a provider that can't be coerced into the schema after 1 retry should fail over rather than return malformed data.
- **Storage of the uploaded file pre-deletion** — PRD §8 requires the file deleted after processing, including on failure. Open question: is deletion triggered synchronously at the end of the API route, or via a Supabase Storage lifecycle/cron job as a backstop if the route crashes mid-processing?
- **Merge reversibility and ranked-list stability** — unmerging a payee after totals have already been viewed/exported (no export exists per non-goals, but screenshots do) could confuse a returning user; no action needed for this hackathon's scope, flagged only as a known rough edge.
- **P1 scope (F23 search, F24 sample)** — included in this contract for completeness but explicitly out of scope unless all P0 endpoints above are done and tested, per PRD §10.

---

## Approval checklist

- [ ] Every endpoint in §2 traces to a PRD requirement ID
- [ ] Every table in §1 has at least one column serving a P0 requirement
- [ ] All three AI operations have a Zod-validated output and a non-AI fallback path
- [ ] Dedup approach (§1 `transactions`, §9) is acceptable for the chosen test banks
- [ ] Navigation map (§4) matches PRD §4's 9-step main flow with no missing screens
- [ ] Component props (§5) are sufficient to build Day 3–5 screens without new props discovered mid-build
- [ ] Error/loading/empty states (§6) cover every screen in PRD §6
- [ ] Env var list (§7) matches what's actually provisioned in Supabase + Gemini + Groq dashboards
- [ ] Seed data (§8) exercises both the merge-by-identifier path and the no-reference-number edge case
- [ ] Open questions in §9 have owners and are resolved before Day 2 work begins