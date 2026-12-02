# Power BI for B Street

B Street's overview of Avenue: a semantic model over the Avenue SharePoint lists and one report.

## What exists

- **Semantic model "Avenue Booking Data"** (Import mode), defined in `powerbi/avenue.model.tmdl`: bookings, a booking-equipment bridge, hours ledger, members, plans, equipment, invoices, check-ins, member documents, facilities, a Date table (2026–2028), refresh info and a Measures table. Times are shown in America/New_York; member keys are trimmed and lower-cased. Each data table has an `IsDemo` column so seed and test rows can be filtered out.
- **Report "Avenue — B Street overview"**: Welcome, Overview, Utilisation, Members, Approvals, Compliance and Revenue pages, each with a phone layout. Theme: `powerbi/avenue.theme.json`.
- **Data source:** SharePoint `https://bstreethq.sharepoint.com/sites/Avenue`, OAuth2, privacy level Organizational. No gateway (cloud source).
- **Scheduled refresh:** daily, Eastern time, 06:00, 08:00, 10:00, 12:00, 14:00, 16:00, 18:00 and 21:00; failure mail to the owner.

The model shows only what its signed-in account can read. That account needs Read on AvenueBookings, AvenueCalendar, AvenueHoursLedger, AvenueEquipment, AvenuePlans, AvenueMembers, AvenueFacilities, AvenueDiningTables, AvenueInvoices, AvenueCheckIns and AvenueMemberDocuments. Invoice rows shared item by item with their member may not be visible to it.

## Changing the model

Follow `powerbi/APPLY.md` (browser only, no Power BI Desktop). To change one table or the measures, apply a `createOrReplace` script with just that object (`powerbi/apply_measures.tmdl` is the measures script); a changed partition or expression needs a refresh. `python3 powerbi/check_tmdl.py` cross-checks the TMDL against `schema/lists.v2.json` offline. `powerbi/dax.checks.dax` holds the load checks to run in the DAX query view after a refresh.

## Changing the report

`python3 powerbi/build_report.py --bundle` regenerates the page definitions under `powerbi/report/definition/` and `powerbi/report_bundle.full.json` (pages plus theme). Push the bundle with the Fabric `updateDefinition` API, keeping `definition.pbir`, `report.json` and `.platform` as the service returns them. The generator refuses pages that overflow, text that does not fit, or internal words on screen.

## Definitions

Every business measure (booked hours = approved bookings only; hours used = ledger Used + Credit back; plan hours = active members × MonthlyHours × months; extra hours per member-month above MonthlyHours; revenue = paid amount by invoice month; document buckets by expiry against today, 30 days) is a proposal until B Street confirms the definitions. Payments are Stripe test mode until the client approves live payments.

## Sharing

Moving the model and report to a B Street-owned workspace and sharing them are owner decisions.
