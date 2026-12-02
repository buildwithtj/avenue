// NOT RUN. Loader for the 29 Nov 2026 seed sets (checklists, required document types) on the REAL Avenue site. Do not paste until the developer says so, and
// not before (1) the proposed columns exist (schema/reconcile.browser.js with the 30 Nov lists.v2.json) and (2) the dry-run doc docs/SEED_29NOV_DRYRUN.md is accepted.
// Paste schema/testkit.browser.js FIRST (defines window.AV), then set
//   window.__checklist = <JSON of buildChecklistRows(): node -e "import('./schema/checklist.v2.seed.mjs').then(m=>console.log(JSON.stringify(m.buildChecklistRows())))">
//   window.__doctypes  = <JSON of buildDocTypes():     node -e "import('./schema/doctypes.seed.mjs').then(m=>console.log(JSON.stringify(m.buildDocTypes())))">
//   window.__portal   = <JSON of buildPortalRows()>      MODE B, existing columns only (no schema change): member Entry/Exit with structure encoded in the Question text, upsert by Title
//   window.__staff    = <JSON of buildStaffItemRows()>   only if the list AvenueStaffChecklistItems exists (schema/staff-checklists.proposed.json)
// Use __checklist (mode A, needs the 30 Nov columns) OR __portal (mode B) for the member set, never both.
// APPLY=false (default) only REPORTS. APPLY=true adds missing rows and merges existing ones by QuestionKey / DocType. Never deletes. Rows go in as the seed says
// (Active = false); switching a set on is a separate, deliberate step. Sends no mail; check that no flow triggers on these two lists first.
window.seed29Load = async () => {
  const APPLY = window.APPLY === true, out = [];
  const run = async (list, rows, keyField) => {
    for (const { key, fields } of rows) {
      const found = await AV.query(list, `${keyField} eq '${String(key).replace(/'/g, "''")}'`, 'Id', 1);
      if (!APPLY) { out.push(`${found.length ? 'would update' : 'would add   '} ${list} ${key}`); continue; }
      if (found.length) { await AV.merge(list, found[0].Id, fields); out.push(`updated ${list}/${found[0].Id} ${key}`); }
      else { const j = await AV.add(list, fields); out.push(`added   ${list}/${j.Id} ${key}`); }
    }
  };
  if (window.__checklist) await run('AvenueChecklistQuestions', window.__checklist, 'QuestionKey');
  if (window.__portal) await run('AvenueChecklistQuestions', window.__portal, 'Title');
  if (window.__staff) await run('AvenueStaffChecklistItems', window.__staff, 'ItemKey');
  if (window.__doctypes) await run('AvenueRequiredDocTypes', window.__doctypes, 'DocType');
  AV.made.length = 0; // real catalogue rows: never in the cleanup tracker
  return { site: AV.web, apply: APPLY, rows: out };
};
