# Member import plan (current members, 29 Nov 2026)

Status: PREPARED, NOT RUN. Nothing was written to SharePoint, no e-mail or invitation was sent. The member sheet is private (names, amounts) and stays outside the repository; this file holds no names and no per-member amounts. Code: `schema/members.map.mjs` (+ test). Owner of the plan definitions: `schema/plans.sheet.seed.mjs`.

## 1. Sheet column to Avenue field

| Sheet column | Content | Avenue field | Rule |
|---|---|---|---|
| A Member Count | row number | none (used to join the e-mail file) | |
| B (no header) | plan label | `AvenueMembers.PlanId` | `planKey()` maps the label to the existing plan id, ignoring spacing and punctuation ("Legacy- Mobile Kitchen- 10A" = `legacy-mobile kitchen -10a`). "New Owner" has no plan: row skipped (Q-S4). |
| C Company Type | Catering, Baker, Food Truck, Food Trailer, Mobile Lemonade ... | `AvenueMembers.CompanyType` (text) and `Mobile` (yes/no) [PROPOSED columns] | Mobile = type contains truck, trailer or mobile (7 of 24 today). Decides whether Section B documents apply. |
| D Member Name | person | not imported | The portal identifies a member by sign-in e-mail. A display name comes from the Entra guest account. |
| E Company Name | business | `AvenueMembers.BusinessName` | Copied as written. One cell carries a note ("double billing"); rows with notes are flagged `review` and the developer edits them by hand. |
| F Hours Included | hours | none | The plan owns the hours. A row whose hours differ from its plan is a question (Q-S3), not an override. |
| G Base - December 2026 | amount | none | Billing amounts come from the plan. Differences and text notes are questions (Q-S3b..e). Not stored per member. |
| H Permit Renewal | see 2 | `AvenueMemberDocuments` row, DocType `County food permit`, `ExpiryDate`, `Verified = false`, `SourceSubmissionId = import-29nov` | Only when the cell holds a date. |
| (missing) | **e-mail** | `AvenueMembers.MemberId` and `Title` | **Not in the sheet.** No member can be created until the developer supplies one per row. |
| (missing) | collection day | `AvenueMembers.CollectionDay` | Not in the sheet. Left unset; ask (Q-S5). |
| (missing) | pay method | `AvenueMembers.PayMethod`, `PaymentStatus` | Not set by this step. Stripe stays in test mode (STR-06); no customer or subscription is created here. |

`Status` is set to `Onboarding` [PROPOSED]. What status a current member should start in (and whether the first sign-in activates them) is open: Q-S5.

## 2. Permit renewal cell

| Cell shows | Meaning | Result |
|---|---|---|
| 5-digit number (21 rows are dates, 17 as serials) | Excel serial day, 1900 system | date = 1899-12-30 + serial days, e.g. 46477 = 2027-03-31 |
| `m/d/yyyy-FCH` (4 rows) | date plus an unexplained suffix | the date is used; the suffix is dropped and asked about (Q-S7, "FCH") |
| `NEW` (1 row) | permit not yet issued | no document row |
| empty (2 rows) | unknown | no document row; shows as Missing in Avenue |
| anything else | unparsed | no document row; reported |

Imported permit rows are unverified: staff verify them in the staff app, like any document.

## 3. Steps when the e-mails arrive (nothing here sends mail)

1. Developer creates the e-mail file OUTSIDE the repo, e.g. `~/private/emails.csv` with the header `count,email` (count = sheet column A). Decide Q-S4 (New Owner) and Q-S5 first, or leave those rows out.
2. Offline check, no network: `node schema/members.map.mjs <sheet.txt>` prints aggregate counts. Then build the rows: `node -e "import('./schema/members.map.mjs').then(m=>{const fs=require('fs');const rows=m.parseSheet(fs.readFileSync(process.argv[1],'utf8'));const emails=Object.fromEntries(fs.readFileSync(process.argv[2],'utf8').trim().split('\n').slice(1).map(l=>l.split(',')));const r=m.buildMemberRows(rows,emails);console.log(r.members.length,'members',r.permits.length,'permits',JSON.stringify(r.skipped));fs.writeFileSync(process.argv[3],JSON.stringify(r))})" <sheet.txt> <emails.csv> <out.json>` (print counts only; `out.json` stays private).
3. Extend the live schema first (lists.v2.json 30 Nov: `Mobile`, `CompanyType` on AvenueMembers). This is a live schema change: do it only on the developer's word.
4. Before any write, list the Power Automate flows that trigger on item creation in `AvenueMembers` and `AvenueMemberDocuments` and confirm none sends mail (UNKNOWN until checked). If one does, turn that step off or stop.
5. Report-only run in a signed-in console (site owner): load `testkit.browser.js`, then a loader that upserts by `MemberId` (same pattern as `plans.load.browser.js`), `APPLY=false`. Read the report: expected 23 members and 21 permit rows from the current sheet if every e-mail is supplied and Q-S4 is open.
6. Apply (`APPLY=true`) only after the developer accepts the report. Never delete; deactivate a member with Status = Inactive.
7. Entra B2B guest invitations are a SEPARATE step the developer runs later, on their own word. This plan and its code never call the invite API.
8. Do not use `apps/integration-host/import-members.mjs` for this: it creates Stripe customers and subscriptions and sets members Active, which needs STR-06 approval, e-mails, collection days and a pay method.

## 4. Open items for this import

Q-S4 New Owner row; Q-S5 starting status and collection day; Q-S7 the "FCH" suffix; Q-S3 plan conflicts. Details: [SEED_29NOV_DRYRUN.md](SEED_29NOV_DRYRUN.md) section 5.
