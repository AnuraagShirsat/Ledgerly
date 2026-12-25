# Ledgerly

Ledgerly reads bank statements (PDFs, phone photos, or screenshots) and shows who you paid, ranked from the most money to the least, under names you recognise.

## What it does

- **Google sign-in**: Each user sees only their own statements, transactions, payees, and aliases.
- **Upload & on-device reading**: Accepts PDF, JPG, and PNG (including multi-page statements and password-protected PDFs). Extracts transactions, identifies UPI/card/transfer/ATM payees, and checks totals against the statement.
- **Review**: Highlights uncertain rows and lets you edit, add, or delete rows while updating totals.
- **Ranked list & pie chart**: Ranks debit payees from highest to lowest spend, groups ATM/cash withdrawals under **Cash**, excludes own-account transfers, and shows an expense distribution pie chart.
- **Aliases & merges**: Rename payees with persistent aliases, manually merge/unmerge payees, and view one statement or all combined.
- **Deletion**: Delete individual statements or all stored account data at any time.

## Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   Copy `.env.example` to `.env.local` and set:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_SITE_URL`
3. **Run locally**:
   ```bash
   npm run dev
   ```
4. **Checks & tests**:
   ```bash
   npm run lint
   npm run typecheck
   npm test
   npm run build
   ```
5. **Playwright E2E tests**:
   - Run `npm run e2e` for public smoke checks.
   - For the authenticated P0 smoke test (`tests/e2e/p0-flow.spec.ts`), capture a git-ignored Google session once via:
     ```bash
     node tests/e2e/save-auth.mjs
     ```
     Then re-run `npm run e2e`.

## Live link

- **Status:** Not yet deployed to a public URL (local development only).

## What data goes where

- **Stored in Supabase Postgres (per-user via Row Level Security):**
  - Account identity (`users`)
  - Statement metadata and total-check status (`statements`)
  - Extracted and user-corrected transactions (`transactions`, `statement_transactions`)
  - Payees, user-defined aliases, and manual merges (`payees`, `payee_merges`)
- **Temporary in Supabase Storage (`statement-uploads`):**
  - Uploaded statement files are stored temporarily in `tmp/<statementId>/` only while being read (or while awaiting a PDF password) and are deleted immediately after processing succeeds or fails. Abandoned password-pending uploads are purged after 1 hour by `supabase/functions/cleanup-expired-uploads/index.ts`.
- **Never stored or sent to outside AI:**
  - Statement files and contents are processed on-server/on-device (`pdfjs-dist`, `@napi-rs/canvas`, `tesseract.js`) and are never sent to an outside AI service.
  - PDF passwords are used in memory only and are never stored or logged.
