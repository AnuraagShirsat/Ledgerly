# Ledgerly: Product Requirements Document

Where PRD.md and PROBLEM.md differ, this document wins.

## 1. Overview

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
5. a pie chart depicting expense distribution across merchants and/or people.

**Non-goals:** automatic categories, budgets, advice or chat, export, bank account linking, SMS reading, native mobile apps, currencies other than rupees, sign-in methods other than Google.

## 3. Constraints

| Constraint | Detail |
|---|---|
| Time | 5 to 6 days |
| Delivery | Public website, not localhost. No demo. |
| Privacy | Statement files and their contents are never sent to an outside AI service |
| Cost | Free services only |
| Users | Fewer than 50 |
| Banks | Indian banks, any layout |

## 4. Main flow

1. Visitor opens the site and sees what it does and how data is handled.
2. Signs in with Google.
3. Uploads a PDF, phone photo or screenshot.
4. Sees progress while the statement is read.
5. Reviews any rows flagged as uncertain.
6. Sees the ranked list of payees.
7. Opens a payee to see its transactions.
8. Gives the payee an alias.
9. Returns later, on any device, and finds the data and aliases there.

## 5. Functional requirements

**P0** is required for release. **P1** is built only after every P0 passes.

### Sign-in
| ID | Requirement | Done when | Priority |
|---|---|---|---|
| F1 | Google sign-in and sign-out | A user sees only their own data | P0 |

### Upload
| ID | Requirement | Done when | Priority |
|---|---|---|---|
| F2 | Accept PDF, JPG and PNG | Text PDFs, scanned PDFs, photos and screenshots all work | P0 |
| F3 | Several pages or images as one statement | The user can add them together and order them | P0 |
| F4 | Password-protected PDFs | The user is asked for the password, which is not stored | P0 |
| F5 | Reject bad input | Wrong type, oversized or unreadable files get a clear message and a next step | P0 |

### Reading the statement
| ID | Requirement | Done when | Priority |
|---|---|---|---|
| F6 | An AI agent extracts date, description, amount, direction and reference number | Every row on the test statements is captured | P0 |
| F7 | Identify the payee from the description | UPI, card, bank transfer and ATM entries show a readable payee | P0 |
| F8 | Check the totals | Result is marked **Matches**, **Does not match** or **Could not verify** against the statement's totals or balances | P0 |
| F9 | Flag uncertain rows | They are highlighted, never silently dropped or guessed | P0 |
| F10 | Correct a row | The user can fix amount, name or direction, or add or delete a row, and totals update | P0 |

### Ranked list
| ID | Requirement | Done when | Priority |
|---|---|---|---|
| F11 | Payees sorted by total paid, highest first | Each shows name, total and number of payments | P0 |
| F12 | Money going out only | Money received is left out of the ranking | P0 |
| F13 | Payee detail | Shows each date, amount and original statement text | P0 |
| F14 | Cash withdrawals | Grouped as **Cash** | P0 |
| F15 | Own-account transfers | The user can mark a payee as their own account, which removes it from the total, and can undo this | P0 |

### Aliases and merging
| ID | Requirement | Done when | Priority |
|---|---|---|---|
| F16 | Add, edit and remove an alias | The list updates at once and the original name stays visible | P0 |
| F17 | Aliases are remembered | They apply to past and future uploads on any device | P0 |
| F18 | Merge and unmerge payees | Totals combine and can be separated again | P0 |
| F19 | Nothing merges on a guess | Payees join automatically only when their identifier, such as a UPI ID, is the same | P0 |

### History and data
| ID | Requirement | Done when | Priority |
|---|---|---|---|
| F20 | View one statement or all combined | The user can switch between them | P0 |
| F21 | Overlapping uploads | A transaction in two statements counts once; two real payments of the same amount both count | P0 |
| F22 | Delete a statement or all data | The data is removed and totals update | P0 |
| F23 | Search payees by name or alias | Results filter as the user types | P1 |
| F24 | Sample statement | A visitor can try the flow with made-up data before signing in | P1 |

## 6. Screens

1. **Landing:** one sentence on what it does, the privacy statement, sign-in.
2. **Upload:** drop area, camera option on phones, progress, errors.
3. **Review:** total check result and flagged rows.
4. **Ranked list:** the main screen, with total spent and the statement selector.
5. **Payee detail:** transactions, alias, merge, own-account toggle.
6. **Statements and data:** past uploads and deletion.

## 7. Design requirements

refer to the contents of DESIGN.md

## 8. Data and privacy

- Stored: account identity, transactions, aliases, merges and corrections.
- The uploaded file is deleted after processing, including when processing fails.
- Statement contents do not appear in logs or error reports.
- Connections are encrypted.
- The landing and upload screens state what is kept and how to delete it.

## 9. Success criteria

| Measure | Target |
|---|---|
| Debits captured on clear test statements | 100% |
| Total matches the statement | To the rupee, or visibly flagged |
| Test coverage | At least 3 banks, each as PDF, photo and screenshot where possible |
| First result | Under 60 seconds for a 3-page PDF (target, to confirm on Day 1) |
| Aliases | Present on a second device |
| First-time use | Someone new completes the flow without help |

## 10. Plan

| Day | Work | Exit check |
|---|---|---|
| 1 | Collect real statements, prove they can be read without outside AI, put an empty site online | **Go or no-go on the reading method** |
| 2 | Extraction, payee identification, total check | Test statements read correctly |
| 3 | Sign-in, storage, upload, ranked list | Full flow works on the live site |
| 4 | Aliases, merging, corrections, combined view, deletion | All P0 features work |
| 5 | Design pass, phone layout, error states | Design requirements met |
| 6 | Testing, fixes, buffer, P1 if time | Release checklist passes |

With only 5 days, drop the P1 items and fold Day 6 testing into Day 5.

## 11. Risks

| Risk | Effect | Response |
|---|---|---|
| Free hosting cannot run an AI model that reads photos | Breaks the privacy, cost or deployment constraint | Test on Day 1. If it fails, try reading on the user's device. If that fails too, decide which constraint to relax. |
| Unfamiliar bank layouts | Wrong or missing rows | Total check, flagged rows, manual correction |
| Poor photos | Low accuracy | Photo tips before upload, ask for a retake |
| Statements lack UPI IDs or cut names short | Same shop appears twice | Manual merge |
| AI-written code hides bugs | Failed workflow | Test the live site after each day's work |

## 12. Release checklist

- [ ] All P0 requirements pass on the live site
- [ ] Tested on a phone and a desktop
- [ ] Two different accounts cannot see each other's data
- [ ] Alias appears on a second device
- [ ] Uploaded files are confirmed deleted
- [ ] A new user completes the flow unaided