// Onboarding steps and fees from the client document "New Member Onboarding" (3 Dec 2026), in its own words where it states a
// rule. Information shown to members; Avenue does not charge any of these (Q-D4, Q-D5). Interpretation and open points:
// references/client-2026-12-03/NOTES.md section 4. Amounts in cents.
import { CLIENT_NAME } from './copy';

export type FeeGroup = 'Emerging' | 'Mobile Kitchen';

export interface IFee {
  label: string;
  cents: number;
  /** Who is paid. */
  payee: typeof CLIENT_NAME | 'Prince George\'s County' | 'WSSC';
  /** When and how often, in the document's words. */
  when: string;
  /** Only for this kind of member; undefined = everyone. */
  only?: FeeGroup;
}

export const FEES: IFee[] = [
  { label: 'Annual Membership Admin & Technology Fee', cents: 50000, payee: CLIENT_NAME, when: 'Yearly. Paid with your first membership payment before onboarding and registration begin; Flavors Culinary Hub | Hyattsville sends the payment link.' },
  { label: 'HACCP Development Fee', cents: 50000, payee: CLIENT_NAME, when: 'Once, only if you don\'t already have a HACCP plan and Flavors Culinary Hub | Hyattsville develops it (required by the Health Department). Paid by a HACCP plan payment link.' },
  { label: 'Prince George\'s County Annual Permit Fee (Food Service Facility Mobile Unit)', cents: 50820, payee: 'Prince George\'s County', when: 'Yearly, paid to the county upon submittal of documents.', only: 'Mobile Kitchen' },
  { label: 'Prince George\'s County Annual Permit Fee (High-Priority Food Service Facility)', cents: 100300, payee: 'Prince George\'s County', when: 'Yearly, paid to the county upon submittal of documents.', only: 'Emerging' },
  { label: 'Food Service Manager\'s Card', cents: 15300, payee: 'Prince George\'s County', when: 'Paid to the county upon submittal of documents, if you don\'t already have one.' },
  { label: 'Fats, Oils, and Grease (FOG) Fee', cents: 22000, payee: 'WSSC', when: 'Only if required by WSSC; collected after the permit has been approved.' }
];

export const feesFor = (g: FeeGroup | undefined): IFee[] => FEES.filter(f => !f.only || !g || f.only === g);

export const HIGH_PRIORITY_NOTE: string = 'High-Priority Food Service Facility: typically a healthcare facility or a facility that serves potentially hazardous food that is prepared a day or more in advance. They use food preparation methods that require the food to pass through temperature ranges of 41°F to 135°F two or more times before service, such as cooking, cooling, and reheating.';

export const REQUIREMENTS: string = 'Memberships require you to have a registered business in the State of Maryland, be in Good Standing, have an active EIN number, and have business insurance to utilize the kitchen.';

/** The document's two steps, in order. */
export const STEPS: { title: string; text: string }[] = [
  { title: 'Step 1: Membership and Fees', text: 'Onboarding and registration begin once your initial membership and the Annual Admin & Technology Fee have been paid.' },
  { title: 'Step 2: Documents', text: 'Begins once Step 1 has been completed: upload your required documents in Avenue (Documents). Flavors Culinary Hub | Hyattsville verifies them before your membership is activated.' }
];

export const FSM_COURSES: string = 'Food Service Manager\'s Certification (required for your permit): in person through the Restaurant Association of Maryland (Events), or online at servsafe.com (ServSafe Manager).';

export const RATE_INCREASE: string = 'Membership rates will be increasing on 1/1/2027.';

/** Custom Emerging-15 (document): the over-plan rule as Flavors wrote it. */
export const CUSTOM_RULE: string = 'Additional hours are added at $75/hr or you may scale up to the next tier, whichever is less expensive.';
export const isCustomPlan = (planId: string | undefined, name?: string): boolean => /custom/i.test(`${planId || ''} ${name || ''}`);
