// Which documents a member has to send, and where each one stands (obRows, uMissGal and the applicant pipeline in gen.py).
import type { IAvenueMemberDocuments, IAvenuePlans, IAvenueRequiredDocTypes } from './schema.generated';
import type { Tone } from './rules';

/** Section B: mobile kitchens only. */
const MOBILE: string[] = ['Vehicle registration', 'License plate number', 'Floor plan'];
const low = (s: string | null | undefined): string => (s || '').toLowerCase();
export function requiredFor(planId: string | null | undefined, plans: IAvenuePlans[], types: IAvenueRequiredDocTypes[]): IAvenueRequiredDocTypes[] {
  const p: IAvenuePlans | undefined = plans.filter(x => x.PlanId === planId)[0];
  const mobile: boolean = /mobile|truck|trailer/.test(low(`${planId || ''} ${(p && p.Title) || ''} ${(p && p.PlanGroup) || ''}`));
  return types.filter(t => t.Active && (mobile || !(MOBILE.indexOf(t.DocType || '') >= 0 || t.AppliesTo === 'Mobile kitchen only'))).sort((a, b) => (a.SortOrder || 0) - (b.SortOrder || 0));
}
export const docFor = (memberId: string | null | undefined, type: string | null | undefined, docs: IAvenueMemberDocuments[]): IAvenueMemberDocuments | undefined => docs.filter(d => low(d.MemberId) === low(memberId) && d.DocType === type && !d.SupersededBy)[0];
export function docState(d: IAvenueMemberDocuments | undefined): { word: string; tone: Tone } {
  return !d ? { word: 'Missing', tone: 'bad' } : d.DocStatus === 'Expired' ? { word: 'Expired', tone: 'bad' } : d.Verified ? { word: 'Verified', tone: 'ok' } : d.RejectedAt ? { word: 'Rejected', tone: 'bad' } : { word: 'To verify', tone: 'warn' };
}
export interface INeed { type: IAvenueRequiredDocTypes; doc?: IAvenueMemberDocuments; word: string; tone: Tone }
export const needs = (memberId: string | null | undefined, planId: string | null | undefined, plans: IAvenuePlans[], types: IAvenueRequiredDocTypes[], docs: IAvenueMemberDocuments[]): INeed[] =>
  requiredFor(planId, plans, types).map(type => { const doc = docFor(memberId, type.DocType, docs); return { type, doc, ...docState(doc) }; });
/** Sent, not expired and not rejected. */
export const have = (n: INeed[]): number => n.filter(x => x.doc && x.word !== 'Expired' && x.word !== 'Rejected').length;
