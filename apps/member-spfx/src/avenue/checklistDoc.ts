// The member checklist's document furniture, in the client's own words (Flavors Member Check-In & Food Safety Compliance
// Checklist, 3 Dec 2026, same as 29 Nov): part headings and notes, section notes, the 3-step cleaning box, the answer column
// name per section and the attestation. The questions themselves come from AvenueChecklistQuestions (or the bundled copy in
// checklistDocItems.generated.ts). Keyed by part ("PART 1") and section code ("1C"), so older section names still match.

export interface IPartDoc { title: string; note: string; warn?: string }

export const PARTS: Record<string, IPartDoc> = {
  'PART 1': { title: 'PART 1 — FACILITY ENTRY & CONDITION CHECK', note: 'Complete all items in Part 1 before unpacking food or beginning any food prep. These checks confirm the facility was left in proper condition and is ready for your session.' },
  'PART 2': {
    title: 'PART 2 — FOOD SAFETY COMPLIANCE (BEFORE FOOD PREP BEGINS)',
    note: 'Part 2 must be completed before any food touches any surface. These items verify your food safety systems are active and correct for today\'s operation.',
    warn: 'Critical items must be corrected before proceeding. If a critical item cannot be resolved, stop and notify Flavors staff immediately.'
  },
  'PART 3': {
    title: 'PART 3 — EXIT, CLEANING & FACILITY SHUTDOWN',
    note: 'Complete all items in Part 3 before checking out in the Avenue app. Your deposit (if applicable) and facility access record are tied to the condition of the space at exit and the accuracy of your departure time.',
    warn: 'Do not check out in Avenue until all items below are complete. Checking out before finishing leaves the facility in a non-compliant state and will be flagged.'
  }
};

/** Older rows say "Part 1"; the document says "PART 1". */
export const partDoc = (part: string): IPartDoc | undefined => PARTS[part.trim().toUpperCase()];

export interface ISectionDoc { note?: string; warn?: string; /** Asked only when the member is the last person on-site (3G). */ lastPerson?: boolean }

export const SECTIONS: Record<string, ISectionDoc> = {
  '1C': { note: 'Conduct a full walk-through of your assigned kitchen area before unpacking food. Note any cleaning or equipment issues. These items verify the facility was left correctly by the prior operator.' },
  '1D': { note: 'Log the refrigerator temperature now — before you store or retrieve any food. This is your pre-session reading. A second reading is required at exit.' },
  '3C': { note: 'Use the Flavors 3-Step Cleaning Protocol (Wash → Rinse → Sanitize) for all surfaces and equipment. Reference the protocol box in Part 2 if needed.' },
  '3G': {
    note: 'If you are the last member in the facility after the Kitchen Operations Specialist has departed, the following items are YOUR responsibility before you exit.',
    warn: 'Flavors is a 24/7 facility. If you are the last person on-site, you are responsible for facility security until the next person arrives.',
    lastPerson: true
  }
};

/** "1C PRE-SESSION WALK-THROUGH …" -> code "1C", name "PRE-SESSION WALK-THROUGH …". */
export function splitSection(section: string): { code: string; name: string } {
  const m: RegExpExecArray | null = /^(\d[A-H])\s+([\s\S]+)$/.exec(section.trim());
  return m ? { code: m[1], name: m[2] } : { code: '', name: section.trim() };
}

/** Title Case for the document's own headings (client, 7 Dec 2026: Title Case everywhere); the same words, only the capitals change. */
export const titleCase = (s: string): string => s.toLowerCase().replace(/(^|[^a-z0-9'’])([a-z])/g, (_m: string, a: string, b: string) => a + b.toUpperCase()).replace(/\b(haccp|fsm)\b/gi, (m: string) => m.toUpperCase());

export const sectionDoc = (section: string): ISectionDoc => SECTIONS[splitSection(section).code] || {};

/** The answer column heading the document uses: Temperature where a reading with Pass/Fail is taken, Result for Pass/Fail/N/A, else Response. */
export function answerHeading(types: string[]): string {
  return types.some(t => t === 'tf') ? 'Temperature' : types.some(t => t === 'pf') ? 'Result' : 'Response';
}

/** Shown after the last Part 2 section (the document places it there). */
export const PROTOCOL: { title: string; lines: string[] } = {
  title: 'Flavors 3-Step Cleaning Protocol — Reference Before Cleaning Any Surface or Equipment:',
  lines: [
    'STEP 1 (Wash): Use the GREEN bucket filled with hot soapy water. Scrub with a green scouring pad.',
    'STEP 2 (Rinse): Use the RED bucket with clean water. Wipe with paper towels.',
    'STEP 3 (Sanitize): Spray with disinfectant sanitizer solution.',
    'Soap and sanitizer: above the 3-compartment sink. If spray bottles in mop closet are empty, replacements are above the sink.',
    'Floor Cleaning Solution, Degreaser, and Disinfectant: in the Mop Sink Closet.'
  ]
};

export const ATTEST_TITLE: string = 'MEMBER ATTESTATION & SESSION SIGN-OFF';
export const ATTEST_LEAD: string = 'By signing below, I attest that:';
export const ATTEST: string[] = [
  'I have completed every item on this checklist truthfully and to the best of my ability.',
  'I have left the kitchen in a clean and sanitary condition, following Flavors adopted Standard Operating Procedures.',
  'I have reported accurate check-in and check-out times in the Avenue platform.',
  'All food safety protocols were followed during my session — no critical violations were left unresolved.',
  'I understand that inaccurate reporting, skipped items, or failure to maintain the facility may affect my membership standing and compliance record in Avenue.'
];
export const RECORD_NOTE: string = 'This record is submitted automatically to Avenue upon check-out. It is tied to your session, your compliance record, and your membership standing.';

export const INTRO: string[] = [
  'Each item will appear as a prompted question in the Avenue app. Answer every item before proceeding.',
  'Critical items (●) must be resolved before any food preparation begins. If a critical item cannot be corrected, notify Flavors Culinary Hub | Hyattsville staff immediately and do not proceed.',
  'Your sign-in and sign-out times are logged automatically by Avenue. This checklist is tied to your session record.'
];

/** Item number: rows are stored with SortOrder = document number × 10. An item the client added after a numbered one (5 Dec, LIGHTS)
 *  sits at that number × 10 + 5 and shows as e.g. "101A". */
export const itemNumber = (order: number): string => (order >= 10 && order % 10 === 0 ? String(order / 10) : order > 10 && order % 10 === 5 ? `${(order - 5) / 10}A` : '');

// ---- Check-In steps before the Entry checklist (client, 5 Dec 2026, Part 2 §6.1: "Add Wellness Check-In before they begin
// facility check-in"; the old Avenue screens' order and wording) -------------------------------------------------------------

export const WELCOME_TITLE: string = 'Welcome to Your Compliance Checklist';
export const WELCOME_TEXT: string = 'Before you unpack your food, please perform the Kitchen Safety Checklist before you start.';

/** Wellness Check: three faces for each. Stored as the answer text (Info), so nothing is scored and nothing follows automatically. */
export const WELLNESS_FACES: string[] = ['Mental Wellness', 'Emotional Wellness', 'Physical Wellness'];
export const FACE_CHOICES: { value: string; face: string }[] = [{ value: 'Good', face: '😊' }, { value: 'Okay', face: '😐' }, { value: 'Not good', face: '☹️' }];

export const REMINDERS: string[] = [
  'Wash your hands before starting your shift.',
  'Change gloves frequently in accordance with food safety protocols.',
  'Rinse food and dishes only in the rinse sink, not in the 3-compartment sink.',
  'Soap and sanitizer are located above the 3-compartment sink.'
];
export const REMINDERS_KEY: string = 'Reminders acknowledged';

export const SIGN_TEXT: string = 'By completing this Kitchen Check-In, I acknowledge that I am aware and understand all requirements, rules, and regulations for accessing and working in Flavors Culinary Hub | Hyattsville.';
export const SIGN_KEY: string = 'Kitchen Check-In signed by';

/** Section 1B is asked in the Check-In Questions step, for each person (Part 2 §6.1), and no longer again in the Entry table. */
export const CHECKIN_SECTION: string = '1B';
