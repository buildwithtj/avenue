# Avenue Phase 1: questions for the client (14 Dec 2026)

Everything open in `docs/DECISIONS_AND_OPEN_QUESTIONS.md` that needs a client or owner answer, in plain words. Ids in brackets point to that file. Developer-only items are left out.

## 1. Payments and billing (these block go-live of payments)
1. May we switch Stripe from test mode to live once you have seen the test flow? (STR-06)
2. Who handles refunds, disputes and negative balances in Stripe, and who may issue a refund? (Q-02)
3. The 3% card fee: credit cards only, or debit and ACH too? (US rules allow a surcharge on credit only.) (Q-M1)
4. Extra hours go on the next monthly invoice. Which date ends a month's usage, and how are plan changes, credits and tax handled? (Q-06)
5. A member stays longer than reserved without changing the reservation: who records the extra time (member, staff, or the Check-Out time)? (Q-23)
6. No-shows: when is a reservation counted as a no-show, and are hours charged on reserved or actual time? (Q-09)
7. Do the 30-minute early access and 30-minute clean-up count toward plan hours, or only the reserved time? (Q-P15)
8. New prices from 1 Jan 2027: what are they, and do current members keep today's price? (Q-D1)
9. The $500 admin fee and $500 HACCP fee: charge them in Avenue's join checkout, or keep your own payment links? When does the annual fee renew? (Q-D4, Q-D5)
10. County and WSSC fees: is every kitchen (non-mobile) member "High-Priority" ($1,003)? Who collects the WSSC FOG fee? (Q-D6)
11. Existing members: please send each member's plan, collection day and payment method for January billing, and which legacy plan each is on. (Q-21, Q-25)
12. Plan names and prices: is "Mobile Emerging-10" the same as "Mobile Kitchen-10" ($600, 10 h, $55 extra)? Is "Custom Emerging-15" open to new members, and who decides "$75/hr or move up a tier, whichever is cheaper"? (Q-D2, Q-D3, Q-S1..S9)

## 2. Reservations and calendar
13. Recurring reservations: which repeat patterns, up to which date, and does each repeat need its own approval? (Q-P8)
14. Should members see other members' Pending requests on the Calendar, and should a later request be told it is first come, first served? (Q-P9, Q-AU1)
15. May members see other companies' names on the Calendar (today they see "Reserved")? Business name or person's name? (Q-P10, Q-19)
16. Client Tasting: does it block other members (dining room, the chosen equipment)? (Q-P1)
17. Annual Food Safety Inspection: what does it reserve, and does the member or Flavors book it? (Q-P2)
18. Cook Station: which equipment can be in one? Is a baker (prep tables and mixer only) a separate type? (Q-P3)
19. Does the reservation type change hours used or price (Private Event, Client Tasting, Inspection)? (Q-P4)
20. "Dining room only" is no longer offered to members: confirm, or is it part of Client Tasting / Private Event? (Q-P5)
21. Private events can be asked for in two places (Make a Reservation and the Events page): keep both, merge, or point one to the other? (Q-UI1)
22. Event cancellations: refund amounts for 8–14 days and under 7 days before, and deposit amounts. (Q-08)
23. A member withdraws a request Flavors has not approved yet, less than 24 h ahead: cancel it at once, or staff decide? (Q-E1)
24. Should Avenue approve a request by itself when the space is free and the member is in good standing, or must staff approve every one? (Q-B21)
25. When staff approve or cancel: should Approve re-check expired documents and overdue payments? Does a staff cancel inside 24 h return the hours? May Flavors approve an overlap on fixed equipment? (Q-AU3)
26. Does a document expire at the start or end of its expiry day (Eastern time)? (Q-AU2)

## 3. Storage
27. Storage add-ons: charge at once, or on the monthly invoice? For monthly storage: start date, removal and proration. (Q-P11)
28. Can storage be reserved on its own, and does it need approval? What does the member choose (full unit, 1 door, 1 shelf; month, week, day)? (Q-P12, Q-P13)
29. Storage prices: is $235 one shelf of the $450 double unit? Is a $700 full refrigerator two doors? Is $75/day cold storage fridge only or freezer too? Is the $250/door half freezer still offered? (Q-D8)

## 4. Members, joining and documents
30. After a new member pays, does staff still approve them? What happens if a paid applicant is rejected? (Q-05)
31. Should there be a public self-service Join page, or does staff always start onboarding? (Q-M2)
32. How does an applicant who has not paid reach plan choice and payment before they have a sign-in? How long does an unpaid application stay open (we suggest 14 days)? (Q-20, Q-M4)
33. Will your Microsoft admin allow Avenue to invite paid members as guests automatically (Graph User.Invite.All)? (Q-M3)
34. A member leaves: what happens to their future reservations and subscription, and how long is their data kept? (Q-14)
35. A former member wants to come back: reapply, staff re-activation, or the Join page? (Q-R4)
36. Add "Copy of EIN Letter" to the required documents? County food permit and food handler card too? (Q-D7, Q-S1..S9)
37. The county portal (CIVICS / Momentum): can Flavors be added as a delegate instead of members sharing their password? (Q-D9)

## 5. Check-In, Check-Out and checklists
38. Does each team member get their own sign-in for the wellness check, or does the lead record the team? Keep the separate Wellness step? (Q-M6, Q-10, Q-E4)
39. Does only a critical "No" fail a Check-In, or any "No"? (Q-R3)
40. Checklist items: confirm the seven items Avenue does not ask (1, 2, 3, 102–105) and the conditional items 49, 59, 63. Items 100–101 only when "I am the last person on-site" is ticked: confirm. (Q-D10, Q-D11)

## 6. Messages, alerts and support
41. Reservation alerts (24 h, 30 min, end, Check-In reminders): e-mail, portal notice, or both? (Q-P14)
42. May staff send their own free text to members by e-mail? (Built, switched off.) (Q-EM1)
43. Is the portal's Messages the support channel, or do you want a help-desk product? Notices or SharePoint News for announcements? (Q-13)
44. The Flavors logo in e-mails needs a public https address: can you host it, or give us a link? (Q-EM2)

## 7. Staff, sensors and reports
45. Staff permissions: which permissions should be selectable, and which staff need Microsoft licences beyond the three build licences? (Q-15)
46. Sensors: which sensor belongs to which unit, temperature limits, how often readings come in, and how long to keep them? (Q-12)
47. Reports: how should each measure be defined, and what monthly targets should the cards compare against? (Q-16, Q-R1)

## 8. Confirmation of sources
48. Please send the original client e-mails (dates included) so billing and cancellation rules can be signed off against them. (Q-00)
