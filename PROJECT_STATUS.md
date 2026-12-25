# Project Status
- **Done:** Moved PRD, CONTRACT, ARCHITECTURE, DESIGN into `docs/`; updated `AGENTS.md`; completed on-device reading spike (**GO**: `pdfjs-dist` + `@napi-rs/canvas` + `tesseract.js` + `zod` passed 3/3 synthetic layouts offline in <1s/file); implemented on-device statement -> transactions -> payees -> total check pipeline (`src/lib/ai/**`), 1-hour upload cleanup Edge Function (`supabase/functions/cleanup-expired-uploads/index.ts`), and AI pipeline tests (`tests/ai/pipeline.test.ts`); implemented all P0 API endpoints (`src/app/api/**`, `src/lib/db/**`) and endpoint/isolation tests (`tests/api/endpoints.test.ts`); fixed `next.config.ts` (`serverExternalPackages`, `allowedDevOrigins`, removed `cacheComponents` conflict with `force-dynamic`); fixed `pdfjs-dist` serverless worker loading (`src/lib/ai/extract.ts`) and Vercel background processing with Next.js `after()` (`src/app/api/statements/route.ts`, `src/lib/db/statements.ts`); deployed to `https://ledgerly-peach-theta.vercel.app`; added and ran git-ignored Playwright P0 smoke test (`tests/e2e/p0-flow.spec.ts`, `tests/e2e/save-auth.mjs`) end-to-end against the live site; audited UI states and design tokens; updated `README.md`.
- **Checks (latest run):**
  - `npm run lint`: PASS
  - `npm run typecheck`: PASS
  - `npm test`: PASS (3 files, 20 tests)
  - `npm run build`: PASS
  - `E2E_BASE_URL="https://ledgerly-peach-theta.vercel.app" npm run e2e`: PASS (`2 passed`: `home.spec.ts` + `p0-flow.spec.ts` full upload -> review -> ranked list -> alias -> merge -> delete)
- **Next:** Complete manual live-site checks in PRD Section 12 (phone browser test, 2-account isolation check on live site, 2nd-device alias check, Supabase Storage empty check, and unaided new-user test).
- **Blocked:** None.
- **Decisions:** Privacy = **A: no outside AI** (statement files/contents never sent to external AI).
## Doc Conflicts (do not fix yet)
1. **Privacy / Outside AI:** PRD §3 bans outside AI; CONTRACT §3/§7 & ARCH §1-4 use Gemini/Groq (DESIGN §0#1, §10).
2. **Original name in list:** PRD F16 keeps original name visible; CONTRACT `GET /api/payees` omits `raw_name` (DESIGN §0#2).
3. **Own-account scope:** PRD F15/Screen 5 & CONTRACT §5 `PayeeDetailPanel` are per-payee; CONTRACT §1/§2 endpoint is per-transaction (DESIGN §0#3).
4. **Unmerge IDs:** PRD F18 requires unmerge; no `GET /api/payees` or `:id` response includes merged payee IDs (DESIGN §0#4).
5. **Cash detail:** PRD F13/F14 need cash detail; CONTRACT `GET /api/payees` only returns `cash_total` (DESIGN §0#5).
6. **Statement label:** CONTRACT §1/§5 use `bank_label`/`label`; `GET /api/statements` omits `bank_label` (DESIGN §0#6).
7. **Totals match refresh:** PRD F10 updates totals; CONTRACT `PATCH /api/transactions/:id` omits `totals_match_status`, `POST`/`DELETE` omit totals (DESIGN §9).
8. **Password check sync vs async:** CONTRACT `PATCH /api/statements/:id/password` returns `422` sync; ARCH §2 resumes async Edge Function.
9. **Sample screen:** ARCH §6 adds `/(public)/sample` (F24); PRD §6 lists 6 screens without it.
