// Swift Sensors units from the client sheet, tab "Temperature Sensors" (read 19 Nov 2026; docs/ENVIRONMENT_PLAN.md section 1).
// The sheet says 9 sensors but only 8 rows were readable; the 9th is still to be supplied (Q-E1).
// Q-E1 OPEN: two units share the sheet name "Complimentary Refrigerator 1" (A00L4N, A00JY1). They are told apart by the Swift id in the name until the client renames them.
// 22 Dec 2026 (developer): names are exactly those shown in Swift Sensors, types corrected, ranges widened (lower limits and A00JN6 = freezer: client to confirm, Q-12).
// A00L4N and A00JP7 have been offline since 22 Jun 2026 and keep the sheet's range.
const SS = 'SS3-102', SHEET = [36, 40], FRIDGE = [32, 41], FREEZER = [-20, 0];
const ROWS = [
  ['A00L4N', 'SS3-102 (A00L4N)', 'Fridge', 'Sink Room', SHEET],
  ['A00JY1', 'HALF DOOR REF-SS3-102 (A00JY1)', 'Fridge', 'Sink Room', FRIDGE],
  ['A00JJL', 'M-Back Fridge-SS3-102 (A00JJL)', 'Fridge', 'Storage Room', FRIDGE],
  ['A00JN6', 'SS3-102 (A00JN6)', 'Freezer', 'Storage Room', FREEZER],
  ['A00JP7', 'SS3-102 (A00JP7)', 'Fridge', 'Storage Room', SHEET],
  ['A00JPK', 'M-Front Fridge SS3-102(A00JPK)', 'Fridge', 'Storage Room', FRIDGE],
  ['A00JQ4', 'FULL REF #1-SS3-102 (A00JQ4)', 'Fridge', 'Storage Room', FRIDGE],
  ['A00JRF', 'FREEZER #1 - SS3-102 (A00JRF)', 'Freezer', 'Storage Room', FREEZER]
];

export function buildSensors() {
  return ROWS.map(([id, name, type, room, [min, max]]) => ({ key: id, fields: {
    Title: name, FacilityId: 'flavors-hyattsville', SensorId: id, Model: SS, UnitName: name, UnitType: type, Room: room,
    MinF: min, MaxF: max, Active: true } }));
}
