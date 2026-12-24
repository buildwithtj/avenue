// BUNDLED DATA (not read from SharePoint). Source: client document "Flavors Event Arrival and Departure Checklist", 29 Nov 2026.
// Event host (member) side only. Left to staff in that document: the attendant's post-event inspection (F), the attendant's exit
// time check (G-2), the deposit decision (H), and the attendant's co-signature. See docs/MEMBER_MODULES_29NOV.md.
// Same row format as checklistFallback.ts.

import type { IChecklistQuestion } from './contracts';
import { buildQuestions } from './checklistFallback';

type Sec = [part: string, section: string, rows: string[]];

const ARRIVAL: Sec[] = [
  ['Arrival', 'A Identity check and app check-in', [
    'yn - Member has checked in via the Avenue app. Arrival time is logged and confirmed.',
    'yn - Member\'s identity has been verified against the membership or reservation record on file.',
    'yn - All guests and vendors assisting with setup have been noted by the Kitchen Event Attendant.'
  ]],
  ['Arrival', 'B Event rules: member acknowledgment', [
    'yn - I acknowledge all décor and trash must be placed in trash bags provided by Flavors Culinary Hub | Hyattsville before departure.',
    'yn - I acknowledge that the cleaning company assigned by Flavors Culinary Hub | Hyattsville handles all facility cleaning and trash removal. I am responsible for bagging only.',
    'yn - I acknowledge that all member-owned furniture and equipment must be broken down and fully removed from the facility before check-out.',
    'yn - I acknowledge that furniture and equipment owned by Flavors Culinary Hub | Hyattsville must remain in the facility and must not be removed, altered, or damaged.',
    'yn - I acknowledge that check-out must be completed via the Avenue app with the correct exit time. Failure to do so may affect deposit return.',
    'yn - I acknowledge the deposit policy: full return requires passing the departure inspection AND the correct exit time logged in Avenue.',
    'yn - I acknowledge that cannabis and cannabis-related events are strictly prohibited at Flavors Culinary Hub | Hyattsville. Any event found to include cannabis activities will be terminated immediately with no refund.',
    'yn - I acknowledge that alcohol is NOT permitted unless a valid ATCC alcohol permit, a licensed bartender approved by Flavors Culinary Hub | Hyattsville, AND DRAM insurance approved by them were all pre-approved by them before this event.'
  ]],
  ['Arrival', 'C Pre-event space inspection (with the Kitchen Event Attendant)', [
    'pf - Dining room floors are clean, clear, and undamaged.',
    'pf - Dining room walls have no stains, scuffs, or damage.',
    'pf - Tables are clean, in place, and undamaged.',
    'pf - Chairs are all present, clean, and undamaged.',
    'pf - Lighting is fully functional.',
    'pf - HVAC and climate control are operational.',
    'pf - Restrooms are clean, stocked, and functional.',
    'pf - Kitchen access area (if applicable) is clean and organized.',
    'pf - AV and sound equipment (if applicable) is present and functional.',
    'pf - Entry and exit doors are operational and undamaged.',
    'pf - Trash bags (provided by Flavors Culinary Hub | Hyattsville) are supplied and available to the member.',
    'pf - Any additional items noted by the Attendant or Member (add the details in the note).'
  ]]
];

const DEPARTURE: Sec[] = [
  ['Departure', 'E Member pre-departure tasks', [
    'yn - All décor items have been removed from tables, walls, and the venue space.',
    'yn - All décor waste and trash has been placed into trash bags provided by Flavors Culinary Hub | Hyattsville and tied or sealed.',
    'yn - Trash bags are consolidated and placed in the designated area as directed by the Kitchen Event Attendant.',
    'yn - All member-owned furniture has been broken down and removed from the facility.',
    'yn - All member-owned equipment has been broken down and removed from the facility.',
    'yn - Furniture and equipment owned by Flavors Culinary Hub | Hyattsville is accounted for, in place, and undamaged.',
    'yn - Kitchen area (if used) has been cleared of all member items and returned to its pre-event condition.',
    'yn - Member has collected all personal belongings, decorations, and leftover food and beverage items.'
  ]],
  ['Departure', 'G Avenue app check-out', [
    'yn - Member has completed check-out via the Avenue app. Exit time is logged and confirmed.'
  ]]
];

export const EVENT_ARRIVAL: IChecklistQuestion[] = buildQuestions('EventArrival', ARRIVAL, 2000);
export const EVENT_DEPARTURE: IChecklistQuestion[] = buildQuestions('EventDeparture', DEPARTURE, 3000);
export const EVENT_QUESTIONS: IChecklistQuestion[] = EVENT_ARRIVAL.concat(EVENT_DEPARTURE);

/** The event checklists are open to a request Flavors approved (its Outcome starts with "Approved"). The flow checks again. */
export const eventChecklistsOpen = (outcome: string | undefined): boolean => /^Approved/i.test((outcome || '').trim());

/** What the member has sent for an event, from the event checklist rows. */
export function sentEventChecklist(history: { eventRequestId: string; kind: string; outcome?: string }[], requestId: string, kind: 'EventArrival' | 'EventDeparture'): boolean {
  return history.some(h => h.eventRequestId === requestId && h.kind === kind && (h.outcome || '').indexOf('Not recorded') !== 0);
}
