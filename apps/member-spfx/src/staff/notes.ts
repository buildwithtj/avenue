// A request's notes as staff read them: the flow stores plain lines ("Start: 6:00 PM EST", "Total: ..."), the staff portal shows them as facts and amounts.
export interface INotes { facts: [string, string][]; bill: [string, string][]; total: string; quoted: boolean; deposit: string; text: string[] }
const usd = (n: number): string => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (s: string): number => Number(s.replace(/[$,]/g, ''));
/** "Simplicity $950.00 + Additional Hours 2 x $100.00 = $1,150.00, before quoted items. Refundable deposit $350.00 (separate)." */
function billOf(v: string): Pick<INotes, 'bill' | 'total' | 'quoted' | 'deposit'> | undefined {
  const m: RegExpExecArray | null = /^(.+) = (\$[\d,.]*\d)(.*)$/.exec(v); if (!m) { return undefined; }
  const bill: [string, string][] = [];
  for (const part of m[1].split(' + ')) {
    const many: RegExpExecArray | null = /^(.+?) (\d+(?:\.\d+)?) x (\$[\d,.]*\d)$/.exec(part); const one: RegExpExecArray | null = /^(.+?) (\$[\d,.]*\d)$/.exec(part);
    if (many) { bill.push([`${many[1]} (${many[2]} x ${many[3]})`, usd(Number(many[2]) * num(many[3]))]); } else if (one) { bill.push([one[1], one[2]]); } else { return undefined; }
  }
  return { bill, total: m[2], quoted: /before quoted items/.test(m[3]), deposit: (/deposit (\$[\d,.]*\d)/i.exec(m[3]) || ['', ''])[1] };
}
/** Nothing is dropped: a line that is not a fact or a sum stays as text. */
export function readNotes(notes: string | null | undefined): INotes {
  const out: INotes = { facts: [], bill: [], total: '', quoted: false, deposit: '', text: [] };
  (notes || '').split(/\r?\n/).map(x => x.trim()).filter(x => x).forEach(line => {
    const m: RegExpExecArray | null = /^([A-Z][A-Za-z ,/&()#-]{1,38}): (.+)$/.exec(line); const b = m && m[1] === 'Total' && !out.total ? billOf(m[2]) : undefined;
    if (b) { Object.assign(out, b); } else if (m) { out.facts.push([m[1], m[2]]); } else { out.text.push(line); }
  });
  return out;
}
