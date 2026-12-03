# Client documents of 3 Dec 2026: note, interpretation and mapping

Source: four documents supplied by the developer on 3 Dec 2026 (`.docx` originals in this folder, text extraction in the `.md` files; the `.docx` XML was opened to check every table and the 29 Nov comparison).
Written 3 Dec 2026. "Interpretation" lines are this note's reading of the document. Where an interpretation is a judgement it says **[JUDGEMENT]**; each one is reversible and listed again in section 6. Nothing here is a client decision unless the document says it.

Questions raised by these documents are logged in `docs/DECISIONS_AND_OPEN_QUESTIONS.md` as **Q-D1 … Q-D11** (source "client document 3 Dec 2026"). Checklist items not put in front of members are listed verbatim in [CHECKLIST_ITEMS_TO_REVIEW.md](CHECKLIST_ITEMS_TO_REVIEW.md).

---

## 1. Member Check-In & Food Safety Compliance Checklist (replaced entry and exit) — `Flavors_Member_CheckIn_Food_Safety_Checklist__replaced_entry_and_exit___1_`

### 1.1 Difference from the 29 Nov version (`references/client-2026-11-29/…replaced_entry_and_exit_.txt`)
Compared item by item (105 items, numbers, sections, answer columns, CRITICAL marks) and line by line on the full text.

| # | Difference | Real change? |
|---|---|---|
| 1 | Items 1–105: same numbers, same sections, same wording, same answer columns (YES/NO, Pass/Fail/N/A, Temp + Pass/Fail), same 44 CRITICAL marks. | No change |
| 2 | Item 92 shows the dumpster keypad code in full. The 29 Nov text file in this repository has it as "[withheld]". | The 29 Nov file was redacted in this repository (no codes in the repo), so no client change can be proven. The code stays out of Avenue and the repo (Q-S1). |
| 3 | Intro paragraphs present in the 3 Dec extraction and missing from the 29 Nov text file: the "This checklist combines…" opening; the Part 1, 1C, 1D, Part 2, Part 3, 3C and 3G notes; the "Flavors 3-Step Cleaning Protocol — Reference…" box title. | Extraction difference only (the 29 Nov text dropped the first paragraph of two-cell boxes). Treated as content of both versions. |
| 4 | Item 43 uses "/" in the markdown extraction; the `.docx` uses "|" like 29 Nov. | Extraction artefact; the `.docx` wording ("|") is used. |

**Result: the 3 Dec member checklist is the same document as 29 Nov.** What changes in Avenue is not the content but how faithfully it is shown: the rows loaded on 1 Dec were the portal's re-worded copy (dashes removed, sentence-case section names, "Item is clean…" re-phrasings) and the developer now wants the document's own words and its table layout.

### 1.2 Every point, in order
Header: "FLAVORS CULINARY HUB / Member Check-In & Food Safety Compliance Checklist / Avenue Platform by B Street HQ / Complete at every session — Entry through Exit / All items required".

Intro rules (verbatim):
- "This checklist combines your Facility Entry requirements, Food Safety Compliance verification, and Facility Exit procedures into one complete session record. Complete items in order — facility condition checks come first, food safety controls second, and exit/shutdown last."
- "Each item will appear as a prompted question in the Avenue app. Answer every item before proceeding."
- "Critical items (●) must be resolved before any food preparation begins. If a critical item cannot be corrected, notify Flavors staff immediately and do not proceed."
- "Your sign-in and sign-out times are logged automatically by Avenue. This checklist is tied to your session record."
- "⚠ This checklist does not replace the Flavors Food Compliance Checklist maintained by the Kitchen Operations Specialist. It is your individual member record."
- Interpretation: every shown item needs an answer; a CRITICAL item answered NO/Fail must be resolved or reported to staff; times come from Avenue, not from the member. Avenue: answers required before Send; a critical NO needs a note and is flagged (existing behaviour, `checklistModel.ts`); check-in/out times are the submission times.

MEMBER SESSION INFORMATION (fields): Member / Business Name; Date; Avenue Check-In Time (auto-logged); Food Service Manager on Duty; FSM Cert #; Permit / License #; Menu / Products Being Prepared Today; HACCP Plan Required? ☐ Yes — on file in Avenue ☐ No ☐ N/A.
- Interpretation: name, date and check-in time are known to Avenue (shown, not typed). FSM on duty, FSM cert #, permit/licence # and menu are typed each session. HACCP: client decision 2 Dec 2026 = always required, not asked; the record says "Yes, on file in Avenue" (unchanged).

PART 1 — FACILITY ENTRY & CONDITION CHECK — note: "Complete all items in Part 1 before unpacking food or beginning any food prep. These checks confirm the facility was left in proper condition and is ready for your session."
- 1A SIGN-IN & AVENUE CHECK-IN, columns ✓ / # / Item / Question / Response / Notes, items 1–3 (YES/NO; 3 CRITICAL).
- 1B DRESS CODE & PERSONAL READINESS, items 4–10 (YES/NO; 7, 8, 9 CRITICAL).
- 1C PRE-SESSION WALK-THROUGH — FACILITY SURFACES & CLEANLINESS, note "Conduct a full walk-through of your assigned kitchen area before unpacking food. Note any cleaning or equipment issues. These items verify the facility was left correctly by the prior operator.", items 11–27 (Result: Pass/Fail/N/A; 17, 18, 26 CRITICAL).
- 1D EQUIPMENT & TEMPERATURE — PRE-SESSION VERIFICATION, note "Log the refrigerator temperature now — before you store or retrieve any food. This is your pre-session reading. A second reading is required at exit.", items 28–29 (Temp ___°F + Pass/Fail, CRITICAL), 30–31 (YES/NO; 31 CRITICAL).

PART 2 — FOOD SAFETY COMPLIANCE (BEFORE FOOD PREP BEGINS) — note "Part 2 must be completed before any food touches any surface. These items verify your food safety systems are active and correct for today's operation. ⚠ Critical items must be corrected before proceeding. If a critical item cannot be resolved, stop and notify Flavors staff immediately."
- 2A HANDWASHING — PRE-PREP VERIFICATION 32–34 (YES/NO; 32, 33 CRITICAL).
- 2B GLOVE USE & BARE-HAND CONTACT 35–37 (YES/NO; all CRITICAL).
- 2C PROBE THERMOMETER & TEMPERATURE CONTROL 38–44 (Pass/Fail/N/A; 38, 39, 41, 42 CRITICAL; 40 asks a calibration reading in °F).
- 2D FOOD SOURCE & PROPER STORAGE 45–49 (YES/NO; 45, 46, 47 CRITICAL).
- 2E CROSS-CONTAMINATION & SANITIZER CONTROLS 50–56 (Pass/Fail/N/A; 50, 52, 53, 54 CRITICAL; 54 asks a reading in ppm).
- 2F ALLERGEN AWARENESS 57–59 (YES/NO; 57 CRITICAL).
- 2G HACCP PLAN & FOOD SAFETY SYSTEMS (IF APPLICABLE) 60–63 (YES/NO; 61 CRITICAL). Interpretation: always asked, since a HACCP plan is always required (client, 2 Dec).
- 2H PEST ACTIVITY & FOOD SAFETY ENVIRONMENT 64–70 (YES/NO; 64–68 CRITICAL).
- Box "Flavors 3-Step Cleaning Protocol — Reference Before Cleaning Any Surface or Equipment: STEP 1 (Wash) GREEN bucket, hot soapy water, green scouring pad. STEP 2 (Rinse) RED bucket, clean water, paper towels. STEP 3 (Sanitize) spray disinfectant sanitizer. Soap and sanitizer above the 3-compartment sink; spare spray bottles above the sink if the mop-closet ones are empty. Floor Cleaning Solution, Degreaser, Disinfectant in the Mop Sink Closet." Interpretation: reference text, not a question. Avenue: shown as a reference box after 2H and linked from 3C.

PART 3 — EXIT, CLEANING & FACILITY SHUTDOWN — note "Complete all items in Part 3 before checking out in the Avenue app. Your deposit (if applicable) and facility access record are tied to the condition of the space at exit and the accuracy of your departure time. ⚠ Do not check out in Avenue until all items below are complete. Checking out before finishing leaves the facility in a non-compliant state and will be flagged."
- 3A SECURE & LABEL ALL FOOD ITEMS 71–74 (YES/NO; 71, 72 CRITICAL).
- 3B EQUIPMENT SHUTDOWN 75–80 (YES/NO; 75, 76 CRITICAL).
- 3C CLEANING — SURFACES, EQUIPMENT & SINKS, note "Use the Flavors 3-Step Cleaning Protocol (Wash → Rinse → Sanitize) for all surfaces and equipment. Reference the protocol box in Part 2 if needed.", 81–88 (Pass/Fail/N/A).
- 3D FLOOR CLEANING 89–91 (Pass/Fail/N/A; 90 CRITICAL).
- 3E TRASH, LINENS & SHARED SUPPLIES 92–97 (YES/NO; 93 CRITICAL). 92 contains the dumpster keypad code.
- 3F EXIT TEMPERATURE VERIFICATION 98–99 (Temp ___°F + Pass/Fail; 98 CRITICAL).
- 3G IF YOU ARE THE LAST PERSON ON-SITE, note "If you are the last member in the facility after the Kitchen Operations Specialist has departed, the following items are YOUR responsibility before you exit. ⚠ Flavors is a 24/7 facility. If you are the last person on-site, you are responsible for facility security until the next person arrives." 100–103 (YES/NO; 101, 103 CRITICAL). Interpretation: these items apply only to the last person on-site. **[JUDGEMENT]** Avenue shows the section's own heading as a tick box ("I am the last person on-site"); its items are asked only when ticked, and the answer travels as an Info line. Without this a member who is not last would have to answer YES/NO to items that do not apply (the column has no N/A).
- 3H AVENUE APP CHECK-OUT 104–105 (YES/NO; both CRITICAL).

MEMBER ATTESTATION & SESSION SIGN-OFF: "By signing below, I attest that:" five statements (completed truthfully; left the kitchen clean following Flavors adopted Standard Operating Procedures; accurate check-in/check-out times; all food safety protocols followed, no critical violation unresolved; inaccurate reporting may affect membership standing and compliance record). Fields: Member Name, Business Name, Member Signature, FSM Signature (if different), Check-In Time (Avenue), Check-Out Time (Avenue). Footer: "This record is submitted automatically to Avenue upon check-out. It is tied to your session, your compliance record, and your membership standing."
- Interpretation: the attestation is the Send step of the Leaving checklist. Name, business and times come from Avenue; signature = typed full name (existing); FSM signature optional.

### 1.3 Which items members are asked
Developer, 3 Dec: leave out items that make no sense to ask a member at that moment. Left out: **1, 2, 3, 102, 103, 104, 105** (all are things Avenue itself records or enforces, or advice with no answer). Every other item is kept with the document's exact wording. Details and reasons: [CHECKLIST_ITEMS_TO_REVIEW.md](CHECKLIST_ITEMS_TO_REVIEW.md). Kept: Arriving 67 (items 4–70), Leaving 31 (items 71–101). Item numbers shown are the document's numbers.

---

## 2. KOS Daily Operations Checklist — `Flavors_KOS_Daily_Operations_Checklist__1_`

Compared line by line with the 29 Nov text: **identical**, except task 24 which shows the dumpster code in full (29 Nov file: "[withheld]", the repository's redaction). Interpretation: staff-only checklist ("Flavors-Owned Facility Procedures / Completed Once Per KOS Shift"); members never see it. Avenue: `AvenueStaffChecklistItems` KOS 70 rows (loaded 30 Nov, active since 1 Dec) already hold it; task 24 keeps "keypad code held by Flavors staff". **No data change.** The staff app's KOS screen is not part of this member task.

---

## 3. Onboarding Required Documents — `Flavors_Onboarding_Required_Documents__1_`

Compared with 29 Nov: same items; the 3 Dec extraction additionally shows the first guidance line of each box (extraction difference, not new content).

Every point, in order (verbatim where it is a rule or a required item):
- Rule: "All documents must be submitted and verified prior to activation." "All items marked REQUIRED — ALL documents must be submitted by every new member regardless of membership type. Items marked REQUIRED — MOBILE ONLY apply exclusively to food truck, trailer, and mobile food service operators. All documents must be uploaded into the Avenue platform and verified by the Flavors Admin Team before your membership is activated."
- A-1 "Government-Issued Photo ID — Driver's License (Front & Back)" — front and back; "Both front and back are required. Partial submissions will not be accepted."
- A-2 "Worker's Compensation — Exclusion Certificate OR Certificate of Compliance" via MD WCC (comphub.wcc.state.md.us/web/); Option A waiving (exclusion certificate) or Option B active policy ("Copy of Workers Compensation Insurance", Certificate of Compliance from the carrier); "You must submit ONE of the two options above. Membership activation will not proceed until Worker's Compensation status is verified."
- A-3 "Food Service Manager (FSM) Certificate AND Card- these are 2 separate uploads"; "If you do not yet have your FSM Certificate or Card, notify the Flavors Admin Team before submitting your application."
- A-4 "Good Standing Screenshot — MD Business Express" (egov.maryland.gov/BusinessExpress/EntitySearch/Search), screenshot showing business name, entity ID and 'Good Standing'.
- A-5 "Business Insurance — Certificate of Insurance (COI) with Flavors, LLC as Additional Insured", minimums: Each Occurrence — Bodily Injury & Property Damage $2,000,000; Personal and Advertising Injury $2,000,000; General Aggregate $2,000,000; Products / Completed Operations Aggregate $2,000,000; Fire Damage Legal Liability $300,000; Medical Payments (any one person) $10,000. "COIs that do not list Flavors, LLC as Additional Insured OR do not meet the minimum coverage amounts will be rejected."
- 6 "Create an account at Home - CIVICS and provide login details so that we can submit permit compliance documents on their behalf"
- 7 "Completed HACCP Intake Questionnaire (attached)"; 8 "Food Service Manager Certificate"; 9 "FSM Card (if you don't have your card, please let me know so we can get your training certified)."; 10 "Business Logo"; 11 "Copy of Menu".
- Section B (mobile only): M-1 "Food Truck / Trailer Vehicle Registration" (current, matches the vehicle; expired not accepted); M-2 "License Plate Number" ("may be entered directly into your Avenue member profile or submitted as part of your vehicle registration document"); M-3 "Labeled Floor Plan of Food Truck / Trailer" (PDF, PNG, JPG or professionally drawn; unlabeled/illegible returned).
- Summary table lists 1–5 and M-1–M-3 only. Activation policy: "Membership activation on the Avenue platform will not occur until ALL required documents have been submitted, reviewed, and approved by the Flavors Admin Team. … Documents with expired dates, missing coverage amounts, or incorrect Additional Insured designations will not be accepted."

Interpretation: 8 and 9 repeat A-3 (one certificate upload, one card upload). Item 6 asks the member to hand over the login of their county CIVICS/Momentum account: Avenue never collects passwords (hard constraint), so it is shown as an instruction to give the login to Flavors directly, not as an upload (Q-D9). M-2 can be inside M-1 (already the Avenue rule: Id 13 inactive).

**No change to `AvenueRequiredDocTypes`.** The 14 active rows already hold this document (Ids 8–12, 14, 15 from it; Ids 1–7 from the client sheet). Still open from 29 Nov: Ids for "County food permit" and "Food handler card" are not in this document (Q-S2). Portal wording is changed to the document's own titles (section 5).

---

## 4. New Member Onboarding — `New_Member_Onboarding__1_`

The document is three e-mail templates (with sample names in them: a mobile applicant, an emerging applicant, a dining-room quote). The sample names, company names and the private folder link are **not** copied into Avenue. Phone numbers in it are Flavors' own contact lines; they are not added to Avenue (the portal's support route is Q-13).

### 4.1 Membership requirements
- "Memberships require you to have a registered business in the State of Maryland, be in Good Standing, have an active EIN number, and have business insurance to utilize the kitchen-more details to follow." Register: businessexpress.maryland.gov/start/register-a-business-in-maryland "if you are not already registered".
  - Interpretation: four conditions to use the kitchen. Avenue: shown on Join as "Before you join"; checked through the Good Standing screenshot and COI uploads. The EIN has no upload in the Required Documents checklist but this template asks for a "Copy of EIN Letter" (conflict, Q-D7).
- "Private Folder to Upload Required Documents: TBD upon payment to begin onboarding" / "xxx". Interpretation: replaced by Avenue's Documents page (the required-documents document says uploads go into Avenue). Information only.

### 4.2 Plans and prices
| Point (verbatim) | Interpretation | Avenue now | Change |
|---|---|---|---|
| "New Member Type: Mobile- Emerging-10 (includes eligibility to apply for your Food Service Facility Permit)" and "Flavors: Mobile Membership: $600/month (Mobile- Emerging-10)" | Mobile plan with 10 hours a month, $600 a month, paid to Flavors. Holding it lets the member apply for a county Food Service Facility (Mobile Unit) permit. No extra-hour rate is given for mobile here. | `AvenuePlans` "Mobile Kitchen-10": $600, 10 h, extra $55/h (client sheet) | Price and hours agree. Name differs ("Mobile- Emerging-10" vs "Mobile Kitchen-10"): no rename (members are assigned by PlanId), Q-D2. Extra rate $55 kept (sheet), not contradicted. |
| "Flavors: Kitchen Membership: $1,175 month for Custom Emerging-15 (15-hours per month). Additional hours are added at $75/hr or you may scale up to the next tier, whichever is less expensive." | A custom Emerging tier: $1,175 a month for 15 hours; each hour over 15 costs $75; Flavors will move the member up a tier instead when that is cheaper. "Custom" = made for this applicant, not a public plan. | Not in `AvenuePlans` | **Added** as plan `custom emerging-15` ("Custom Emerging-15"), $1,175, 15 h, $75/h, group Emerging, **OpenToNew = No** [JUDGEMENT: custom, so staff assign it; Join does not offer it]. Card price = price × 1.03 by the existing card-fee rule (Q-M1). "Whichever is less expensive" is not automated: shown as text on Membership (Q-D3). |
| "Here are our base memberships: https://flavorsculinaryhub.com/memberships/commercial-kitchen-membership/" | The public price list. | Plans come from the client sheet | Not read (outside the supplied documents); Q-D2 asks whether it matches `AvenuePlans`. |
| "Membership rates will be increasing on 1/1/2027 so I'd love to get you in at the current rates." | Prices go up on 1 Jan 2027; members who join before keep "current rates" (wording suggests). New prices not given. | Plans have no dates | No change. Q-D1 (new prices, and whether joiners before 1/1/2027 keep today's price). |

### 4.3 Fees at onboarding ("initial investment to include all fees to get started", Step 1)
| Point (verbatim) | Interpretation (who pays whom, how often, when) | Avenue behaviour |
|---|---|---|
| "Flavors: Annual Membership Onboarding & Technology Fee: $500" / "Flavors: Annual Membership Admin & Technology Fee: $500" | $500 paid to Flavors once a year, first at joining. Same fee under two names. | Shown on Join (plan step and review) and Membership as "Annual Admin & Technology Fee $500, paid to Flavors". **Not charged by Avenue's checkout**: the document says a link is provided ("Link will be provided once membership and amenities are selected"); whether Avenue's Stripe checkout should add it, and the renewal date, are Q-D4. |
| "Registration begins once your Mobile Membership and Annual Admin & Tech Fee have been paid" / "Onboarding and Registration begins once your Initial Membership and Annual Admin & Tech Fee have been paid" | Onboarding (document review, permit work) starts only after both the first membership payment and the $500 fee are paid. | Shown as step 1 of "How joining works". Avenue cannot see an off-platform fee payment; staff move the applicant on (existing staff step). Q-D4. |
| "Flavors: HACCP Development Fee: $500 (if you don't already have one)- required by the Health Department" + "If you need the HACCP Plan developed us, please use this link … HACCP Plan Payment Link" + "If you already have a HACCP Plan, we can use your current plan for submission." | One-time $500 to Flavors, only if the member has no HACCP plan and Flavors writes one. Paid by a separate payment link. | Shown as an optional one-time fee "only if Flavors writes your HACCP plan". Not charged in Avenue; the link was not supplied (Q-D5). |
| "Prince George's County Health Department: Prince George's County Annual Permit Fee: $508.20 (paid to Prince George's County upon submittal of documents)" — "Food Service Facility Mobile Unit" | Mobile members: $508.20 a year, paid to the county (not Flavors) when the permit application is submitted. | Information only, labelled "paid to Prince George's County", mobile plans. |
| "Prince George's County Annual Permit Fee: $1,003 … High-Priority Food Service Facility: $1,003- Annually" + definition: "typically a healthcare facility or a facility that serves potentially hazardous food that is prepared a day or more in advance. They use food preparation methods that require the food to pass through temperature ranges of 41°F to 135°F two or more times before service, such as cooking, cooling, and reheating." | Kitchen (non-mobile) members in this example: $1,003 a year to the county for a High-Priority permit. Which county category applies depends on the food; the county decides. | Information only, "paid to Prince George's County"; the definition is shown. Whether every kitchen member is High-Priority: Q-D6. |
| "Food Service Manager's Card: $153 (paid to Prince George's County upon submittal of documents, if you don't already have one)" + "If you need to upgrade to Food Service Manager's Certification (required for your permit) … In Person: Events - Restaurant Association of Maryland; Online: https://www.servsafe.com/ServSafe-Manager" | $153 to the county, only for a member without the card. The FSM certification itself is required for the permit; courses listed. | Information only. ServSafe link shown; the Restaurant Association line is shown as text (no URL in the document). |
| "WSSC: Fats, Oils, and Grease (FOG) Fee: $220 (if required by WSSC, this will be collected after the permit has been approved)" | $220 to WSSC (the water utility), only if WSSC requires it, after the permit is approved. Who collects it is not explicit. | Information only. Q-D6. |

### 4.4 Storage rates ("Food Storage Rates OPTIONAL")
Text: "If you have a need for [kitchen hours,] private refrigerator, dry storage, and/or freezer, we can provide a bundle[d] rate." Monthly: "Half Door Refrigerator: $250 per door- each door includes 2 shelves inside"; "Full Refrigerator [or Freezer]: $400 per door or $700 full unit - each door includes 4 shelves inside"; Dry Storage: "$250 for the single lockable unit or $135 for a single shelf"; "$450 for the double lockable unit or $235 for a single shelf". Daily: "Dry Storage: $50/day (1 Shelf)"; "Cold Storage: $75/day (1 Shelf)". (The mobile template says "Full Refrigerator"; the emerging template "Full Refrigerator or Freezer".)

Interpretation:
- Storage is optional and private (only the renter's food), separate from the complimentary reach-in fridge every booking gets during the booking.
- **Half-door refrigerator**: one half-height door of a refrigerator, 2 shelves, $250 a month per door.
- **Full refrigerator or freezer**: one full-height door, 4 shelves, $400 a month per door; or the whole unit for $700 a month. [JUDGEMENT] a full unit has two doors (2 × $400 = $800 > $700, so the unit price is a discount).
- **Dry storage** (ambient shelving for packaged, non-refrigerated food in the dry-storage area, lockable): single lockable unit $250 a month, or one shelf of it $135; double lockable unit $450 a month, or one shelf of it $235. [JUDGEMENT] "$235 for a single shelf" belongs to the double unit (a larger shelf); it could also be a typo for "$235 for two shelves" (Q-D8).
- **Daily**: dry storage $50 a day for one shelf; cold storage $75 a day for one shelf. [JUDGEMENT] "cold" = a refrigerator shelf; the document does not say whether a freezer shelf is "cold" (Q-D8). Daily = short-term, e.g. overnight (the dining-room quote shows "Overnight Cold Food Storage").
- "Bundle rate": a combined price for storage (and hours) quoted by Flavors on request: no fixed number, so Avenue shows "ask for a bundle price".
- Not mentioned in this document: a half-door **freezer** (Avenue offers it at $250 from the client sheet). Kept, not contradicted (Q-D8).
- Avenue behaviour: storage stays a request that staff approve and bill by hand (no Stripe object, existing rule); the request form and Membership show these prices; per month items are per door/shelf/unit, daily items are per shelf per day.

| Avenue item (`AvenueStorageRequests.Item`) | Price now in portal | Price from this document |
|---|---|---|
| Half-door fridge | $250 / door / month | $250 / door / month (same) |
| Half-door freezer | $250 / door / month | not in this document (kept from the sheet) |
| Full-door fridge | $400 / door / month, note "$700 per unit" | $400 / door / month, or $700 full unit (same) |
| Full-door freezer | $400 / door / month, note | "Full Refrigerator or Freezer": same as fridge |
| Dry shelf single | price on request | **$135 / shelf / month** (single lockable unit); whole unit $250 |
| Dry shelf double | price on request | **$235 / shelf / month** (double lockable unit); whole unit $450 |
| Daily dry shelf | $50 / shelf / day | $50 / day (1 shelf) (same) |
| Daily cold shelf | $75 / shelf / day | $75 / day (1 shelf) (same) |

### 4.5 Step 2 documents ("Will begin once Step 1 has been completed")
Copy of Front and Back Driver's License; Copy of EIN Letter; Completed HACCP Intake Questionnaire; Copy of Worker's Compensation Insurance or Waiver (MD WCC; Exclusion Request if waiving, Certificate of Compliance Request if insured); Food Service Manager Certificate and Card ("if you don't have your card, please let me know so we can get your training certified"); Good Standing Screenshot from MD Business Express ("once your business is approved in MD"); Business Logo; Menu; [emerging only] "Please set-up and provide the login details for your Momentum account so that we can process your compliance documents for permitting: Home - CIVICS"; Secure Business Liability Insurance: COI with Flavors, LLC as Additional Insured, same six amounts as the required-documents document; insurance referrals (insuremyfood.com, threeinsurance.com, hiscox.com, nextinsurance.com) and "check with your car insurance/homeowner's/renter's insurance company".
- Interpretation: same list as the Required Documents document plus the EIN letter; documents are uploaded only after Step 1 is paid. Avenue: Documents page already shows the required set; "How joining works" says documents come after payment. Insurance referral sites shown as plain text (not links: third-party commercial sites, client named them).

### 4.6 Dining Room Rental quote (third template)
A quote to an outside guest: kitchen access 9 July 2025 2pm–9pm (7 h) and 10 July 8am–3pm (7 h), 2 commercial refrigerators overnight, 1 full dry storage unit; exclusive use; guest cleans up and bags trash; "Any facility overage beyond the above hours will be charged at the rate of $75/hr."; total $2,502.90 by card "Inclusive of Credit Card Fee" or $2,430 by check/ACH (tax-exempt organisation).
- Interpretation: an example event quote, priced by hand. It shows: card total = ACH total × 1.03 ($2,430 × 1.03 = $2,502.90), so the 3% card fee applies to event quotes too, and ACH/check avoids it; facility overage on events $75/h. Not a member plan.
- Avenue: no change (event pricing is Q-22 / Q-S9; staff quote by hand). Recorded as evidence for Q-M1 (3% card fee, none on ACH).

---

## 5. Mapping: document item → Avenue → now → change

| Document item | Where in Avenue | Current value | Change made |
|---|---|---|---|
| Member checklist items 4–70 | `AvenueChecklistQuestions` Kind Entry | 70 rows, Ids 24–93, re-worded copy | 67 new rows, exact document text, `SortOrder` = item no. × 10, `QuestionKey` `mc3-q004…`; Ids 24–93 Active = No |
| Member checklist items 71–101 | same, Kind Exit | 35 rows, Ids 94–128, re-worded, item 92 placeholder | 31 new rows, exact text (92 keeps the placeholder for the code); Ids 94–128 Active = No |
| Items 1–3, 102–105 | — | asked today | not asked; listed for review |
| Part / section headings and notes, protocol box, attestation | portal `checklistDoc.ts` (bundled) | sentence-case, no notes | document wording, shown as the document's table headers and notes |
| Session information | portal header fields | four typed fields | document labels; name, date, check-in time shown from Avenue; stored labels unchanged |
| Wellness | `AvenueChecklistQuestions` Kind Wellness | 5 "Sample:" rows (hidden) | none (no wellness questions in any document; Q-E4/Q-M6 stay open) |
| KOS daily operations | `AvenueStaffChecklistItems` KOS | 70 rows | none (identical) |
| Required documents | `AvenueRequiredDocTypes` | 14 active | none; portal labels/help use the document's titles |
| EIN letter (onboarding template only) | — | not required | none; Q-D7 |
| CIVICS / Momentum login | — | left out | shown as an instruction, never collected; Q-D9 |
| Mobile- Emerging-10 $600 | `AvenuePlans` Mobile Kitchen-10 | $600, 10 h, $55 | none (name noted, Q-D2) |
| Custom Emerging-15 $1,175, 15 h, $75 | `AvenuePlans` | missing | row added, OpenToNew = No |
| Rate increase 1/1/2027 | — | — | Q-D1 |
| Admin & Technology fee $500/yr | portal `onboardingFees.ts` | not shown | shown on Join and Membership; not charged by Avenue (Q-D4) |
| HACCP development fee $500 (if needed) | portal `onboardingFees.ts` | not shown | shown, optional; Q-D5 |
| County permit $508.20 mobile / $1,003 high-priority; FSM card $153; WSSC FOG $220 | portal `onboardingFees.ts` | not shown | shown as "paid to the county / WSSC", information only |
| Storage monthly/daily rates | portal `storage.ts` | dry shelves "price on request" | $135 / $235 per shelf, unit prices $250 / $450 / $700 in notes |
| COI amounts | portal `onboardingDocs.ts` | same six amounts | wording aligned to the document |
| Onboarding steps (Step 1 pay, Step 2 documents) | portal Join and Membership | Join explains payment only | "How joining works" block, document order |

## 6. Judgements made (reversible)
1. 3G items asked only when the member ticks "I am the last person on-site" (one Info line in the record).
2. Custom Emerging-15 added with OpenToNew = No.
3. Full refrigerator unit = two doors; "$235 for a single shelf" = a shelf of the double unit; "cold storage" daily = refrigerator shelf.
4. Annual fee and HACCP fee shown, not charged by Avenue (document says a link is provided).
5. Seven member checklist items not asked (see the review file).
6. Item numbers shown are the document's numbers, so Arriving starts at 4 and Leaving ends at 101.

## 7. Conflicts with what was loaded
- Checklist wording: loaded 1 Dec as the portal's re-worded copy; now the document's exact text (this change).
- Plans: "Mobile- Emerging-10" (document) vs "Mobile Kitchen-10" (sheet, `AvenuePlans`); Custom Emerging-15 absent; no extra-hour rate for mobile in the document vs $55 in the sheet.
- Fees: the client sheet (19 Nov) says "joining/setup fee n/a"; this document has a $500 annual Admin & Technology fee (Q-D4).
- Required documents: EIN letter in the onboarding template, not in the required-documents checklist (Q-D7); County food permit and Food handler card active in Avenue, not in either document (Q-S2).
- Storage: the document gives dry-shelf prices the sheet left unclear; it does not list a half-door freezer.
- First payment: the template asks for the monthly membership up front; Avenue charges a prorated first payment up to the chosen collection day (developer decision 2 Dec, Q-M5). Not changed; Q-D4 asks.
