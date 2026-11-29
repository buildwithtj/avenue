// [PROPOSED] Required-document catalogue from the client's "New Member Onboarding - Required Documents Checklist" (29 Nov 2026) for AvenueRequiredDocTypes.
// PURE. Needs the columns/choices added to lists.v2.json on 30 Nov (not on the live site). Rows for NEW doc types are staged Active = false.
// Left out on purpose (developer decision 29 Nov): client item 6 "Create an account at Home - CIVICS and provide login details" (the portal stores no third-party logins).
// Client items 8 and 9 repeat the FSM certificate and card of item 3 and are merged into it. Existing types keep their DocType value (ids stay stable).
export const NEW_DOC_TYPES = ['Government ID front', 'Government ID back', 'HACCP questionnaire', 'Business logo', 'Menu', 'Vehicle registration', 'License plate number', 'Floor plan'];
const COI = 'Flavors, LLC must be listed as an Additional Insured. Minimum coverage: Each Occurrence (bodily injury and property damage) $2,000,000; Personal and Advertising Injury $2,000,000; General Aggregate $2,000,000; Products / Completed Operations Aggregate $2,000,000; Fire Damage Legal Liability $300,000; Medical Payments (any one person) $10,000. A COI that does not list Flavors, LLC as Additional Insured or falls under these amounts is rejected.';

// ref = the client's item number. exists = DocType already present on the live list (AvenueRequiredDocTypes has 7 rows).
const ROWS = [
  ['A1a', 'Government ID front', 'A', 'Government-issued photo ID — driver\'s licence, front', 'Upload a clear photo or scan of the FRONT of your driver\'s licence or government-issued photo ID. Both front and back are required; partial submissions are not accepted.'],
  ['A1b', 'Government ID back', 'A', 'Government-issued photo ID — driver\'s licence, back', 'Upload a clear photo or scan of the BACK of your driver\'s licence or government-issued photo ID. Both front and back are required; partial submissions are not accepted.'],
  ['A2', 'Workers comp or waiver', 'A', 'Worker\'s compensation — exclusion certificate OR certificate of compliance', 'Submit ONE of two options. Option A (sole proprietors / exempt operators): request a Certificate of Exemption/Exclusion from the MD WCC portal and upload it. Option B: upload the Certificate of Compliance from your insurance carrier confirming an active Worker\'s Compensation policy. Activation does not proceed until this is verified.'],
  ['A3a', 'Food safety manager', 'A', 'Food Service Manager (FSM) certificate', 'Upload your Food Service Manager certificate. The certificate and the card are two separate uploads. If you do not have one yet, notify the Flavors Admin Team before applying.'],
  ['A3b', 'Food manager card', 'A', 'Food Service Manager (FSM) card', 'Upload your Food Service Manager card (issued by the local health department). The certificate and the card are two separate uploads. If you do not have your card, notify the Flavors Admin Team.'],
  ['A4', 'MD good standing', 'A', 'Good standing screenshot — MD Business Express', 'Search for your registered business entity and upload a clear screenshot showing your business name, entity ID and "Good Standing" status. Your business must be in Good Standing with the State of Maryland.'],
  ['A5', 'Liability insurance', 'A', 'Business insurance — Certificate of Insurance (COI) with Flavors, LLC as Additional Insured', COI],
  ['A7', 'HACCP questionnaire', 'A', 'Completed HACCP intake questionnaire', 'Complete the HACCP questionnaire (English or Spanish) in Avenue, or upload it.'],
  ['A10', 'Business logo', 'A', 'Business logo', 'Upload your business logo.'],
  ['A11', 'Menu', 'A', 'Copy of menu', 'Upload a copy of your full menu.'],
  ['M1', 'Vehicle registration', 'B', 'Food truck / trailer vehicle registration', 'Registration must be current and match the vehicle used in your mobile food operation. Expired registrations are not accepted.'],
  ['M2', 'License plate number', 'B', 'License plate number', 'Enter the plate number in your Avenue profile, or submit it as part of the vehicle registration.', 'Text'],
  ['M3', 'Floor plan', 'B', 'Labeled floor plan of food truck / trailer', 'The floor plan must clearly identify all major equipment, workstations and storage areas. PDF, PNG, JPG or a professionally drawn diagram. Unlabeled or illegible plans are returned.']
];
export const EXISTING_ACTIVE = ['County food permit', 'MD good standing', 'Liability insurance', 'Workers comp or waiver', 'Food safety manager', 'Food manager card', 'Food handler card'];
/** Live types the client's list does not mention: left exactly as they are (no row written) until Flavors answers Q-S2. */
export const NOT_IN_CLIENT_LIST = EXISTING_ACTIVE.filter(t => !ROWS.some(r => r[1] === t));

export function buildDocTypes({ facilityId = 'flavors-hyattsville' } = {}) {
  return ROWS.map(([ref, DocType, Section, Label, HelpText, InputKind = 'File'], i) => {
    const isNew = NEW_DOC_TYPES.includes(DocType);
    return { key: DocType, ref, isNew, fields: { Title: DocType, FacilityId: facilityId, DocType, Section, AppliesTo: Section === 'A' ? 'All members' : 'Mobile kitchen only', Label, HelpText, InputKind, SortOrder: (i + 1) * 10, Active: !isNew } };
  });
}
