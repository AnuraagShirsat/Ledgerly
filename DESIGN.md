# Ledgerly design system: Kintsugi Ledger

Status: proposed. Built from AGENTS.md, PRD.md, CONTRACT.md and Direction 1. No app code was available, so component names and props come from CONTRACT.md §5.

## 0. Decide before building

| # | Issue | Design default until decided | Owner |
|---|---|---|---|
| 1 | **Privacy.** PRD §3 bans sending statement files or contents to an outside AI service. CONTRACT §3 sends them to Gemini/Groq. Google's terms for unpaid Gemini use allow product improvement and human review, and say not to submit personal data. | Do not launch with real statements. Never write copy saying files stay private from AI. | Team |
| 2 | F16 wants the original name visible, but `GET /api/payees` returns only `display_name`. | Original name shows in Payee detail. | Backend |
| 3 | F15 and PRD screen 5 mark a **payee** as own account; the endpoint marks one **transaction**. | Toggle sits on each transaction row. | Backend |
| 4 | Unmerge needs the merged payees' ids; no response is documented to include them. | Offer Undo right after a merge. Permanent unmerge list is blocked. | Backend |
| 5 | Cash has only `cash_total`: no count or transaction list (F13, F14). | Cash row shows total, is not tappable. | Backend |
| 6 | `GET /api/statements` returns no `bank_label`. | Selector label is the upload date and time. | Backend |

## 1. Identity

A mended celadon bowl on a dark indigo drafting table. Repairs stay visible: uncertain, corrected and merged things carry a **seam**, a 3px rule on the left edge of the row.

- Grounded, legible, tactile.
- Never glassy, cluttered or synthetic.
- Borrowed: kintsugi's visible repair, Linear's row density, Wise's clear totals.
- The seam is the one memorable element. Everything else stays quiet.

## 2. Colour tokens

| Token (`--token-…`) | Hex | Use |
|---|---|---|
| bg-canvas | #0B1325 | Page |
| bg-surface | #121D36 | Header, panels, dialogs |
| bg-subtle | #192746 | Hover, selected |
| text-primary | #F3F6F4 | Main text |
| text-muted | #9FB0AA | Dates, counts, help |
| data-celadon | #A9CDBE | Outgoing amounts |
| status-warn | #E0A96D | Flagged, mismatch, unverified |
| accent-gold | #C9A24D | Primary action, focus, alias/merge seam |
| status-danger | #F29A8E | Failures, destructive actions |
| line-hairline | #2A3A5E | Decorative dividers |
| line-control | #6F82A8 | Control borders |
| text-on-accent | #0B1325 | Text on gold |
| chart-1 to chart-4 | #A9CDBE #6E9C8C #D5E8DF #4F7468 | Pie slices |
| chart-other | #9FB0AA | "Other" slice |

Contrast: text, data and status colours are at least 6:1 on all three backgrounds; text on gold is 7.7:1. `line-control` is at least 3.8:1. `chart-4` drops to 2.8:1 on bg-subtle, so keep the chart off that background.

**Warn and gold look nearly the same (1.15:1).** Never rely on colour: warn = dashed seam + icon + words; gold = solid seam + words.

## 3. Typography

| Family | Weights | Role |
|---|---|---|
| Fraunces | 500, 600 | Page headings, total spent |
| IBM Plex Mono | 400, 500, 600 | Everything else |

| Step | Size | Use |
|---|---|---|
| xs | 12px | Reference numbers only |
| sm | 14px | Metadata |
| md | 16px | Body, rows, inputs |
| lg | 20px | Section headings |
| xl | 25px | Page headings |
| 2xl | 39px | Total spent |

Line height 1.5, headings 1.15. Sentence case. Amounts use `Intl.NumberFormat('en-IN', {style:'currency', currency:'INR'})`, right-aligned, `tabular-nums`, never truncated.

**₹ is in the `latin-ext` subset of both fonts, not `latin`.** Load both.

Preferred in Next.js (self-hosted, no new dependency):

```tsx
import { Fraunces, IBM_Plex_Mono } from "next/font/google";
const fraunces = Fraunces({ subsets: ["latin", "latin-ext"], weight: ["500", "600"], variable: "--font-fraunces" });
const plex = IBM_Plex_Mono({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600"], variable: "--font-plex" });
// <html lang="en" className={`${fraunces.variable} ${plex.variable}`}>
```

Alternative `<link>` (use one method, not both):

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:wght@500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap">
```

## 4. Spacing

4px base: 4, 8, 12, 16, 24, 32, 48. Rows: 12px vertical padding. Sections: 24px. Phone edge: 16px. Touch targets: at least 44px.

## 5. Radius

0 on rows, panels, dialogs and chart container. 2px on buttons, inputs and chips. Nothing else.

## 6. Elevation

No shadows. Separate with surface steps and 1px hairlines. Dialogs use the scrim plus a control-colour border.

## 7. Motion

Motion only answers a user action.

| Technique | Rule |
|---|---|
| Shared-element expand | Row name and amount move into the detail header, 240ms. Fade if unsupported. |
| Staged focus | Other rows switch to muted while one opens. |
| Pulse to confirm | Gold seam pulses once, 180ms, **after** the server confirms. |
| Icon crossfade with blur | 120ms, 4px blur, on view or selector change. |
| Rubber-band overscroll | Native behaviour only. No custom script; status is never hidden in the overscroll. |
| Mask reveal | Total spent reveals left to right on first load only, 240ms. |
| Fitts's law | Whole row is the target; main action is full width on phones. |
| Hick's law | One primary action per screen; secondary actions at most three. |
| Doherty threshold | Show feedback within 400ms. |
| Undo toast | Alias (PATCH the old value) and merge (unmerge) only. Stays 8s, pauses on hover or focus. |

Deletes have no restore endpoint, so they **confirm first** and offer no undo. Reduced motion sets all durations and blur to zero.

## 8. Layout

- One column on phones. From 900px, ranked list 3fr and chart 2fr, max width 72rem.
- On phones the chart sits below the list.
- Text aligns left, amounts right. Long names wrap.

Ranked list, using the CONTRACT §8 seed data:

```
Ledgerly        [All statements v]            [Upload statement]
----------------------------------------------------------------
Total spent  ₹4,088.00          |  Where it went
                                |   Cash            48.9%
1  Cash                ₹2,000.00|   Food delivery   37.9%
2  Food delivery       ₹1,549.00|   (row 6 payee)   11.0%
   2 payments                   |   (row 5 payee)    2.2%
3  (row 6 payee)         ₹450.00|        [ pie ]
4  (row 5 payee)          ₹89.00|
```

- Total spent = what the ranking shows, including cash, excluding own-account transfers. Confirm whether `payees` already contains cash so it is not counted twice.
- The statement check is a different number: seed debits total ₹9,088.00, including the ₹5,000.00 own transfer. Label it "Statement debits", and show it with Matches / Does not match / Could not verify **for a single statement only**.
- Rank numbers stay: the order is the information.

## 9. Components and states

Every control: **default**; **hover** (bg-subtle); **focus-visible** (2px gold outline, 2px offset); **active** (move down 1px); **disabled** (muted text, hairline border, `disabled` attribute); **busy** (label changes, e.g. "Saving…", repeat clicks blocked).

Buttons: primary (gold fill), secondary (control border), destructive (danger border and text). Inputs: control border, visible label, error text below in danger.

| Component | Loading | Empty | Error | Other states |
|---|---|---|---|---|
| AppShell | Header renders at once | n/a | Session expired: ask to sign in again | |
| SignInButton | "Opening Google…" | n/a | Misconfigured: inline message, no button | |
| LandingHero | Static | n/a | n/a | One sentence, data handling (see §10), sign in |
| UploadDropzone | Per-file progress | "Add a PDF, JPG or PNG" + camera on phones | Per file: reason + "Remove" | Drag over (gold dashed border), disabled while uploading |
| FileQueueList | queued, uploading | Hidden | error + "Remove" | done; reorder by drag **and** Move up / Move down |
| PasswordPromptModal | "Unlocking…" | Submit disabled | "Wrong password. Try again." | Trap focus, Esc closes; "Your password is not stored" |
| ProcessingProgress | Status + elapsed seconds | n/a | failed: "We couldn't read this statement" + "Upload again" | needs_password opens modal; after 60s say it is taking longer |
| ReviewTable | Skeleton rows | No flags: go to ranked list | Save failed: keep typed values, "Retry" | Totals: matches, mismatch (warn), unverifiable (warn) |
| FlaggedRowEditor | "Saving…" | n/a | Field errors from Zod | Flagged: dashed seam + `uncertain_reason`; corrected: "Corrected"; add row; delete (confirm) |
| RankedPayeeList | Skeleton rows | "No spending yet" + "Upload statement" | Retry banner; keep last loaded data | Selected, merged (solid seam, once data allows) |
| StatementSelector | Disabled | Only "All statements" | "Couldn't load statements" + retry | |
| ExpensePieChart | Skeleton circle | Hidden | Text legend still shows | Top 4 + Other; legend with names and percents; 2px gaps; inline SVG |
| PayeeDetailPanel | Skeleton rows | n/a | Not found: back to list with toast | Original name always shown; own-account row: muted, "Not counted", "Undo" |
| AliasEditor | "Saving…" | Placeholder is the raw name | Keep input, show error | Edit, saved (pulse), "Remove alias" |
| MergeDialog | "Merging…" | "No other payees" | Cannot merge self, or request failed | Show both names and combined total before confirm |
| DeleteDataDialog | "Deleting…" | n/a | Data stays on screen until confirmed | Say what is removed; "Delete statement" or "Delete all data" |

After any correction, refetch the statement: `PATCH /api/transactions/:id` returns a total, not a new match status.

Statements and data screen: skeleton list; "No statements uploaded yet"; inline error; each row has date, status and "Delete statement".

Accessibility: toasts use `role="status"`; errors use `role="alert"`; icons have text; the list is an ordered list of buttons.

## 10. Privacy copy

Current pipeline, true only while issue 1 is open:

> To read your statement, its pages are sent to Google Gemini, or to Groq if Gemini fails. On free Gemini use, Google may use them to improve its products and people may review them. We delete the uploaded file after processing. We keep your account, transactions, aliases, merges and corrections. You can delete them at any time.

If reading moves off outside AI, replace the first two sentences with one that describes what actually happens. Show on Landing and Upload.

## 11. Do and don't

Do: use tokens; show the original name; pair every status with words; keep amounts aligned.

NEVER:
- purple or blue gradients, or any decorative gradient
- glassmorphism or backdrop blur
- generic card grids
- `rounded-xl` or any radius above 2px
- shadows
- raw colour, font or radius values outside `tokens.css`
- colour as the only signal
- a silently dropped or guessed row
- automatic merging by similar name
- categories, budgets, chat or export UI
- a success animation before the server confirms
- "Matches" on the combined view

## 12. Tailwind mapping

Import `tokens.css` once in the global stylesheet. For a Tailwind v3 config, merge into `theme.extend` only:

```ts
colors: {
  canvas: "var(--token-bg-canvas)", surface: "var(--token-bg-surface)", subtle: "var(--token-bg-subtle)",
  ink: "var(--token-text-primary)", muted: "var(--token-text-muted)", celadon: "var(--token-data-celadon)",
  warn: "var(--token-status-warn)", gold: "var(--token-accent-gold)", danger: "var(--token-status-danger)",
  hairline: "var(--token-line-hairline)", control: "var(--token-line-control)",
},
fontFamily: { display: "var(--token-font-display)", data: "var(--token-font-data)" },
borderRadius: { control: "var(--token-radius-control)" },
transitionDuration: { fast: "var(--token-duration-fast)", confirm: "var(--token-duration-confirm)", expand: "var(--token-duration-expand)" },
```

These colour values do not support opacity modifiers such as `bg-gold/50`. For Tailwind v4, map the same names in an `@theme inline` block instead.