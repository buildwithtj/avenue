// Load the 3 Dec 2026 member checklist (schema/checklist.v3.rows.json, built by schema/checklist.v3.build.py) into
// AvenueChecklistQuestions. Paste in the console of a page on https://bstreethq.sharepoint.com/sites/Avenue as TDDAdmin.
// 1) checks the signed-in user, 2) returns a snapshot of every row (save it to schema/snapshots/3dec-AvenueChecklistQuestions.json),
// 3) with APPLY=true: adds the new rows (Active = Yes) for any QuestionKey not present, then sets Active = No on the old active
// Entry/Exit rows. Nothing is deleted. Rollback: Active = No on the mc3-* rows, Active = Yes on the ids in OLD_IDS of the report.
async function checklist3decLoad(ROWS, APPLY) {
  const web = location.origin + '/sites/Avenue';
  const h = { Accept: 'application/json;odata=nometadata' };
  const me = await (await fetch(web + '/_api/web/currentuser', { headers: h })).json();
  const digest = (await (await fetch(web + '/_api/contextinfo', { method: 'POST', headers: h })).json()).FormDigestValue;
  const L = web + "/_api/web/lists/getbytitle('AvenueChecklistQuestions')";
  const all = (await (await fetch(L + '/items?$top=1000&$select=Id,Title,FacilityId,Kind,Question,SortOrder,Active,QuestionKey', { headers: h })).json()).value;
  const have = new Set(all.map(r => r.QuestionKey));
  const oldIds = all.filter(r => r.Active && (r.Kind === 'Entry' || r.Kind === 'Exit') && !/^mc3-/.test(r.QuestionKey || '')).map(r => r.Id);
  const report = { user: me.Email || me.LoginName, rows: all.length, toAdd: ROWS.filter(r => !have.has(r.QuestionKey)).length, OLD_IDS: oldIds, snapshot: all };
  if (!APPLY) { return report; }
  const wh = { ...h, 'Content-Type': 'application/json;odata=nometadata', 'X-RequestDigest': digest };
  const added = [];
  for (const r of ROWS.filter(x => !have.has(x.QuestionKey))) {
    const res = await fetch(L + '/items', { method: 'POST', headers: wh, body: JSON.stringify(r) });
    if (!res.ok) { throw new Error(r.QuestionKey + ' ' + res.status + ' ' + (await res.text())); }
    added.push((await res.json()).Id);
  }
  for (const id of oldIds) {
    const res = await fetch(L + '/items(' + id + ')', { method: 'POST', headers: { ...wh, 'X-HTTP-Method': 'MERGE', 'IF-MATCH': '*' }, body: JSON.stringify({ Active: false }) });
    if (!res.ok) { throw new Error('deactivate ' + id + ' ' + res.status); }
  }
  return { ...report, snapshot: undefined, added };
}
