// BUNDLED FALLBACK DATA (not read from SharePoint). Source: client document "Flavors Member Check-In and Food Safety
// Checklist (replaced entry and exit)", 29 Nov 2026. CheckInView uses it for Entry or Exit while AvenueChecklistQuestions has no
// v2 (sectioned) question of that kind for this facility; once v2 rows are loaded, the list wins (useBundledChecklist).
// Ids are negative so they cannot collide with list item ids. Wording follows the document; the dumpster keypad code in item 92
// is left out on purpose (no codes in source): Flavors staff give it.
// Row text format: "<type> <c|-> <text>", see checklistModel.ts for the encoding.

import type { AnyCheckInKind, IChecklistQuestion } from './contracts';
import { parseQuestion } from './checklistModel';

type Sec = [part: string, section: string, rows: string[]];

const ENTRY: Sec[] = [
  ['Part 1', '1A Sign-in and Avenue check-in', [
    'yn - Arrived at Flavors and checked in via the Avenue app, arrival time logged.',
    'yn - Identity verified: your membership is active and in Good Standing in Avenue.',
    'yn c Avenue compliance status confirmed: Good Standing. (If At Risk or Restricted, contact Flavors staff before proceeding.)'
  ]],
  ['Part 1', '1B Dress code and personal readiness', [
    'yn - You and all team members are wearing clean clothes and non-slip, closed-toe shoes (no open-toed shoes or Crocs).',
    'yn - You and all team members are wearing hairnets and/or beard nets as required.',
    'yn - No jewelry is worn, plain band rings only. No bracelets, watches, or dangling earrings.',
    'yn c You and all team members are free of illness: no vomiting, diarrhea, jaundice, or sore throat with fever.',
    'yn c No team member has been diagnosed with a reportable foodborne illness (Salmonella, E. coli O157:H7, Shigella, Hepatitis A, Norovirus) within the past 7 days.',
    'yn c No team member is showing signs of being under the influence of drugs or alcohol. (Any member presenting signs will be asked to leave immediately.)',
    'yn - Any infected cuts or wounds on hands or arms are properly bandaged AND covered with a single-use glove.'
  ]],
  ['Part 1', '1C Pre-session walk-through: surfaces and cleanliness', [
    'pf - Tables and all prep surfaces are clean, free of food debris, grease, or residue from prior use.',
    'pf - Walls at your workstation are clean of spills, splashes, or food buildup.',
    'pf - Floors are clean, dry, and free of standing water, food debris, or slip hazards.',
    'pf - Drains are clear of food scraps, odor-free, and not blocked.',
    'pf - Triple (3-compartment) sink is clean, unstopped, odor-free, and not blocked.',
    'pf - Prep sink(s) are clean, unstopped, and odor-free.',
    'pf c Handwash sink(s) are clean, stocked with soap, and stocked with single-use paper towels.',
    'pf c Reach-in cooler or refrigerator is clean, empty of prior operator food, and free of spills or leftover food.',
    'pf - Ovens are clean inside, free of spills or leftover food from prior use.',
    'pf - Range top is clean, free of grease buildup or leftover food.',
    'pf - Countertop grill is clean, free of grease, spills, or leftover food. The pilot is always on: use caution, the grill may still be warm.',
    'pf - Wok station is clean, free of leftover oil or food. Oil pans are in place near the refrigerator.',
    'pf - All other kitchen equipment assigned to your use is clean and ready.',
    'pf - Overall kitchen access area is clean, tidy, and organized.',
    'pf - Appliance cords are not dangling or lying across traffic or walkway areas.',
    'pf c Cleaning products and chemicals are stored in the correct location (not near food, not on food prep surfaces).',
    'pf - Garbage cans in your area are lined with fresh, clean trash bags.'
  ]],
  ['Part 1', '1D Equipment and temperature: pre-session check', [
    'tf+°F c Reach-in refrigerator or cooler temperature must be 40°F or below before any food is stored. Enter the temperature.',
    'tf+°F c Freezer temperature must be 0°F or below. Enter the temperature.',
    'yn - Lighting at your workstation is fully functional. Any burned-out bulbs are noted for the Kitchen Operations Specialist.',
    'yn c No equipment at your station shows visible damage, unusual sounds, gas odor, or electrical hazards.'
  ]],
  ['Part 2', '2A Handwashing: before prep', [
    'yn c You and all team members have washed hands using correct technique (soap, warm water, at least 20 seconds) before touching any food or food-contact surface.',
    'yn c You understand and will enforce handwashing: after handling raw meat, poultry or seafood, after restroom use, after handling trash, after touching face or hair, and between tasks.',
    'yn - Hand sanitizer is available but will NOT be used as a substitute for handwashing.'
  ]],
  ['Part 2', '2B Glove use and bare-hand contact', [
    'yn c Single-use gloves are on hand and will be worn when handling any ready-to-eat (RTE) food, meaning food that will not be cooked before serving.',
    'yn c Gloves will be changed between tasks, after touching raw proteins, after breaks, and any time contamination may have occurred.',
    'yn c No bare-hand contact with ready-to-eat foods (unless an approved Alternative Operating Procedure is on file in Avenue).'
  ]],
  ['Part 2', '2C Probe thermometer and temperature control', [
    'pf c Probe thermometer is present, clean, and accessible for use during food prep.',
    'pf c Thermometer has been calibrated today using the ice-water method (32°F ±2°F) or boiling-water method (212°F ±2°F).',
    'pf+°F - Calibration reading is within ±2°F, or the thermometer was recalibrated and corrected before use. Enter the reading.',
    'pf c All TCS (Time/Temperature Control for Safety) ready-to-eat foods prepared or opened more than 24 hours ago are date-marked with prep date and use-by date.',
    'pf c No TCS food exceeds 7 days from date of preparation. Expired items are discarded before prep begins. Day 1 is the date of prep.',
    'pf - Required cooking temperatures are confirmed and accessible to all team members: Poultry 165°F, ground meat 155°F, whole cuts 145°F, produce and RTE 135°F.',
    'pf - If using Time as a Public Health Control (TPHC): the written procedure is on file in Avenue and is being followed today.'
  ]],
  ['Part 2', '2D Food source and proper storage', [
    'yn c All food brought into Flavors today is from approved, licensed commercial sources. No home-prepared, uninspected, or foraged food is present.',
    'yn c All food is stored at least 6 inches off the floor on proper shelving. Nothing is stored directly on the floor.',
    'yn c Raw proteins are stored BELOW and AWAY from ready-to-eat foods in the refrigerator. Top to bottom: ready-to-eat, whole beef or pork, ground meat or seafood, raw poultry (bottom shelf only).',
    'yn - All food items are in food-grade, covered containers. No uncovered or improperly wrapped food in storage.',
    'yn - Shellfish tags (oysters, clams, mussels, scallops) are present and will be kept for 90 days, if shellfish is in use today.'
  ]],
  ['Part 2', '2E Cross-contamination and sanitizer controls', [
    'pf c Cutting boards are designated by food type (raw meat, produce, ready-to-eat). Color-coded boards are in use and correctly assigned.',
    'pf - Cutting boards are free of deep cuts, cracks, or grooves that cannot be properly sanitized.',
    'pf c Knives, tongs, and utensils used for raw proteins will not be used on ready-to-eat foods without washing, rinsing, and sanitizing first.',
    'pf c Three-compartment sink is set up in order: Wash (soapy water, 110°F+), Rinse (clean water), Sanitize (correct concentration). Confirm before use.',
    'pf+ppm c Sanitizer solution is prepared and tested with test strips. Chlorine: 50 to 100 ppm, or quaternary ammonium: 200 to 400 ppm. Enter the actual reading.',
    'pf - Sanitizer wiping cloths are stored in sanitizer solution between uses, not left on prep surfaces.',
    'pf - Air-drying rack is available and in use. Dishes and utensils will not be towel-dried after sanitizing.'
  ]],
  ['Part 2', '2F Allergen awareness', [
    'yn c You can identify all 9 major FDA food allergens present in today\'s menu: Milk, Eggs, Fish, Shellfish, Tree Nuts, Peanuts, Wheat, Soybeans, Sesame.',
    'yn - Allergen-containing ingredients are clearly labeled in your storage and prep area.',
    'yn - If preparing allergen-free items: dedicated tools (cutting boards, utensils) are available, clearly identified, and will not contact allergen-containing foods.'
  ]],
  ['Part 2', '2G HACCP plan and food safety systems (if applicable)', [
    'yn - HACCP plan on file in Avenue is current and reflects today\'s menu processes.',
    'yn c Critical Control Points (CCPs) identified in your HACCP plan will be actively monitored throughout today\'s session.',
    'yn - Corrective action procedures are known by all food handlers in case a CCP is exceeded.',
    'yn - If serving undercooked items or items requiring a consumer advisory: the variance is on file and posted as required.'
  ]],
  ['Part 2', '2H Pest activity and food safety environment', [
    'yn c No evidence of rodent activity (droppings, gnaw marks, nesting, tracks) in your work area or storage area.',
    'yn c No evidence of cockroach or insect infestation (live insects, egg casings, fecal spots) in your work area.',
    'yn c No flies or flying insects at food prep surfaces or open food.',
    'yn c No toxic chemicals, cleaning products, or pesticides are stored above, near, or in contact with food or food-contact surfaces.',
    'yn c All chemicals are in original labeled containers or properly labeled secondary containers. No unlabeled bottles.',
    'yn - Food contact surfaces show no rust, chipping, peeling, or exposed raw wood that could physically contaminate food.',
    'yn - Light shields or shatterproof bulbs are in place over your food prep and storage areas.'
  ]]
];

const EXIT: Sec[] = [
  ['Part 3', '3A Secure and label all food items', [
    'yn c All food items are properly stored at correct temperatures before you leave. Cold items are back in the refrigerator at 40°F or below.',
    'yn c All stored food items are labeled with the product name, your business name, and today\'s date. (Overnight storage for next-day use only is permitted at this time.)',
    'yn - Any food not being stored is properly discarded. Nothing is left out uncovered on surfaces.',
    'yn - Wok oil: cooled oil is placed in the large oil pans near the refrigerator. Wok is clean and empty.'
  ]],
  ['Part 3', '3B Equipment shutdown', [
    'yn c All stoves are turned OFF. All 4 pilot lights remain lit. Use the lighter to re-light any that have gone out.',
    'yn c All grills are turned OFF: knobs in the vertical position with the red line aligned. The pilot is ALWAYS ON, take care when cleaning as the grill surface will still be warm.',
    'yn - Oven is OFF. Oven fan is OFF. Oven light is OFF.',
    'yn - Hot box or food warmer is OFF and contains no leftover food.',
    'yn - Hood fan, ventilation and light are OFF.',
    'yn - All small appliance cords are unplugged and put away neatly, not left dangling or across walkways.'
  ]],
  ['Part 3', '3C Cleaning: surfaces, equipment and sinks', [
    'pf - All food prep surfaces have been cleaned using the 3-step protocol (soap scrub, clean rinse, sanitize). All food debris removed.',
    'pf - Walls at your workstation are clean of spills or splashes.',
    'pf - Work surfaces and shelves are clear and clean of all food debris.',
    'pf - Range top, range drip pan, and inside of oven are clean: food removed, scrubbed with soap and scouring pad, rinsed, wiped. Aluminum foil replaced on drip pans.',
    'pf - Countertop grill is clean, grease and food removed.',
    'pf - All other kitchen equipment used (mixer, Robocoupe, etc.) is clean: food removed, scrubbed, rinsed.',
    'pf - All sinks (prep, triple and handwash) are clean: food scraps removed, scrubbed with the green scouring pad and soapy water, rinsed.',
    'pf - Reach-in cooler or refrigerator is cleaned: all your food removed or properly stored, inside wiped down with soap and scouring pad, rinsed, and wiped with paper towels.'
  ]],
  ['Part 3', '3D Floor cleaning', [
    'pf - Floors are swept and all food debris removed with broom and dustpan. DO NOT sweep food debris into the floor drains.',
    'pf c Floors are mopped using chlorinated degreaser from the mop sink dispenser (press the YELLOW button), worked with the deck brush as needed, squeegeed into drains. NO standing water left.',
    'pf - Final sanitizer mist applied to all surfaces, food-contact areas, and sinks.'
  ]],
  ['Part 3', '3E Trash, linens and shared supplies', [
    'yn - All trash bags are tied closed and removed from cans and taken to the dumpster next to Carolina Kitchen. Ask Flavors staff for the keypad code.',
    'yn c DO NOT use the dumpster in the Flavors loading dock. It does not belong to Flavors and use will result in fines.',
    'yn - Recycling (clean cardboard) is placed in the recycling container, NEVER in the trash.',
    'yn - Trash cans are re-lined with fresh trash bags. Bags are in the back storage room.',
    'yn - All dirty linens are placed in the laundry container.',
    'yn - Cleaning products and chemicals are returned to their correct storage location.'
  ]],
  ['Part 3', '3F Exit temperature check', [
    'tf+°F c Refrigerator or reach-in cooler temperature at exit must be 40°F or below. Enter the actual temperature.',
    'tf+°F - Freezer temperature at exit must be 0°F or below. Enter the actual temperature.'
  ]],
  ['Part 3', '3G If you are the last person on site', [
    'yn - All lights are OFF (except required emergency and exit lighting).',
    'yn c Back door lock is pulled closed. Leave the sliding lock in the UNLOCKED position at all times to ensure access from the loading dock.',
    'yn - As you exit, be aware of your surroundings as you return to your vehicle.',
    'yn c Avenue facility status is updated to show you are departing.'
  ]],
  ['Part 3', '3H Avenue check-out', [
    'yn c All exit tasks above are complete before checking out in Avenue.',
    'yn c Checked out via the Avenue app, departure time logged. This is your official time of record.'
  ]]
];

/** Builds IChecklistQuestion rows. Ids start at -(base + 1): the numbers are only keys, the document numbers are not shown. */
export function buildQuestions(kind: AnyCheckInKind, secs: Sec[], base: number): IChecklistQuestion[] {
  const out: IChecklistQuestion[] = [];
  secs.forEach(([part, section, rows]) => rows.forEach(r => {
    const m: RegExpExecArray | null = /^(\S+) (c|-) ([\s\S]+)$/.exec(r);
    if (!m) { throw new Error(`Bad checklist row: ${r}`); }
    const n: number = out.length + 1;
    out.push({ id: -(base + n), kind, order: n, text: `${part}|${section}|${m[1]}|${m[2]}|${m[3]}` });
  }));
  return out;
}

export const FALLBACK_ENTRY: IChecklistQuestion[] = buildQuestions('Entry', ENTRY, 0);
export const FALLBACK_EXIT: IChecklistQuestion[] = buildQuestions('Exit', EXIT, 1000);

/** A placeholder row left in the list (text starts with "Sample:", any case). */
export const isSampleQuestion = (q: { text: string }): boolean => /^\s*sample:/i.test(q.text);

/**
 * The one rule, decided per kind: the list's rows for a kind are legacy unless at least one carries the v2 section fields
 * ("part|section|type|c|text", checklistModel.ts). Legacy covers no rows, "Sample:" placeholders and the old plain questions,
 * so one leftover plain row (the old Exit "Kitchen Clean?") no longer hides the client's checklist.
 */
export function useBundledChecklist(own: { text: string }[]): boolean { return !own.some(q => parseQuestion({ id: 0, text: q.text }).structured); }

/**
 * Entry and Exit: the list's questions when they are v2, else the bundled client checklist. Wellness (and the rest) has no
 * bundled document: its plain rows are used as they are, except a list of only "Sample:" placeholders, which shows none.
 */
export function withFallback(questions: IChecklistQuestion[], kind: AnyCheckInKind): IChecklistQuestion[] {
  const own: IChecklistQuestion[] = questions.filter(q => q.kind === kind).sort((a, b) => a.order - b.order);
  if (kind === 'Entry' || kind === 'Exit') { return useBundledChecklist(own) ? (kind === 'Entry' ? FALLBACK_ENTRY : FALLBACK_EXIT) : own; }
  return own.every(isSampleQuestion) ? [] : own;
}
