# AGENTS.md - rules for every AI agent in this repository

## 1. Project

Ledgerly is a website that reads a bank statement and shows who you paid, ranked from the most money to the least, under names you recognise.

**Problem:** people cannot tell who their money actually went to, because their bank's record names payees in ways they do not recognise.

**Primary user:** a college student who pays by UPI and makes many small payments, often to shops listed under a person's name.

**Value:** for students who lose track of their money, Ledgerly shows who they paid the most, unlike a statement, which lists transactions in date order.

## 2. Goals and non-goals

**Goals**
1. A deployed site with a complete, bug-free workflow.
2. Accurate totals that the user can check.
3. Aliases that follow the user across browsers and devices.
4. A clean interface that a first-time visitor understands without help.
5. A pie chart depicting expense distribution across merchants and/or people.

**Non-goals:** automatic categories, budgets, advice or chat, export, bank account linking, SMS reading, native mobile apps, currencies other than rupees, sign-in methods other than Google.

Read `PROJECT_STATUS.md` and the doc sections the task names.

Plan in max 8 lines and wait for GO. A task's MAY EDIT list is my approval for those files, including shared ones.

## 3. Stack (do not add or replace without approval)

Next.js (App Router) + TypeScript strict, Tailwind with tokens in `src/styles/tokens.css`, Supabase, Zod, Vitest, Playwright.

## 4. Commands

```
npm run dev | npm run lint | npm run typecheck | npm test | npm run e2e | npm run seed | npm run reset-demo
```

## 5. Ownership (edit ONLY files in your task's owner area)

| Area | Paths |
|---|---|
| Frontend | `src/app` (pages), `src/components`, `src/styles` |
| Backend | `src/app/api`, `src/lib/db`, `scripts/` |
| AI | `src/lib/ai` |
| Integration | `tests/`, CI, deployment config |
| SHARED (ask first) | `src/types`, `docs/CONTRACT.md`, `package.json`, Tailwind config |

## 6. Hard rules

1. Inspect existing code before editing. Reuse existing patterns/components. Do not rewrite whole files; make the smallest diff that satisfies the task.
2. Never invent endpoints, fields, env vars or dependencies. If missing from `docs/CONTRACT.md`, STOP and ask.
3. No new dependencies without listing them and the reason in your report.
4. Validate all external input and all AI output with Zod schemas. No raw regex parsing of model text.
5. Every user-facing screen has loading, empty and error states.
6. Follow `docs/DESIGN.md`; no hard-coded colours, fonts or radii outside tokens.
7. Do not touch `.env` files, secrets, or other people's branches.
8. Run lint, typecheck and relevant tests before saying you are done; paste results.

## 7. Definition of done

Acceptance criteria met -> tests pass -> no unrelated diffs -> `PROJECT_STATUS.md` updated -> short completion report (files changed, assumptions, how to verify, risks).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
