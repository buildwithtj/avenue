#!/usr/bin/env python3
"""Measures, the KPI catalogue and the two small static tables of the Avenue model, generated from one place.

  python3 powerbi/measures.py   -> rewrites the block from `table Measures` up to `table Date` in avenue.model.tmdl
                                   and writes apply_measures.tmdl (that block alone, for the web TMDL view)

KPIS is the single list of KPIs: the report (build_report.py) takes card labels from it and the 'KPI list' table
(Scorecard page) is generated from it. Every business definition is [PROPOSED] until B Street confirms (Q-16);
the full definitions and the SharePoint reconciliation are in powerbi/KPI_SPEC.md.
"""
import pathlib, re

ROOT = pathlib.Path(__file__).parent
FMT = {'money': '$#,0', 'count': '#,0', 'hours': '#,0.0 "h"', 'pct': '0.0%', 'min': '#,0.0 "min"', 'date': 'yyyy-mm-dd'}

# (Scorecard label, measure, section, unit, better, meaning) -- order = Scorecard order
KPIS = [
    ('Recurring revenue a month', 'Monthly recurring revenue', 'Revenue', 'money', 'Higher', 'Monthly plan price (bank price) of every active member.'),
    ('Revenue per member', 'Revenue per member', 'Revenue', 'money', 'Higher', 'Recurring revenue divided by active members on a plan.'),
    ('Extra-hour revenue', 'Extra-hour revenue', 'Revenue', 'money', 'Higher', 'Hours used above each plan, at the plan rate. Not yet invoiced.'),
    ('Joining fees due', 'Joining fees due', 'Revenue', 'money', 'Higher', 'New members times the $500 annual admin and technology fee.'),
    ('Invoiced', 'Invoiced amount', 'Revenue', 'money', 'Higher', 'Stripe invoices raised, not draft or void, by invoice date.'),
    ('Collected', 'Paid amount', 'Revenue', 'money', 'Higher', 'Money received on those invoices.'),
    ('Still to collect', 'Outstanding amount', 'Revenue', 'money', 'Lower', 'Open invoices not yet paid.'),
    ('Collection rate', 'Collection rate', 'Revenue', 'pct', 'Higher', 'Collected as a share of invoiced.'),
    ('Storage income a month', 'Storage income a month', 'Revenue', 'money', 'Higher', 'Monthly amount of approved storage rentals.'),
    ('Event quotes open', 'Event quotes open', 'Revenue', 'money', 'Higher', 'Quoted value of private-event requests not yet invoiced.'),
    ('Event requests open', 'Event requests open', 'Revenue', 'count', 'Higher', 'Private-event requests requested or approved, not invoiced.'),
    ('Active members', 'Active members', 'Members', 'count', 'Higher', 'Members whose status is Active and who had joined by the date.'),
    ('New members', 'New members', 'Members', 'count', 'Higher', 'Members added to Avenue in the period.'),
    ('Net member growth', 'Net member growth', 'Members', 'count', 'Higher', 'Active members now minus active members one month earlier.'),
    ('Members who left', 'Members who left', 'Members', 'count', 'Lower', 'Members set to Inactive. The date they left is not recorded.'),
    ('Being onboarded', 'Members being onboarded', 'Members', 'count', 'Higher', 'Members invited, paid or onboarding, not active yet.'),
    ('Applicants in pipeline', 'Applicants in pipeline', 'Members', 'count', 'Higher', 'Applications in progress that are not active members yet.'),
    ('Members who booked', 'Adoption %', 'Members', 'pct', 'Higher', 'Active members with an approved booking in the period.'),
    ('Hours booked', 'Booked hours', 'Utilisation', 'hours', 'Higher', 'Length of approved bookings. Booked, not attended, hours.'),
    ('Kitchen occupancy', 'Kitchen occupancy', 'Utilisation', 'pct', 'Higher', 'Hours booked / (2 companies x 24 h x days so far).'),
    ('Hours used', 'Hours used', 'Utilisation', 'hours', 'Higher', 'Hours charged to plans in the hours ledger, after credits.'),
    ('Plan hours used', 'Plan hours used %', 'Utilisation', 'pct', 'Higher', 'Hours used by members on a plan / hours in their plans.'),
    ('Members over their plan', 'Members over their plan', 'Utilisation', 'count', 'Neutral', 'Members who used more hours than their plan in the month.'),
    ('Members using under 25%', 'Members under a quarter of plan', 'Utilisation', 'count', 'Lower', 'Members who used under a quarter of their plan hours in the month.'),
    ('Equipment hours', 'Equipment hours', 'Utilisation', 'hours', 'Higher', 'Hours of approved bookings that list each piece of equipment.'),
    ('Equipment in use', 'Equipment in use %', 'Utilisation', 'pct', 'Higher', 'Equipment hours / (active items x 24 h x days so far).'),
    ('Booking requests', 'Booking requests', 'Bookings', 'count', 'Higher', 'Every booking request, by the date the booking starts.'),
    ('Approval rate', 'Approval rate', 'Bookings', 'pct', 'Higher', 'Requests not declined, as a share of decided requests.'),
    ('Time to decide', 'Average time to decide (min)', 'Bookings', 'min', 'Lower', 'Average minutes from request to decision, where both are recorded.'),
    ('Declined', 'Declined bookings', 'Bookings', 'count', 'Lower', 'Requests declined by staff or by the rules.'),
    ('Cancellations', 'Cancellations', 'Bookings', 'count', 'Lower', 'Bookings cancelled, with or without hours returned.'),
    ('Cancellation rate', 'Cancellation rate', 'Bookings', 'pct', 'Lower', 'Cancellations as a share of booking requests.'),
    ('Missed check-ins', 'Missed check-ins', 'Bookings', 'count', 'Lower', 'Approved bookings flagged for no entry check-in in time.'),
    ('Missed check-in rate', 'Missed check-in rate', 'Bookings', 'pct', 'Lower', 'Missed check-ins / approved bookings that have started.'),
    ('Check-in completion', 'Check-in completion', 'Bookings', 'pct', 'Higher', 'Started approved bookings that have an entry check-in.'),
    ('Check-in pass rate', 'Check-in pass rate', 'Bookings', 'pct', 'Higher', 'Check-ins where every answer passed.'),
    ('Critical check-in fails', 'Check-ins with a critical fail', 'Bookings', 'count', 'Lower', 'Check-ins with a No on a critical question.'),
    ('Members blocked', 'Members blocked', 'Compliance', 'count', 'Lower', 'Active members with an expired document. They cannot book.'),
    ('Members fully compliant', 'Compliant members %', 'Compliance', 'pct', 'Higher', 'Active members with no expired document.'),
    ('Documents expired', 'Documents expired', 'Compliance', 'count', 'Lower', 'Live documents past their expiry date.'),
    ('Expiring within 30 days', 'Documents expiring in 30 days', 'Compliance', 'count', 'Lower', 'Live documents that expire in the next 30 days.'),
    ('Documents current', 'Documents current', 'Compliance', 'count', 'Higher', 'Live documents valid for more than 30 days.'),
]
UNIT = {m: u for _, m, _, u, _, _ in KPIS}
BETTER = {m: b for _, m, _, _, b, _ in KPIS}

# Measures shown on KPI cards: each gets '<m> now' (this month so far / today) and '<m> vs a month ago' (+ colour).
CARD_MEASURES = ['Monthly recurring revenue', 'Active members', 'Booked hours', 'Kitchen occupancy', 'Extra-hour revenue',
                 'Paid amount', 'Outstanding amount', 'New members', 'Adoption %',
                 'Plan hours used %', 'Booking requests', 'Approval rate', 'Missed check-in rate', 'Check-in completion',
                 'Members blocked', 'Compliant members %', 'Documents expired', 'Documents expiring in 30 days', 'Invoiced amount']

TEST = 'TREATAS(VALUES(\'Data source\'[Kind]), AvenueMembers[DataKind])'
MTD = "DATESBETWEEN('Date'[Date], DATE(YEAR(T), MONTH(T), 1), T)"
PREV = "DATESBETWEEN('Date'[Date], DATE(YEAR(P), MONTH(P), 1), P)"
LIVE_DOC = ("KEEPFILTERS(AvenueMemberDocuments[IsLive] = TRUE()),\n"
            "KEEPFILTERS(ISBLANK(AvenueMemberDocuments[IssueDate]) || AvenueMemberDocuments[IssueDate] <= A)")
ACTIVE_AT = 'AvenueMembers[Status] = "Active" && AvenueMembers[JoinedDate] <= A'

# (name, dax, unit or format, folder, description, hidden)
BASE = [
    # ---- helpers
    ('Now (ET)', '''VAR U = UTCNOW()
VAR Y = YEAR(U)
VAR Mar1 = DATE(Y, 3, 1)
VAR Nov1 = DATE(Y, 11, 1)
VAR DstStart = Mar1 + MOD(8 - WEEKDAY(Mar1, 1), 7) + 7 + TIME(7, 0, 0)
VAR DstEnd = Nov1 + MOD(8 - WEEKDAY(Nov1, 1), 7) + TIME(6, 0, 0)
RETURN U - IF(U >= DstStart && U < DstEnd, 4, 5) / 24''', 'yyyy-mm-dd hh:nn', 'Helpers',
     'Current time in Eastern (America/New_York, US DST rule). The service clock is UTC, so TODAY() would be a UTC date.', True),
    ('Today (ET)', 'VAR N = [Now (ET)]\nRETURN DATE(YEAR(N), MONTH(N), DAY(N))', 'date', 'Helpers', 'Today\'s date in Eastern.', True),
    ('As of date', '''VAR T = [Today (ET)]
RETURN IF(MIN('Date'[Date]) <= T, MIN(MAX('Date'[Date]), T))''', 'date', 'Helpers',
     'Last date of the date selection, capped at today; blank when the whole selection is in the future. Point-in-time KPIs (members, recurring revenue, documents) are measured on this date.', True),
    ('Data start', '''VAR F = CALCULATE(MIN(AvenueMembers[JoinedDate]), REMOVEFILTERS())
RETURN IF(NOT ISBLANK(F), DATE(YEAR(F), MONTH(F), 1))''', 'date', 'Helpers',
     'First day of the month the first member was added: capacity and plan hours are not counted before it.', True),
    ('Days in period', '''VAR S = [Data start]
VAR T = [Today (ET)]
RETURN IF(NOT ISBLANK(S), COUNTROWS(FILTER(VALUES('Date'[Date]), 'Date'[Date] >= S && 'Date'[Date] <= T)))''', 'count', 'Helpers',
     'Days in the selection from Data start up to today.', True),
    # ---- bookings and operations
    ('Booking requests', 'COUNTROWS(AvenueBookings)', 'count', 'Bookings', 'All booking rows (any status), by Eastern start date.', False),
    ('Approved bookings', 'CALCULATE(COUNTROWS(AvenueBookings), KEEPFILTERS(AvenueBookings[Status] = "Approved"))', 'count', 'Bookings',
     'Bookings whose Status is Approved, by Eastern start date.', False),
    ('Booked hours', 'CALCULATE(SUM(AvenueBookings[DurationHours]), KEEPFILTERS(AvenueBookings[Status] = "Approved"))', 'hours', 'Bookings',
     'Sum of (EndUtc - StartUtc) in hours for Approved bookings: booked, not attended, hours.', False),
    ('Declined bookings', 'CALCULATE(COUNTROWS(AvenueBookings), KEEPFILTERS(AvenueBookings[Status] = "Declined"))', 'count', 'Bookings',
     'Bookings whose Status is Declined.', False),
    ('Decided requests', 'CALCULATE(COUNTROWS(AvenueBookings), KEEPFILTERS(AvenueBookings[Status] <> "Pending"))', 'count', 'Bookings',
     'Bookings whose Status is not Pending.', True),
    ('Approval rate', 'DIVIDE([Decided requests] - [Declined bookings], [Decided requests])', 'pct', 'Bookings',
     '(Decided - Declined) / Decided. Cancelled and no-show bookings count as approved (they were accepted first).', False),
    ('Decline rate', 'DIVIDE([Declined bookings] + 0, [Booking requests])', 'pct', 'Bookings', 'Declined / all requests.', False),
    ('Cancellations', 'CALCULATE(COUNTROWS(AvenueBookings), KEEPFILTERS(AvenueBookings[Status] IN {"Cancelled", "Cancelled (hours kept)"}))',
     'count', 'Bookings', 'Bookings whose Status is Cancelled or Cancelled (hours kept).', False),
    ('Cancellation rate', 'DIVIDE([Cancellations] + 0, [Booking requests])', 'pct', 'Bookings', 'Cancellations / all requests.', False),
    ('Average time to decide (min)', 'AVERAGEX(FILTER(AvenueBookings, NOT ISBLANK(AvenueBookings[ApprovalWaitHours])), AvenueBookings[ApprovalWaitHours] * 60)',
     'min', 'Bookings', 'Average minutes from RequestedAt to DecidedAt over bookings that have both.', False),
    ('Past approved bookings', '''VAR N = [Now (ET)]
RETURN CALCULATE(COUNTROWS(AvenueBookings), KEEPFILTERS(AvenueBookings[Status] IN {"Approved", "No-show credited"}), KEEPFILTERS(AvenueBookings[StartLocal] <= N))''',
     'count', 'Bookings', 'Approved or No-show credited bookings whose start is before now (Eastern).', True),
    ('Missed check-ins', '''CALCULATE(COUNTROWS(AvenueBookings), KEEPFILTERS(AvenueBookings[Status] IN {"Approved", "No-show credited"}), KEEPFILTERS(AvenueBookings[MissedCheckIn] = TRUE()))''',
     'count', 'Bookings', 'Approved or No-show credited bookings with MissedCheckInAt set (the missed check-in flow flagged them).', False),
    ('Missed check-in rate', 'DIVIDE([Missed check-ins] + 0, [Past approved bookings])', 'pct', 'Bookings',
     'Missed check-ins / approved bookings that have started.', False),
    ('Bookings with an entry check-in', '''VAR N = [Now (ET)]
VAR Done = CALCULATETABLE(VALUES(AvenueCheckIns[BookingId]), REMOVEFILTERS(AvenueCheckIns), REMOVEFILTERS('Date'), AvenueCheckIns[Kind] = "Entry")
RETURN COUNTROWS(FILTER(AvenueBookings, AvenueBookings[Status] IN {"Approved", "No-show credited"} && AvenueBookings[StartLocal] <= N && AvenueBookings[BookingId] IN Done))''',
     'count', 'Bookings', 'Started approved bookings that have an Entry check-in (any submission date).', True),
    ('Check-in completion', 'DIVIDE([Bookings with an entry check-in] + 0, [Past approved bookings])', 'pct', 'Bookings',
     'Started approved bookings with an Entry check-in / started approved bookings.', False),
    ('Check-ins recorded', 'COUNTROWS(AvenueCheckIns)', 'count', 'Check-ins', 'Check-in rows, by Eastern submission date.', False),
    ('Check-ins failed', 'CALCULATE(COUNTROWS(AvenueCheckIns), KEEPFILTERS(AvenueCheckIns[AllPassed] = FALSE()))', 'count', 'Check-ins',
     'Check-ins whose AllPassed is false.', False),
    ('Check-ins with a critical fail', 'CALCULATE(COUNTROWS(AvenueCheckIns), KEEPFILTERS(AvenueCheckIns[CriticalFail] = TRUE()))', 'count', 'Check-ins',
     'Check-ins with a "No" on a question marked critical.', False),
    ('Check-in pass rate', 'DIVIDE([Check-ins recorded] - [Check-ins failed], [Check-ins recorded])', 'pct', 'Check-ins',
     'Check-ins with every answer passed / check-ins.', False),
    # ---- hours and utilisation
    ('Hours used', 'CALCULATE(SUM(AvenueHoursLedger[Hours]), KEEPFILTERS(AvenueHoursLedger[Reason] IN {"Used", "Credit back"}))', 'hours', 'Hours',
     'Ledger Used + Credit back hours, by ledger month (Period).', False),
    ('Plan hours', '''VAR T = [Today (ET)]
VAR S = [Data start]
RETURN SUMX(
	FILTER(VALUES('Date'[MonthKey]), 'Date'[MonthKey] <= FORMAT(T, "yyyy-MM") && 'Date'[MonthKey] >= FORMAT(S, "yyyy-MM")),
	VAR MK = 'Date'[MonthKey]
	RETURN CALCULATE(
		SUMX(FILTER(AvenueMembers, AvenueMembers[Status] = "Active" && FORMAT(AvenueMembers[JoinedDate], "yyyy-MM") <= MK), RELATED(AvenuePlans[MonthlyHours])),
		''' + TEST + '''))''', 'hours', 'Hours',
     'For each month in the selection up to today: MonthlyHours of each Active member on a plan who had joined by that month.', False),
    ('Plan hours per month', '''DIVIDE([Plan hours], COUNTROWS(FILTER(VALUES('Date'[MonthKey]), 'Date'[MonthKey] <= FORMAT([Today (ET)], "yyyy-MM") && 'Date'[MonthKey] >= FORMAT([Data start], "yyyy-MM"))))''',
     'hours', 'Hours', 'Plan hours divided by the months they cover: the monthly target line on the hours chart.', False),
    ('Hours used on plans', 'CALCULATE([Hours used], FILTER(AvenueMembers, NOT ISBLANK(RELATED(AvenuePlans[MonthlyHours]))))', 'hours', 'Hours',
     'Hours used by members who have a plan.', True),
    ('Plan hours used %', 'DIVIDE([Hours used on plans] + 0, [Plan hours])', 'pct', 'Hours', 'Hours used by members on a plan / their plan hours.', False),
    ('Extra hours', '''SUMX(
	VALUES('Date'[MonthKey]),
	SUMX(
		FILTER(AvenueMembers, NOT ISBLANK(RELATED(AvenuePlans[MonthlyHours]))),
		MAX(0, [Hours used] - RELATED(AvenuePlans[MonthlyHours]))
	)
)''', 'hours', 'Hours', 'Per member and month, hours used above the plan\'s MonthlyHours, summed; members without a plan are skipped.', False),
    ('Extra-hour revenue', '''SUMX(
	VALUES('Date'[MonthKey]),
	SUMX(
		FILTER(AvenueMembers, NOT ISBLANK(RELATED(AvenuePlans[MonthlyHours]))),
		MAX(0, [Hours used] - RELATED(AvenuePlans[MonthlyHours])) * RELATED(AvenuePlans[ExtraHourRate])
	)
)''', 'money', 'Revenue', 'Extra hours per member and month times the plan\'s ExtraHourRate (dollars). Earned, not what was invoiced.', False),
    ('Members over their plan', '''VAR A = [As of date]
VAR MK = FORMAT(A, "yyyy-MM")
RETURN IF(NOT ISBLANK(A), CALCULATE(COUNTROWS(FILTER(AvenueMembers,
	''' + ACTIVE_AT + ''' && NOT ISBLANK(RELATED(AvenuePlans[MonthlyHours]))
	&& CALCULATE([Hours used], REMOVEFILTERS('Date'), 'Date'[MonthKey] = MK) > RELATED(AvenuePlans[MonthlyHours]))), ''' + TEST + ''') + 0)''',
     'count', 'Hours', 'Active members on a plan whose hours used in the month of the As of date exceed their MonthlyHours.', False),
    ('Members under a quarter of plan', '''VAR A = [As of date]
VAR MK = FORMAT(A, "yyyy-MM")
RETURN IF(NOT ISBLANK(A), CALCULATE(COUNTROWS(FILTER(AvenueMembers,
	''' + ACTIVE_AT + ''' && NOT ISBLANK(RELATED(AvenuePlans[MonthlyHours]))
	&& CALCULATE([Hours used], REMOVEFILTERS('Date'), 'Date'[MonthKey] = MK) + 0 < 0.25 * RELATED(AvenuePlans[MonthlyHours]))), ''' + TEST + ''') + 0)''',
     'count', 'Hours', 'Active members on a plan whose hours used in the month of the As of date are under 25% of MonthlyHours.', False),
    ('Kitchen capacity hours', '[Days in period] * 24 * MAX(AvenueFacilities[MaxCompaniesInKitchen])', 'hours', 'Utilisation',
     'Days in period x 24 h x MaxCompaniesInKitchen (2): the kitchen is open 24 hours and takes two companies at once.', True),
    ('Kitchen occupancy', 'DIVIDE([Booked hours] + 0, [Kitchen capacity hours])', 'pct', 'Utilisation', 'Booked hours / kitchen capacity hours.', False),
    ('Equipment hours', 'CALCULATE(SUMX(BookingEquipment, RELATED(AvenueBookings[DurationHours])), KEEPFILTERS(AvenueBookings[Status] = "Approved"))',
     'hours', 'Utilisation', 'Hours of Approved bookings, counted once for each equipment id the booking lists.', False),
    ('Equipment in use %', 'DIVIDE([Equipment hours] + 0, CALCULATE(COUNTROWS(AvenueEquipment), AvenueEquipment[Active] = TRUE()) * [Days in period] * 24)',
     'pct', 'Utilisation', 'Equipment hours / (active equipment items x 24 h x days in period).', False),
    ('Busiest time', '''VAR T = [Today (ET)]
RETURN CALCULATE(
	VAR TopSlot = TOPN(1, SUMMARIZE(FILTER(AvenueBookings, AvenueBookings[Status] = "Approved"), AvenueBookings[Weekday], AvenueBookings[StartHour]), [Booked hours], DESC)
	RETURN MAXX(TopSlot, LEFT(AvenueBookings[Weekday], 3) & " " & FORMAT(TIME(AvenueBookings[StartHour], 0, 0), "h AM/PM")),
	REMOVEFILTERS('Date'), DATESBETWEEN('Date'[Date], T - 89, T))''', None, 'Utilisation',
     'Weekday and start hour with the most approved hours booked in the last 90 days (Eastern).', False),
    # ---- members
    ('Active members', '''VAR A = [As of date]
RETURN IF(NOT ISBLANK(A), CALCULATE(COUNTROWS(FILTER(AvenueMembers, ''' + ACTIVE_AT + ''')), ''' + TEST + ''') + 0)''',
     'count', 'Members', 'Members whose Status is Active today and whose JoinedDate (list Created) is on or before the As of date.', False),
    ('Active members on a plan', '''VAR A = [As of date]
RETURN IF(NOT ISBLANK(A), CALCULATE(COUNTROWS(FILTER(AvenueMembers, ''' + ACTIVE_AT + ''' && NOT ISBLANK(RELATED(AvenuePlans[MonthlyPrice])))), ''' + TEST + '''))''',
     'count', 'Members', 'Active members whose plan has a price.', True),
    ('Monthly recurring revenue', '''VAR A = [As of date]
RETURN IF(NOT ISBLANK(A), CALCULATE(SUMX(FILTER(AvenueMembers, ''' + ACTIVE_AT + '''), RELATED(AvenuePlans[MonthlyPrice])), ''' + TEST + ''') + 0)''',
     'money', 'Revenue', 'Sum of the plan PriceCents / 100 (bank price) of Active members joined by the As of date.', False),
    ('Revenue per member', 'DIVIDE([Monthly recurring revenue], [Active members on a plan])', 'money', 'Revenue',
     'Monthly recurring revenue / active members on a plan.', False),
    ('New members', '''CALCULATE(COUNTROWS(AvenueMembers), TREATAS(VALUES('Date'[Date]), AvenueMembers[JoinedDate]), ''' + TEST + ''') + 0''',
     'count', 'Members', 'Members whose JoinedDate (list Created, Eastern) is in the selection.', False),
    ('Net member growth', '''VAR A = [As of date]
RETURN IF(NOT ISBLANK(A), [Active members] - CALCULATE([Active members], REMOVEFILTERS('Date'), 'Date'[Date] <= EDATE(A, -1)))''',
     'count', 'Members', 'Active members on the As of date minus active members one month earlier.', False),
    ('Members who left', 'CALCULATE(COUNTROWS(AvenueMembers), KEEPFILTERS(AvenueMembers[Status] = "Inactive"), ' + TEST + ') + 0', 'count', 'Members',
     'Members whose Status is Inactive (no date of leaving is recorded, so this ignores the dates).', False),
    ('Members being onboarded', 'CALCULATE(COUNTROWS(AvenueMembers), KEEPFILTERS(AvenueMembers[Status] IN {"Invited", "Paid", "Onboarding"}), ' + TEST + ') + 0',
     'count', 'Members', 'Members whose Status is Invited, Paid or Onboarding.', False),
    ('Total members', 'CALCULATE(COUNTROWS(AvenueMembers), ' + TEST + ')', 'count', 'Members', 'All member rows.', False),
    ('Applicants in pipeline', '''VAR ActiveKeys = CALCULATETABLE(VALUES(AvenueMembers[MemberKey]), REMOVEFILTERS(AvenueMembers), AvenueMembers[Status] = "Active")
RETURN COUNTROWS(FILTER(AvenueApplicants, AvenueApplicants[Stage] IN {"PaymentPending", "Paid", "InviteNeeded", "Onboarding"} && NOT (AvenueApplicants[ApplicantKey] IN ActiveKeys))) + 0''',
     'count', 'Members', 'Applicants at PaymentPending, Paid, InviteNeeded or Onboarding whose e-mail is not an active member.', False),
    ('Members with a booking', 'CALCULATE(DISTINCTCOUNT(AvenueBookings[MemberKey]), KEEPFILTERS(AvenueBookings[Status] = "Approved"), KEEPFILTERS(AvenueMembers[Status] = "Active"))',
     'count', 'Members', 'Active members with at least one Approved booking in the selection.', False),
    ('Adoption %', 'DIVIDE([Members with a booking] + 0, [Active members])', 'pct', 'Members', 'Members with a booking / active members.', False),
    # ---- revenue (Stripe test mode until STR-06)
    ('Invoiced amount', 'DIVIDE(CALCULATE(SUM(AvenueInvoices[AmountDueCents]), KEEPFILTERS(NOT AvenueInvoices[Status] IN {"draft", "void"})), 100)',
     'money', 'Revenue', 'AmountDueCents / 100 of invoices not draft or void, by invoice date (Stripe test mode until STR-06).', False),
    ('Paid amount', 'DIVIDE(SUM(AvenueInvoices[AmountPaidCents]), 100)', 'money', 'Revenue', 'AmountPaidCents / 100 of all invoices, by invoice date.', False),
    ('Outstanding amount', 'DIVIDE(CALCULATE(SUMX(AvenueInvoices, AvenueInvoices[AmountDueCents] - AvenueInvoices[AmountPaidCents]), KEEPFILTERS(AvenueInvoices[Status] = "open")), 100)',
     'money', 'Revenue', '(AmountDueCents - AmountPaidCents) / 100 of invoices whose Status is open.', False),
    ('Collection rate', 'DIVIDE([Paid amount], [Invoiced amount])', 'pct', 'Revenue', 'Paid amount / invoiced amount.', False),
    ('Joining fees due', '[New members] * 500', 'money', 'Revenue',
     'New members x $500 Annual Membership Admin & Technology Fee (client onboarding letter, 3 Dec 2026). Expected, not invoiced; renewals not counted.', False),
    ('Storage income a month', 'DIVIDE(CALCULATE(SUM(AvenueStorageCases[MonthlyCents]), KEEPFILTERS(AvenueStorageCases[Status] = "Approved")), 100) + 0',
     'money', 'Revenue', 'MonthlyCents / 100 of storage cases whose Status is Approved (billed by hand).', False),
    ('Event quotes open', 'DIVIDE(CALCULATE(SUM(AvenueEventCases[QuoteCents]), KEEPFILTERS(AvenueEventCases[Status] IN {"Requested", "Approved"})), 100) + 0',
     'money', 'Revenue', 'QuoteCents / 100 of event cases Requested or Approved (not yet invoiced).', False),
    ('Event requests open', 'CALCULATE(COUNTROWS(AvenueEventCases), KEEPFILTERS(AvenueEventCases[Status] IN {"Requested", "Approved"})) + 0',
     'count', 'Revenue', 'Event cases Requested or Approved.', False),
    # ---- compliance (point in time: the As of date)
    ('Documents current', '''VAR A = [As of date]
RETURN IF(NOT ISBLANK(A), CALCULATE(COUNTROWS(AvenueMemberDocuments),
	''' + LIVE_DOC.replace('\n', '\n\t') + ''',
	KEEPFILTERS(ISBLANK(AvenueMemberDocuments[ExpiryDate]) || AvenueMemberDocuments[ExpiryDate] > A + 30)) + 0)''',
     'count', 'Compliance', 'Live documents (not superseded or rejected) issued by the As of date, with no expiry or one more than 30 days later.', False),
    ('Documents expiring in 30 days', '''VAR A = [As of date]
RETURN IF(NOT ISBLANK(A), CALCULATE(COUNTROWS(AvenueMemberDocuments),
	''' + LIVE_DOC.replace('\n', '\n\t') + ''',
	KEEPFILTERS(NOT ISBLANK(AvenueMemberDocuments[ExpiryDate]) && AvenueMemberDocuments[ExpiryDate] >= A && AvenueMemberDocuments[ExpiryDate] <= A + 30)) + 0)''',
     'count', 'Compliance', 'Live documents whose ExpiryDate is on the As of date or within the next 30 days.', False),
    ('Documents expired', '''VAR A = [As of date]
RETURN IF(NOT ISBLANK(A), CALCULATE(COUNTROWS(AvenueMemberDocuments),
	''' + LIVE_DOC.replace('\n', '\n\t') + ''',
	KEEPFILTERS(NOT ISBLANK(AvenueMemberDocuments[ExpiryDate]) && AvenueMemberDocuments[ExpiryDate] < A)) + 0)''',
     'count', 'Compliance', 'Live documents whose ExpiryDate is before the As of date.', False),
    ('Members blocked', '''VAR A = [As of date]
RETURN IF(NOT ISBLANK(A), CALCULATE(COUNTROWS(FILTER(AvenueMembers, ''' + ACTIVE_AT + '''
	&& CALCULATE(COUNTROWS(AvenueMemberDocuments), ''' + LIVE_DOC.replace('\n', ' ') + ''',
		KEEPFILTERS(NOT ISBLANK(AvenueMemberDocuments[ExpiryDate]) && AvenueMemberDocuments[ExpiryDate] < A)) > 0)), ''' + TEST + ''') + 0)''',
     'count', 'Compliance', 'Active members with at least one live expired document on the As of date (the booking flow declines them).', False),
    ('Compliant members %', 'DIVIDE([Active members] - [Members blocked], [Active members])', 'pct', 'Compliance',
     'Active members with no expired document / active members.', False),
    ('Document status', '''VAR N = COUNTROWS(AvenueMemberDocuments)
VAR E = MAX(AvenueMemberDocuments[ExpiryDate])
VAR T = [Today (ET)]
RETURN IF(N > 0, IF(NOT ISBLANK(E) && E < T, "✕ Expired", IF(NOT ISBLANK(E) && E <= T + 30, "◷ Expiring", "✓ Current")))''', None, 'Compliance',
     'Per document row: Expired (before today), Expiring (within 30 days), Current (later or no expiry).', False),
    ('Document status colour', '''VAR E = MAX(AvenueMemberDocuments[ExpiryDate])
VAR T = [Today (ET)]
RETURN IF(NOT ISBLANK(E) && E < T, "#B42318", IF(NOT ISBLANK(E) && E <= T + 30, "#B54708", "#067647"))''', None, 'Compliance',
     'Helper: colour for Document status.', True),
    # ---- report text
    ('Data note', '''VAR Picked = IF(ISFILTERED('Data source'[Kind]) && HASONEVALUE('Data source'[Kind]), VALUES('Data source'[Kind]))
VAR TB = CALCULATE(COUNTROWS(AvenueBookings), REMOVEFILTERS('Data source'), AvenueBookings[DataKind] = "Test data")
VAR AB = CALCULATE(COUNTROWS(AvenueBookings), REMOVEFILTERS('Data source'))
VAR TM = CALCULATE(COUNTROWS(AvenueMembers), AvenueMembers[DataKind] = "Test data")
VAR AM = COUNTROWS(AvenueMembers)
RETURN SWITCH(Picked,
	"Live data", "Live data only: test bookings and test members are hidden.",
	"Test data", "Test data only: demo-, gaptest- and internal test accounts.",
	"Live and test data: " & FORMAT(TB + 0, "#,0") & " of " & FORMAT(AB + 0, "#,0") & " bookings and " & FORMAT(TM + 0, "#,0") & " of " & FORMAT(AM + 0, "#,0") & " members are test data. Pick Live data to hide them.")''',
     None, 'Helpers', 'Footnote: which data the page shows, and how much of it is test data.', False),
    ('Avenue wordmark', None, None, 'Helpers', None, False),   # kept verbatim from the model file
]

# ---- generated: card values, month-ago comparisons, scorecard -----------------------------------------------------
def card_now(m):
    return (f'{m} now', f'VAR T = [Today (ET)]\nRETURN CALCULATE([{m}], REMOVEFILTERS(\'Date\'), {MTD})', UNIT[m], 'Cards',
            f'{m} for this month so far (to today, Eastern); point-in-time KPIs are measured today.', False)

def delta_text(unit, d, cur, prev):
    if unit in ('pct', 'min'):
        num = f'FORMAT(ABS({d}) * 100, "#,0.0") & " pts"' if unit == 'pct' else f'FORMAT(ABS({d}), "#,0.0") & " min"'
        return (f'IF(ISBLANK({cur}) || ISBLANK({prev}), "No figure a month ago", '
                f'IF({d} > 0, "▲ ", IF({d} < 0, "▼ ", "● ")) & {num} & " vs a month ago")')
    fmt = {'money': '"$#,0"', 'count': '"#,0"', 'hours': '"#,0.0"'}[unit]
    suffix = ' & " h"' if unit == 'hours' else ''
    return f'IF({d} > 0, "▲ ", IF({d} < 0, "▼ ", "● ")) & FORMAT(ABS({d}), {fmt}){suffix} & " vs a month ago"'

def colour(better, d):
    good, bad, flat = '"#067647"', '"#B42318"', '"#667085"'
    if better == 'Higher': return f'IF({d} > 0, {good}, IF({d} < 0, {bad}, {flat}))'
    if better == 'Lower': return f'IF({d} < 0, {good}, IF({d} > 0, {bad}, {flat}))'
    return flat

def card_vs(m):
    u, b = UNIT[m], BETTER[m]
    head = (f"VAR T = [Today (ET)]\nVAR P = EDATE(T, -1)\n"
            f"VAR Cur = CALCULATE([{m}], REMOVEFILTERS('Date'), {MTD})\n"
            f"VAR Prev = CALCULATE([{m}], REMOVEFILTERS('Date'), {PREV})\n"
            f"VAR D = Cur + 0 - (Prev + 0)\n")
    blank_ok = u in ('pct', 'min')
    text = head + 'RETURN ' + delta_text(u, 'D', 'Cur', 'Prev')
    col = head + 'RETURN ' + (f'IF(ISBLANK(Cur) || ISBLANK(Prev), "#667085", {colour(b, "D")})' if blank_ok else colour(b, 'D'))
    return [(f'{m} vs a month ago', text, None, 'Cards',
             f'{m} this month so far vs the same days last month (point-in-time KPIs: today vs the same day last month).', False),
            (f'{m} vs a month ago colour', col, None, 'Cards', 'Helper: green when the change is good, red when bad, grey when flat.', True)]

def scorecard():
    branches = ',\n\t'.join(f'"{label}", [{m}]' for label, m, *_ in KPIS)
    value = f"SWITCH(SELECTEDVALUE('KPI list'[KPI]),\n\t{branches})"
    fmt = lambda v: (f'SWITCH(U, "money", FORMAT({v} + 0, "$#,0"), "count", FORMAT({v} + 0, "#,0"), '
                     f'"hours", FORMAT({v} + 0, "#,0.0") & " h", '
                     f'"pct", IF(ISBLANK({v}), "n/a", FORMAT({v}, "0.0%")), "min", IF(ISBLANK({v}), "n/a", FORMAT({v}, "#,0.0") & " min"))')
    head = "VAR U = SELECTEDVALUE('KPI list'[Unit])\n"
    return [
        ('KPI value', value, '#,0.00', 'Scorecard', 'The KPI named on the KPI list row, in the current filter context.', True),
        ('KPI value now', f"VAR T = [Today (ET)]\nRETURN CALCULATE([KPI value], REMOVEFILTERS('Date'), {MTD})", '#,0.00', 'Scorecard',
         'KPI value for this month so far.', True),
        ('KPI value a month ago', f"VAR T = [Today (ET)]\nVAR P = EDATE(T, -1)\nRETURN CALCULATE([KPI value], REMOVEFILTERS('Date'), {PREV})",
         '#,0.00', 'Scorecard', 'KPI value for the same days last month.', True),
        ('KPI now', head + 'VAR V = [KPI value now]\nRETURN IF(HASONEVALUE(\'KPI list\'[KPI]), ' + fmt('V') + ')', None, 'Scorecard',
         'This month so far (point-in-time KPIs: today), formatted.', False),
        ('KPI a month ago', head + 'VAR V = [KPI value a month ago]\nRETURN IF(HASONEVALUE(\'KPI list\'[KPI]), ' + fmt('V') + ')', None, 'Scorecard',
         'Same days last month (point-in-time KPIs: the same day last month), formatted.', False),
        ('KPI change', head + '''VAR C = [KPI value now]
VAR P = [KPI value a month ago]
VAR D = C + 0 - (P + 0)
VAR Arrow = IF(D > 0, "▲ ", IF(D < 0, "▼ ", "● "))
RETURN IF(HASONEVALUE('KPI list'[KPI]), SWITCH(U,
	"money", Arrow & FORMAT(ABS(D), "$#,0"),
	"count", Arrow & FORMAT(ABS(D), "#,0"),
	"hours", Arrow & FORMAT(ABS(D), "#,0.0") & " h",
	"pct", IF(ISBLANK(C) || ISBLANK(P), "n/a", Arrow & FORMAT(ABS(D) * 100, "#,0.0") & " pts"),
	"min", IF(ISBLANK(C) || ISBLANK(P), "n/a", Arrow & FORMAT(ABS(D), "#,0.0") & " min")))''', None, 'Scorecard',
         'Change from a month ago, with an arrow.', False),
        ('KPI change colour', head + '''VAR C = [KPI value now]
VAR P = [KPI value a month ago]
VAR D = C + 0 - P
VAR B = SELECTEDVALUE('KPI list'[Better])
RETURN IF((U IN {"pct", "min"}) && (ISBLANK(C) || ISBLANK(P)), "#667085",
	IF((D > 0 && B = "Higher") || (D < 0 && B = "Lower"), "#067647",
	IF((D < 0 && B = "Higher") || (D > 0 && B = "Lower"), "#B42318", "#667085")))''', None, 'Scorecard',
         'Helper: green when the change is good for the business, red when bad, grey otherwise.', True),
    ]

# ---- TMDL output -------------------------------------------------------------------------------------------------
def q(name):
    return name if re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*', name) else "'" + name.replace("'", "''") + "'"

def measure(name, dax, unit, folder, desc, hidden):
    out = [f'\t\t/// {desc}'] if desc else []
    if '\n' in dax:
        body = '\n'.join('\t\t\t\t' + l for l in dax.split('\n'))
        out.append(f'\t\tmeasure {q(name)} = ```\n{body}\n\t\t\t\t```')
    else:
        out.append(f'\t\tmeasure {q(name)} = {dax}')
    if unit: out.append(f'\t\t\tformatString: {FMT.get(unit, unit)}')
    if hidden: out.append('\t\t\tisHidden')
    out.append(f'\t\t\tdisplayFolder: {folder}')
    return '\n'.join(out)

def m_text(s):
    return '"' + s.replace('"', '""') + '"'

def block(wordmark):
    ms = []
    for row in BASE:
        if row[0] == 'Avenue wordmark':
            ms.append(wordmark); continue
        ms.append(measure(*row))
    for m in CARD_MEASURES:
        ms.append(measure(*card_now(m)))
        for row in card_vs(m): ms.append(measure(*row))
    for row in scorecard(): ms.append(measure(*row))
    rows = ',\n'.join(f'\t\t\t\t\t\t{{{i + 1}, {m_text(s)}, {m_text(label)}, {m_text(mean)}, {m_text(u)}, {m_text(b)}}}'
                      for i, (label, m, s, u, b, mean) in enumerate(KPIS))
    col = lambda n, t, extra='': (f'\t\tcolumn {n}\n\t\t\tdataType: {t}\n' + extra + f'\t\t\tsummarizeBy: none\n\t\t\tsourceColumn: {n}\n')
    return ('\ttable Measures\n\n' + '\n\n'.join(ms) + '\n\n'
            '\t\tcolumn Placeholder\n\t\t\tdataType: string\n\t\t\tisHidden\n\t\t\tsummarizeBy: none\n\t\t\tsourceColumn: Placeholder\n\n'
            '\t\tpartition Measures = m\n\t\t\tmode: import\n\t\t\tsource = ```\n'
            '\t\t\t\t\t#table(type table [Placeholder = text], {})\n\t\t\t\t\t```\n\n'
            '\t/// One row per KPI on the Scorecard page (generated by powerbi/measures.py from KPIS). Definitions: powerbi/KPI_SPEC.md.\n'
            "\ttable 'KPI list'\n\n"
            + col('Order', 'int64', '\t\t\tformatString: 0\n\t\t\tisHidden\n') + '\n'
            + col('Section', 'string') + '\n'
            + col('KPI', 'string', '\t\t\tsortByColumn: Order\n') + '\n'
            + col('Meaning', 'string') + '\n'
            + col('Unit', 'string', '\t\t\tisHidden\n') + '\n'
            + col('Better', 'string', '\t\t\tisHidden\n') + '\n'
            "\t\tpartition 'KPI list' = m\n\t\t\tmode: import\n\t\t\tsource = ```\n"
            '\t\t\t\t\t#table(type table [Order = Int64.Type, Section = text, KPI = text, Meaning = text, Unit = text, Better = text], {\n'
            + rows + '\n\t\t\t\t\t})\n\t\t\t\t\t```\n\n'
            "\t/// Live data / Test data: the 'Data shown' slicer on every page. Fact tables relate to it through their DataKind column;\n"
            '\t/// member measures apply it with TREATAS (a relationship to AvenueMembers would make the filter paths ambiguous).\n'
            "\ttable 'Data source'\n\n"
            + col('Kind', 'string') + '\n'
            "\t\tpartition 'Data source' = m\n\t\t\tmode: import\n\t\t\tsource = ```\n"
            '\t\t\t\t\t#table(type table [Kind = text], {{"Live data"}, {"Test data"}})\n\t\t\t\t\t```\n\n')

if __name__ == '__main__':
    path = ROOT / 'avenue.model.tmdl'
    tm = path.read_text(encoding='utf-8')
    a, b = tm.index('\ttable Measures\n'), tm.index('\ttable Date\n')
    region = tm[a:b]
    i = region.index("\t\t/// Report wordmark")
    j = region.index('displayFolder: Helpers', i) + len('displayFolder: Helpers')
    wordmark = region[i:j]
    new = block(wordmark)
    path.write_text(tm[:a] + new + tm[b:], encoding='utf-8')
    (ROOT / 'apply_measures.tmdl').write_text('createOrReplace\n\n' + new, encoding='utf-8')
    n = new.count('\t\tmeasure ')
    print(f'{n} measures, {len(KPIS)} KPIs, {len(CARD_MEASURES)} card measures -> avenue.model.tmdl, apply_measures.tmdl')
