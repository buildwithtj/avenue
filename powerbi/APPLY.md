# Apply the Avenue model in the Power BI service (browser only)

Account: the Pro seat (developer@poweredbyavenue.com). Never paste or save a password anywhere in the repo.

## Before you start
Ask a site owner to grant this account **Read** on AvenueInvoices, AvenueCheckIns and AvenueMemberDocuments (it already has Read on AvenueBookings, AvenueCalendar, AvenueHoursLedger, AvenueEquipment, AvenuePlans, AvenueMembers, AvenueFacilities, AvenueDiningTables since 20 Nov). AvenueInvoices items have their own permissions (the bridge flow grants each row to its member): list-level Read may still return 0 rows; check 1 below tells you.

## Steps
1. app.powerbi.com > My workspace > semantic model **Avenue Booking Data** > Open data model. Switch the top-right toggle from Viewing to **Editing**.
2. Open **TMDL view** (left rail). New tab. Open `powerbi/avenue.model.tmdl`, select all, copy, paste into the editor.
3. Click **Apply**. Expect success with no errors. If it fails, see Troubleshooting 1.
4. Back in the workspace: semantic model ... > **Settings** > Data source credentials > SharePoint (`https://bstreethq.sharepoint.com/sites/Avenue`) > Edit credentials: Authentication method **OAuth2**, privacy level **Organizational**, sign in with the organizational account. Save.
5. Same settings page: ignore "Gateway" (cloud source, none needed).
6. Semantic model ... > **Refresh now**. Wait; check Refresh history for success.
7. Open the model again > **DAX query view**. Paste `powerbi/dax.checks.dax`; run each EVALUATE block. Write down the results and the account that ran them. Compare row counts and status counts with the staff app.
8. Workspace > semantic model ... > **Create report** > Start from scratch. Build the pages in `powerbi/report.pages.md`. Save.
9. Optional: Settings > Scheduled refresh, daily, Eastern time.

## Troubleshooting
1. **Apply fails at `model Model`** (or "ref table"): delete the `model Model` block (from `model Model` to the last `ref table` line) and apply again. It only sets culture, implicit measures off and auto date tables off.
2. **Refresh: "credentials are required" / "data source is missing credentials"**: step 4 not done, or done with Anonymous/Windows. Must be OAuth2, organizational account.
3. **Refresh: "We couldn't find a key matching" or "The key didn't match any rows"** on `Source{[Title="..."]}`: the account cannot see that list (no Read) or the list title differs. Check the list opens in the browser as this account.
4. **Columns all blank** (DAX check 2): the v2 connector returned the column under its display name (e.g. "Business name" instead of "BusinessName"). Open the list's settings, note the display name, and change that one string in the partition's `Table.SelectColumns` list (keep the TMDL column name). Choice columns should arrive as text; if they arrive as records, add `Record.Field(_, "Value")`.
5. **Refresh: "Column 'X' ... contains a duplicate value"** on a one-side key: two items differ only by case/space after normalising; the M de-duplicates, so report which list and id.
6. **Refresh: formula firewall / privacy-level error**: set the privacy level to Organizational (step 4).
7. **Times off by 4–5 hours** (DAX check 5): the connector returned local, not UTC, values. In `ToEastern`, change `else if value is datetime then value` handling (treat as local: return `value` directly for datetime).
8. **Expiry dates one day early**: date-only columns came back as local midnight; same fix as 7 for those two columns.
10. **Apply: "Please apply or discard the pending query changes"** (seen 1 Dec 2026 on the empty model): Home > Transform data, then Save the (empty) Power Query editor; Apply again.
11. **Apply errors seen 1 Dec 2026 and fixed in the file**: `ref table` lines ("Unexpected line type: ReferenceObject"), a `model` block with other objects ("include a model, as well as other objects"), `///` on a relationship ("Description is not allowed"). To change one object later, paste a `createOrReplace` script with only that table or expression; loaded tables stay loaded.
9. **Invoices 0 rows** with Read granted: item-level permissions; the account needs a role the bridge flow keeps on each item (owner decision; UNKNOWN today).
