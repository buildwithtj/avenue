# Client e-mail: Member Portal feedback (Parts 1 and 2, full text)

Source: the client's member-portal review e-mail (Part 1, 3 Dec 2026, and Part 2, 5 Dec 2026), pasted in full by the developer on 9 Dec 2026 as the reference for the client demo video. Kept word for word, except the trash-room keypad code, written as `[keypad code]` (the code is in `.private/client-docs-2026-12-05-part2/NOTE_CODE.txt`, as for the 29 Nov checklist). Attachments (logo files, mock-ups, old Wellness screenshots, rates sheet) are described in `FEEDBACK_PORTAL_1_PART2.md` and `../client-2026-12-03/FEEDBACK_PORTAL_1.md`, which hold the processed requirement lists.

Part 3 (ACCOUNT categories) was still to come when this was saved.

---

Here is my feedback on the Member Portal: Design principle throughout the review: Avenue provides the infrastructure. The client (Flavors) provides the environment. The user conducts their business (Member).

I added our Flavors Culinary Hub Hyattsville logo files so it can added where the Flavors text logo is at the top to identify the location- fee free to use whichever version fits better.

## Home

The headers on the home dashboard should stand out more for each section on the dashboard so me as the User can focus in on what's important to and if something needs my attention- the current look doesn't make each section stand out

Similar to my comment on the admin panel the opening language places too much focus on a singular function of booking equipment. Makes it sound like a kitchen rental marketplace rather than a professional operating platform. It also diminishes the value of the member's relationship with Flavors.

Remember, Avenue™ is the digital operating infrastructure for the facility. Booking is one function within that environment. The dashboard should establish that broader experience from the moment a member logs in.

i. Updated:

> Good afternoon, Tech.
>
> Your Business. Your Workspace.
>
> Manage your reservations, access facility resources, maintain your compliance, and stay connected to your culinary community.

Add two buttons:

> Make a Reservation                    View My Reservations

Add:

> Upcoming Reservations
>
> Your next reservation
>
> Starts in 2 h 1 min
>
> Entry opens 2:30 PM
>
> Today, 3:00 PM – 6:00 PM
>
> +10
>
> View Booking

Add Open Calendar so member can see what days/times are available – seeing what equipment is in use is of no value without see if a full reservation is available

I think adding a Cook Station as one of the option and then allowing the user to select the equipment for their booking- then another user could come and choose Cook Station and select unreserved equipment for that same time – if it's a double booking for the same equipment – they will get an alert that this equipment is already booked for that time and it will allow them to either select another time or equipment or request assistance from the admin who can check-in with the member who already has the equipment booked but may be willing to share.

A Cook Station booking can also book only prep tables and/or the mixer *this happens with out bakers) which would leave all other equipment available for 1-2 other companies to make a reservation.

The Home Screen needs a bit of work to make it useful and clean for a user. Too busy right now with features that don't provide a lot of value for a user.

## Book- Change to "Reservations"

Book the kitchen is incorrect – They are making a Reservation for Cook Station, Private Event (uses the dining room and kitchen- no other bookings can be added if there is a private event booked as they get the entire facility), Client Tasting (uses the dining room and kitchen), Annual Food Safety Inspection (uses kitchen to prep and cook for inspection), and Storage

I don't like the "Whole Kitchen" options as it makes it too easy for someone to try and monopolize the entire space.

i. Cook Station should be used instead and allow them to build their cook station with the equipment they truly need so others can still book as well when there is available equipment/space

Date- companies should be able to book out through 12/31/2027. There is no way to tell which month they are booking and there are only two weeks showing with no way to choose future months/dates.

i. When they make their reservation, can they choose the reservation to be a recurring request?

Your Hours- update to Requested Time- I like the design for this feature with the moving of the circles to choose their time and how it shows the total number of hours

Your equipment – change to Requested Equipment

i. Equipment & Amenities

ii. I love the set-up and design of this section- instead of using the word FREE- let's use AVAILABLE and then REQUESTED when they selected the equipment – this allows them to know that we approve all bookings so they are requesting the booking and once approved it will be confirmed in their approval alert.

iii. Also, we should have the title Complimentary Equipment under Equipment & Amenities added since Paid Add-Ons introduce the paid storage

1. Included Amenities

> Member Refrigerator
>
> One full refrigerator per company, subject to availability.                                     Included

iv. We also need to add a Storage Notice after this section as they are choosing their Complimentary Equipment as we have experienced user abuse with storage

> **Storage Requirements**
>
> **Complimentary Storage**
>
> Two designated Member Refrigerators are available for complimentary storage, subject to availability.
>
> Each company is allotted:
>
> - One (1) full Member Refrigerator during its scheduled reservation.
> - One (1) full Member Refrigerator for a single overnight storage period immediately following its reservation.
>
> Members may utilize both Member Refrigerators provided there are no other company reservations or existing storage allocations requiring their use during the requested period. Members are responsible for reviewing the reservation calendar before utilizing both refrigerators.
>
> All complimentary overnight storage must be declared during checkout through Avenue, including the refrigerator(s) utilized, so the Flavors Team can properly coordinate storage availability and upcoming reservations.
>
> **Advance & Extended Storage**
>
> Food, ingredients, products and supplies delivered or brought to the facility in advance of your scheduled reservation date require an active paid storage allocation.
>
> Storage extending beyond one (1) complimentary overnight period also requires a paid storage allocation.
>
> Daily, weekly and monthly cold, freezer and dry storage options are available through Paid Add-Ons.
>
> **Unauthorized Storage**
>
> Unoccupied storage space does not authorize complimentary use outside your designated reservation and overnight storage periods.
>
> Will you require additional storage? They would select the option- if they select yes- it would take them into Paid Add-ons for them to select their paid storage options and it to their reservation.
>
> - No additional storage required.
> - Yes, before my reservation.
> - Yes, beyond my complimentary overnight period.
> - Yes, before and after my reservation.
>
> **Unauthorized Storage**
>
> Items may not be delivered, dropped off or stored outside authorized reservation or storage periods without an active paid storage allocation.

## Your Booking- update to Reservation Summary

See attached screenshot

### Developer corrections

I would establish the following terminology and display requirements across Avenue, not just this screen.

| Current terminology | Required terminology |
|---|---|
| Booking | Reservation |
| Your booking | Reservation Summary |
| Plan hours | Membership Hours |
| Extra time | Additional Hours |
| Review request | Review Reservation |
| Booked equipment | Reserved Resources |
| Booking history | Reservation History |
| Cancel booking | Cancel Reservation |

Additionally:

- Remove conversational filler. Statements such as "All of it is extra time" and "Nothing to pay now" are unnecessary.
- Remove "Flavors confirms every request." Approval requirements should be determined by the facility's configured reservation workflow and doesn't need to be restated.
- Separate included resources from billable charges. Members should clearly understand what their membership covers.
- Keep financial terminology consistent. Additional charges should appear on the member's monthly invoice rather than being described vaguely as their next payment.
- Make membership-hour calculations dynamic. Display the monthly allowance, previously used hours and additional hours attributable to the current reservation.

Time- I liked the previous option of the line where they could select the time and it had the large numbers and showed the total number of hours during the selection- this clock feature is a bit confusing

## Paid Add-Ons

The Paid Add-Ons option is missing from the new Reservations page for the paid dry, cold and freezer storage - added the rates in yellow- (shared rates sheet, tab "Spaces").

- This paid add-on should be available for cook station, private event, client tasting reservations.
- They can also add this when they select their membership when they join or later if it is a permanent monthly add-on- but can be removed at anytime.
- Weekly and daily Storage reservations can be reserved if it's not attached to a booking as well.

See attached mock-ups for paid add-on + reservation summary- no changes to your design- only mock-up to show the missing fields. Please use Title Case: Capitalizing the first letter of every major word for headings and buttons throughout the platform- this keeps it looking clean and professional. You are currently using Sentence case- only capitalizing the first word.

## My Reservations

My Reservations- update in left panel to Title Case

More Details section when you click into the reservation- update to

> **Reservation Guidelines**
>
> (add small icon before each header title below to allow message to stand out)
>
> **Early Access**
> Members may access the facility up to 30 minutes before their scheduled reservation for preparation and setup. This time is complimentary and may not be used for production.
>
> **Post-Reservation Cleanup**
> Members have 30 complimentary minutes following their scheduled reservation to complete cleanup, sanitize equipment and restore their assigned workspace. All production activities must conclude by the scheduled reservation end time.
>
> **Membership Utilization**
> Complimentary setup and cleanup periods do not count toward your monthly membership-hour allowance.
>
> **Reservation Management & Accountability**
> Members are responsible for reserving sufficient time to complete their production activities, arriving on time and adhering to their scheduled reservation period. Late arrivals and production overruns must not interfere with another member's reservation.
>
> Reserved time represents a commitment of facility capacity, equipment and workspace that would otherwise be available to other members. Accordingly, reservations will not be reduced, credited or refunded due to late arrival, early completion or unused reserved time.
>
> Once a reservation has commenced, requests to reduce or otherwise adjust the original reserved hours will only be considered under extenuating circumstances and are subject to facility management approval.
>
> **Reservation Extensions**
> Members requiring additional production time must request an extension through Avenue before their scheduled reservation ends. Extensions are subject to equipment and workspace availability and must not interfere with subsequent reservations. Applicable additional charges will be reflected on your monthly invoice.
>
> **Cancellation Policy**
> Reservations may be cancelled without penalty at least 24 hours before the scheduled start time. Cancellation requests within 24 hours are subject to facility management approval and applicable policies.

## Alerts during reservations

Do we have alerts that will consistently check-in with members during their reservations to enforce the guidelines?

Here are some ideas:

> **Upcoming Reservation Reminder** (24 hours before)
>
> Your upcoming reservation is scheduled for tomorrow.
>
> **Reservation Management**
>
> Please review your reservation details and ensure you have reserved sufficient time to complete your production activities. Arrive on time and adhere to your scheduled reservation period to avoid interfering with another member's reservation.
>
> [View My Reservation]
>
> **Storage Requirements**
>
> If you plan to deliver or bring food, ingredients, products or supplies to the facility before your scheduled reservation date, you must have an active paid storage allocation.
>
> Complimentary overnight storage is limited to a single overnight period immediately following your reservation, subject to availability. It does not cover advance deliveries or extended storage.
>
> Daily, weekly and monthly cold, freezer and dry storage options are available through Avenue.
>
> [Purchase Additional Storage]
>
> Thank you for helping us maintain an organized, equitable and professionally managed facility.

> **Reservation Ending Soon** (30 minutes before end)
>
> Your reserved production time ends in 30 minutes. Please plan to conclude production on time. If additional time is needed, request a reservation extension through Avenue.

> **Cleanup & Required Checkout**
>
> Your reserved production time has ended. Your complimentary 30-minute cleanup period has begun.
>
> Before your authorized access period expires, please:
>
> - Clean and sanitize all equipment and work surfaces used.
> - Restore your assigned workspace for the next member.
> - Remove all trash and dispose of it in the designated Trash Room next to Carolina Kitchen.
> - Complete your required checkout through Avenue.
>
> **Trash Disposal Requirements**
>
> Trash Room Access Code: [keypad code]
>
> NO DUMPING is permitted inside the loading dock trash room at Flavors. Violations will result in a $250 fine assessed by the University Town Center Condominium Association. These fees will be passed to the Member for any infraction.
>
> All trash must be disposed of in the designated Trash Room next to Carolina Kitchen. Please ask a Flavors Team Member for assistance if needed.
>
> [Complete My Checkout]- this link takes them to the Check-Out checklist

> **Access Period Ending** (5 minutes before exit)
>
> Your authorized facility access period ends in 5 minutes. Please ensure your assigned workspace is clean and ready for the next member.

## Calendar

Open Calendar- change to Calendar

Availability view- this appears to be the weekly view- so we don't need this duplicated. We can keep the Calendar with Month and Week view only.

### Calendar- week view

- I'd like to see in the week view – the name of the company, their booking time, and reservation type only – Cook Station, Annual Inspection, Client Tasting, Private Event, or Storage
- When a reservation is pending approval- does it show on the calendar or not until it's approved? Bookings are first come, first served so members should know if they submit a booking overlapping a pending one that they do not get priority
- When viewing an upcoming day- the view is too busy and confusing- no need to see FREE/Busy/Some equipment busy-too confusing for a member
- They should only see the active reservations and what equipment is already reserved- there should then be a button that allows them make a reservation for their desired day, time and needed equipment

### Calendar- Month view

- I love the look of this with the lines- very clean
- Same comment as above-when you click to view the upcoming reservation the details should be clean, easy to understand and add button to Make a Reservation

## Check-in

- If this is where Check-in and Check-out will be – the category should say Check-In/Check-Out
- User should only see a booking coming up that day to be able to check-in and check-out
- The check-in should not close until it is completed – I see a message right now for a booking that starts in 6 minutes and it says check-in closes in 16-minutes
  - i. User should get multiple alerts until check-in is completed
- Instead of Arriving/Leaving, use Check-In and Check-Out to stay consistent
- Wellness should be embedded under Check-In- I've attached some screenshots of our old UI for Wellness
- No future booking should show to allow check-in – too easy to make a mistake - a member should be focused on Check-In/Check-Out for the current/active booking for that day
- MEMBER SESSION INFORMATION
  - i. Member Business Name, Date, Check-in Time, Permit # should be pre-filled
  - ii. FSM On duty should be a drop down based on the FSM that is registered for that company. Once selected, their FSM Cert # should populate
  - iii. Remove menu products being prepared today
- Add Wellness Check-In before they begin facility check-in
- 1 B questions is a part of wellness check-in
- This is duplicated right before Send Checklist- please remove: "4. You and all team members are wearing clean clothes and non-slip, closed-toe shoes (no open-toed shoes or Crocs)."
- Missing-There is supposed to be a place where a member can upload a picture of any issue/concern that needs to be noted for Flavors management

## Check-Out

- 74- please update to Fryer Oil: cooled oil is placed in the large oil pans. Fryer is clean, empty, and unplugged.
- 92- update to All trash bags are tied closed and removed from cans. Taken to the dumpster next to Carolina Kitchen — use keypad code ([keypad code])
- Missing-There is supposed to be a place where a member MUST upload a picture for 74, 75, 76, 77, 78, and 79- cant' check-out without pics and also take a photo and report any issue/repair required fornd during check-out
- Missing: LIGHTS- if you are the last person on-site, ALL lights must be turned off before departure. Please NOTE: There is one light near the back sink that is not controlled by the front light switches that you will need to ensure is switched off before departure.

Part 3 Feedback will begin with the review of ACCOUNT categories. I will have this over by tomorrow evening.
