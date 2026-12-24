import * as React from 'react';
import styles from './Staff.module.scss';
import { go, useAction, useFacility, useList, useNow, useRoute, useStaff } from './context';
import { Btn, Detail, Empty, Facts, Form, Go, Icon, IconBtn, Page, Panel, Ready, Rows, Sec, Select, Split, Switch, Text, Word, cx, useForm } from './ui';
import { RecordLists, Records } from './Records';
import { Equipment } from './Equipment';
import { Questions } from './Questions';
import { openWeb } from './docs';
import { stripeState, useAnswer } from './Payments';
import * as A from '../../staff/actions';
import { EDITABLE, metaOf } from '../../staff/records';
import { SCHEMA, type IAvenueDiningTables, type IAvenueEventItems, type IAvenueFacilities, type IAvenueFacilityPrivate, type IAvenuePlans, type IAvenueStaffCapabilities, type IAvenueSupportCategories, type ListName } from '../../staff/schema.generated';
import type { Capability } from '../../staff/types';
import { date, dateTime, hours, money, plural, today } from '../../staff/format';

const choices = (l: ListName, n: string): string[] => (SCHEMA[l].fields.filter(f => f.name === n)[0] || { choices: [] }).choices || [];

type Flag = 'PaymentsRequired' | 'StripeBillingOn' | 'DiscountCouponOn' | 'OverageBillingOn' | 'MemberEmailsOn' | 'RenewalRemindersOn' | 'StripeEmailsOn' | 'SensorsOn' | 'TestToolsOn';
interface ISwitch { f: Flag; label: string; hint: string; on?: string; off?: string }
/** The wording of the Power Apps switches. `on` and `off` are asked first; without them the switch saves at once. */
export const SWITCHES: { title: string; of: ISwitch[] }[] = [
  { title: 'Payments', of: [
    { f: 'PaymentsRequired', label: 'Payments required', hint: 'New members pay before onboarding starts.', on: 'New members pay through Stripe before onboarding starts. Stripe is in test mode.' },
    { f: 'StripeBillingOn', label: 'Stripe billing', hint: 'Plans, invoices and payments go through Stripe (test mode).', on: 'Plans, invoices, payments and Additional Hours go through Stripe (test mode).' },
    { f: 'DiscountCouponOn', label: '100% discount coupon', hint: 'Every charge is $0.', on: 'Every charge is discounted: members pay $0.', off: 'Members pay the plan price from the next charge.' },
    { f: 'OverageBillingOn', label: 'Bill Additional Hours', hint: 'Added to the monthly invoice. When off, they are only recorded.', on: 'Additional Hours are added to members\' monthly invoices.' }] },
  { title: 'E-mail', of: [
    { f: 'MemberEmailsOn', label: 'Member e-mails', hint: 'Reservation decisions, reminders, missed Check-Ins and notices.', on: 'Members get e-mails about reservation decisions, reminders, missed Check-Ins and notices.', off: 'Members get no e-mails about reservations, reminders, missed Check-Ins or notices.' },
    { f: 'RenewalRemindersOn', label: 'Document renewal reminders', hint: 'Expiring and expired documents. Needs Member e-mails on.', on: 'Members with expiring or expired documents are e-mailed daily.' },
    { f: 'StripeEmailsOn', label: 'Stripe receipts and invoices by e-mail', hint: 'Sent to members by Stripe.', on: 'Stripe e-mails invoices and receipts to members.' }] },
  { title: 'Kitchen', of: [{ f: 'SensorsOn', label: 'Sensors', hint: 'Temperature readings from Swift Sensors.' }, { f: 'TestToolsOn', label: 'Test tools', hint: 'Shows Reset (Testing) on each member. Keep off once members use Avenue.' }] }
];
/** Never set means on for member e-mails, off for the rest. */
export const isOn = (f: IAvenueFacilities, k: Flag): boolean => (k === 'MemberEmailsOn' ? f[k] !== false : !!f[k]);
function Switches({ f }: { f: IAvenueFacilities }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const ok: boolean = s.can('ManageMembers');
  const flip = async (w: ISwitch, v: boolean): Promise<void> => {
    const warn: string | undefined = v ? w.on : w.off;
    if (warn && await s.ask({ title: `Turn ${v ? 'ON' : 'OFF'} ${w.label}?`, text: warn, yes: v ? 'Turn On' : 'Turn Off', bad: !v }) === undefined) { return; }
    await run(w.f, () => s.store.update('AvenueFacilities', f.Id, { [w.f]: v }), `${w.label}: ${v ? 'ON' : 'OFF'}.`);
  };
  return <div className={styles.grid}>{SWITCHES.map(g => <Panel key={g.title} title={g.title}>{g.of.map(w => <Switch key={w.f} label={w.label} hint={w.hint} value={isOn(f, w.f)} off={!ok || !!busy} onChange={v => { flip(w, v).catch(() => undefined); }} />)}</Panel>)}</div>;
}
function Emails({ f }: { f: IAvenueFacilities }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const ok: boolean = s.can('ManageMembers'); const [v, set] = useForm({ a: f.StaffAlertEmail || '', r: f.ReplyToEmail || '', n: f.FromName || '' });
  const bad = (x: string): string => (x.trim() && !A.isEmail(x) ? 'Enter a valid e-mail or leave it empty.' : ''); const err: string = bad(v.a) || bad(v.r) || (v.n.trim().length > 80 ? 'Use 80 characters or fewer.' : '');
  const same: boolean = v.a === (f.StaffAlertEmail || '') && v.r === (f.ReplyToEmail || '') && v.n === (f.FromName || '');
  return <Panel><Form onSubmit={() => { if (!err && !same && ok) { run('e', () => s.store.update('AvenueFacilities', f.Id, { ...(v.a !== (f.StaffAlertEmail || '') ? { StaffAlertEmail: v.a.trim().toLowerCase() } : {}), ...(v.r !== (f.ReplyToEmail || '') ? { ReplyToEmail: v.r.trim().toLowerCase() } : {}), ...(v.n !== (f.FromName || '') ? { FromName: v.n.trim() } : {}) }), 'Saved.').catch(() => undefined); } }}>
    <Text label="Staff alerts go to" type="email" value={v.a} onChange={set('a')} off={!ok} error={bad(v.a) || undefined} /><Text label="Members' replies go to" type="email" value={v.r} onChange={set('r')} off={!ok} error={bad(v.r) || undefined} /><Text label="Name shown in e-mails" value={v.n} onChange={set('n')} off={!ok} max={80} />
    {ok && <div className={cx(styles.acts, styles.wide)}><Btn submit kind="ink" off={!!err || same} why={err || 'Nothing has changed.'} busy={busy === 'e'}>Save</Btn></div>}</Form></Panel>;
}
function Stripe({ f }: { f: IAvenueFacilities }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const [id, setId] = React.useState<string>(''); const a = useAnswer(id); const ok: boolean = s.can('ManageMembers');
  const send = (k: 'AccountLink' | 'ConnectStatus'): void => { run(k, () => A.stripeRequest(s, k).then(setId), 'Checking with Stripe. This can take two minutes.').catch(() => undefined); };
  return <Panel><Facts of={[['Status', stripeState(f)], ['Mode', 'Test mode only'], ['Last checked', dateTime(f.StripeStatusAt) || 'Never']]} />
    {a && <div className={cx(styles.al, styles.alok)}><p><b>{a.text}</b></p></div>}<br />
    <div className={styles.acts}>{a && a.link && <Btn kind="ink" onClick={() => openWeb(a.link)}>Open Stripe</Btn>}<Btn off={!ok} why="Your account cannot change this." busy={busy === 'AccountLink'} onClick={() => send('AccountLink')}>{!f.StripeAccountId ? 'Set Up Stripe' : !f.StripeDetailsSubmitted || !f.StripeChargesEnabled ? 'Continue Stripe Setup' : 'Update Stripe Details'}</Btn><Btn off={!ok} why="Your account cannot change this." busy={busy === 'ConnectStatus'} onClick={() => send('ConnectStatus')}>Refresh Status</Btn></div></Panel>;
}

const RULES: [keyof IAvenueFacilities & string, string, string][] = [['MinBookingMinutes', 'Shortest reservation', 'Minutes'], ['MaxBookingMinutes', 'Longest reservation', 'Minutes'], ['BookingStepMinutes', 'Time step', 'Minutes'], ['EarlyEntryMinutes', 'Early Access', 'Minutes before the start'], ['CleanupMinutes', 'Post-Reservation Cleanup', 'Minutes'], ['CheckoutAlertMinutes', 'Reservation Ending Soon alert', 'Minutes before the end'], ['EntryGraceMinutes', 'Late Check-In after', 'Minutes, 0 to 240'], ['ExitGraceMinutes', 'Late Check-Out after', 'Minutes, 0 to 240'], ['MaxCompaniesInKitchen', 'Most companies in the kitchen', 'At one time'], ['MinPrepTables', 'Fewest prep tables', 'Per reservation']];
/** Empty means no rule. */
export function rulesProblem(v: Record<string, string>): string {
  const t = (k: string): string => (v[k] || '').trim(); const n = (k: string): number => Number(t(k));
  return RULES.some(([k]) => t(k) && !(n(k) >= 0)) ? 'Each rule must be empty or a number from 0 up.' : ['EntryGraceMinutes', 'ExitGraceMinutes'].some(k => n(k) > 240) ? 'Late Check-In and Check-Out minutes must be between 0 and 240.'
    : (t('MinBookingMinutes') && t('MaxBookingMinutes') && n('MinBookingMinutes') > n('MaxBookingMinutes')) || (t('BookingStepMinutes') && !(n('BookingStepMinutes') > 0)) ? 'The shortest cannot be above the longest, and the step must be above 0.' : '';
}
function Rules({ f }: { f: IAvenueFacilities }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const init: Record<string, string> = {}; RULES.forEach(([k]) => { init[k] = f[k] === null || f[k] === undefined ? '' : String(f[k]); });
  const [v, set] = useForm(init); const [auto, setAuto] = React.useState<boolean>(!!f.AutoApproveWhenFree); const ok: boolean = s.can('ManageMembers'); const err: string = rulesProblem(v); const same: boolean = auto === !!f.AutoApproveWhenFree && RULES.every(([k]) => v[k] === init[k]);
  const save = (): void => { if (err || same || !ok) { return; } const out: Record<string, unknown> = auto !== !!f.AutoApproveWhenFree ? { AutoApproveWhenFree: auto } : {}; RULES.forEach(([k]) => { if (v[k] === init[k]) { return; } out[k] = v[k].trim() ? Number(v[k]) : null; }); run('r', () => s.store.update('AvenueFacilities', f.Id, out), 'Rules saved.').catch(() => undefined); };
  return <Panel><Form onSubmit={save}>{RULES.map(([k, l, h]) => <Text key={k} label={l} hint={h} type="number" value={v[k]} onChange={set(k)} off={!ok} />)}<div className={styles.wide}><Switch label="Approve automatically when available" hint="Off: staff approve every request." value={auto} onChange={setAuto} off={!ok} /></div>
    {ok && <div className={cx(styles.acts, styles.wide)}><Btn submit kind="ink" off={!!err || same} why={err || 'Nothing has changed.'} busy={busy === 'r'}>Save Rules</Btn></div>}{err && <p className={cx(styles.bad, styles.wide)} role="alert">{err}</p>}</Form></Panel>;
}

function Table({ t, all }: { t?: IAvenueDiningTables; all: IAvenueDiningTables[] }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const ok: boolean = s.can('ManageEquipment'); const [f, set] = useForm({ id: (t && t.TableId) || '', seats: t ? String(t.Seats || '') : '', on: t ? !!t.Active : true });
  const id: string = f.id.trim().toLowerCase(); const why: string = !id || !(Number(f.seats) >= 1) ? 'Enter the table name and at least 1 seat.' : ''; const old = t || all.filter(x => x.TableId === id)[0];
  const save = (): void => { if (why || !ok) { return; } const v = { Title: id, TableId: id, Seats: Number(f.seats), Active: f.on }; run('s', () => (old ? s.store.update('AvenueDiningTables', old.Id, v).then(() => old.Id) : s.store.add('AvenueDiningTables', v)).then(n => go('setup', 'tables', n)), 'Table saved.').catch(() => undefined); };
  return <Detail title={t ? t.TableId : 'Add a Table'} sub="Dining room" acts={ok && <Btn kind="ink" off={!!why} why={why} busy={busy === 's'} onClick={save}>Save Table</Btn>}><Form onSubmit={save}><Text label="Table" value={f.id} onChange={set('id')} off={!!t || !ok} hint={!t && old ? 'Already in the list. Saving updates it.' : undefined} /><Text label="Seats" type="number" value={f.seats} onChange={set('seats')} off={!ok} /><div className={styles.wide}><Switch label="Active" value={f.on} onChange={set('on')} off={!ok} /></div></Form></Detail>;
}
const usd = (c?: number | null): string => (c === null || c === undefined ? '' : (c / 100).toFixed(2));
function Plan({ p, all }: { p?: IAvenuePlans; all: IAvenuePlans[] }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const ok: boolean = s.can('ManageMembers'); const [f, set] = useForm({ id: (p && p.PlanId) || '', h: p ? String(p.MonthlyHours ?? '') : '', price: usd(p && p.PriceCents), card: usd(p && p.CardPriceCents), rate: p && p.ExtraHourRate !== null && p.ExtraHourRate !== undefined ? String(p.ExtraHourRate) : '', group: p ? p.PlanGroup || '' : 'Emerging', open: p ? p.OpenToNew !== false : true });
  const num = (x: string): boolean => !x.trim() || Number(x) >= 0; const why: string = !f.id.trim() || !f.h.trim() || !(Number(f.h) >= 0) ? 'Enter the plan and its monthly hours.' : !num(f.price) || !num(f.card) || !num(f.rate) ? 'Prices and the rate must be empty or a number from 0 up.' : ''; const old = p || all.filter(x => x.PlanId === f.id.trim())[0];
  const used: number = useList('AvenueMembers').rows.filter(m => p && m.PlanId === p.PlanId && m.Status !== 'Inactive').length;
  const save = (): void => { if (why || !ok) { return; } const v = { PlanId: f.id.trim(), MonthlyHours: Number(f.h), ExtraHourRate: f.rate.trim() ? Number(f.rate) : null, PriceCents: f.price.trim() ? A.cents(f.price) : null, CardPriceCents: f.card.trim() ? A.cents(f.card) : null, PlanGroup: f.group || null, OpenToNew: f.open, Active: true };
    run('s', () => (old ? s.store.update('AvenuePlans', old.Id, v).then(() => old.Id) : s.store.add('AvenuePlans', { ...v, Title: v.PlanId })).then(n => go('setup', 'plans', n)), 'Plan saved. Its display name is kept.').catch(() => undefined); };
  const flip = (): void => { if (!p) { return; } (p.Active ? s.ask({ title: 'Remove this plan?', text: `Hidden from new members. ${plural(used, 'existing member')} keep it.`, yes: 'Remove', bad: true }) : Promise.resolve('')).then(n => (n === undefined ? false : run('x', () => s.store.update('AvenuePlans', p.Id, { Active: !p.Active }), p.Active ? 'Plan removed.' : 'Plan reactivated.'))).catch(() => undefined); };
  return <Detail title={p ? p.Title || p.PlanId : 'Add a Plan'} sub={p && `${p.PlanId}, ${plural(used, 'member')}`} word={p && <Word t={p.Active ? 'ok' : 'mute'}>{p.Active ? 'Active' : 'Removed'}</Word>} acts={ok && <><Btn kind="ink" off={!!why} why={why} busy={busy === 's'} onClick={save}>Save Plan</Btn>{p && <Btn kind={p.Active ? 'bad' : undefined} busy={busy === 'x'} onClick={flip}>{p.Active ? 'Remove' : 'Reactivate'}</Btn>}</>}>
    <Form onSubmit={save}><Text label="Plan" value={f.id} onChange={set('id')} off={!!p || !ok} hint={!p && old ? 'Already in the list. Saving updates it.' : undefined} /><Text label="Monthly Allotment (hours)" type="number" value={f.h} onChange={set('h')} off={!ok} /><Text label="Price ($)" type="number" value={f.price} onChange={set('price')} off={!ok} /><Text label="Price by card ($)" type="number" value={f.card} onChange={set('card')} off={!ok} /><Text label="Additional Hours, each ($)" type="number" value={f.rate} onChange={set('rate')} off={!ok} /><Select label="Group" value={f.group} onChange={set('group')} off={!ok} empty="None" options={choices('AvenuePlans', 'PlanGroup')} /><div className={styles.wide}><Switch label="Open to new members" value={f.open} onChange={set('open')} off={!ok} /></div></Form></Detail>;
}
/** Paid items for private events (client, 24 Dec 2026): staff add them with the fee; no fee means Flavors quotes it. The id never changes. */
function EventItem({ t, all }: { t?: IAvenueEventItems; all: IAvenueEventItems[] }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const ok: boolean = s.can('ManageMembers'); const [f, set] = useForm({ n: (t && t.Title) || '', g: (t && t.ItemGroup) || '', fee: usd(t && t.FeeCents), o: t ? String(t.SortOrder ?? '') : String(all.reduce((m, x) => Math.max(m, x.SortOrder || 0), 0) + 10), many: !!(t && t.AllowQuantity), on: t ? !!t.Active : true });
  const n: string = f.n.trim(); const id: string = (t && t.ItemId) || n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60); const same = (a: string): boolean => all.some(x => x.Id !== (t && t.Id) && (x.Title || '').trim().toLowerCase() === a.toLowerCase());
  const why: string = !n || !id || !f.g ? 'Enter the name and choose where it is shown.' : f.fee.trim() && !(Number(f.fee) >= 0 && Number(f.fee) <= 1000000) ? 'The fee must be empty or a number from 0 up.' : f.o.trim() === '' || isNaN(Number(f.o)) ? 'Enter the order as a number.' : same(n) || all.some(x => x.Id !== (t && t.Id) && x.ItemId === id) ? 'This item already exists.' : '';
  const save = (): void => { if (why || !ok) { return; } const v = { Title: n.slice(0, 255), ItemId: id, ItemGroup: f.g, FeeCents: f.fee.trim() ? A.cents(f.fee) : null, AllowQuantity: f.many, SortOrder: Number(f.o), Active: f.on }; run('s', () => (t ? s.store.update('AvenueEventItems', t.Id, v) : s.store.add('AvenueEventItems', v).then(x => go('setup', 'eventitems', x))), t ? 'Item saved.' : 'Item added.').catch(() => undefined); };
  const del = (): void => { if (!t) { return; } s.ask({ title: 'Delete this item?', text: 'Members can no longer ask for it. Requests already sent keep it.', yes: 'Delete', bad: true }).then(x => (x === undefined ? false : run('x', () => s.store.recycle('AvenueEventItems', t.Id), 'Item deleted.'))).catch(() => undefined); };
  return <Detail title={t ? t.Title : 'Add an Item'} acts={ok && <><Btn kind="ink" off={!!why} why={why} busy={busy === 's'} onClick={save}>{t ? 'Save Item' : 'Add Item'}</Btn>{t && s.owner && <Btn kind="bad" busy={busy === 'x'} onClick={del}>Delete</Btn>}</>}><Form onSubmit={save}><Text label="Name" value={f.n} onChange={set('n')} off={!ok} max={255} error={why.indexOf('This item') === 0 ? why : undefined} /><Select label="Shown under" value={f.g} onChange={set('g')} off={!ok} options={['Equipment', 'Services']} /><Text label="Fee ($)" type="number" value={f.fee} onChange={set('fee')} off={!ok} hint="Empty shows Quoted" /><Text label="Order" type="number" value={f.o} onChange={set('o')} off={!ok} /><div className={styles.wide}><Switch label="Members choose how many" hint="The fee is for each one." value={f.many} onChange={set('many')} off={!ok} /><Switch label="Shown to members" value={f.on} onChange={set('on')} off={!ok} /></div></Form></Detail>;
}
/** In a private list members cannot read. The code goes into the clean-up and check-in e-mails; an empty one leaves that line out. */
function TrashCode({ row }: { row?: IAvenueFacilityPrivate }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const old: string = (row && row.TrashRoomCode) || ''; const [v, set] = React.useState<string>(old); const same: boolean = v.trim() === old;
  const save = (): void => { if (same) { return; } const x = { TrashRoomCode: v.trim() || null }; run('t', () => (row ? s.store.update('AvenueFacilityPrivate', row.Id, x) : s.store.add('AvenueFacilityPrivate', { Title: 'Trash Room', ...x }).then(() => undefined)), 'Saved.').catch(() => undefined); };
  return <Panel><Form onSubmit={save}><Text label="Code" value={v} onChange={set} max={60} hint="Sent to members in their Check-In and Cleanup & Required Checkout e-mails." /><div className={cx(styles.acts, styles.wide)}><Btn submit kind="ink" off={same} why="Nothing has changed." busy={busy === 't'}>Save</Btn></div></Form></Panel>;
}
function RequiredDocs(): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const ok: boolean = s.can('ManageDocuments'); const st = useList('AvenueRequiredDocTypes'); const on = st.rows.filter(t => t.Active).sort((a, b) => (a.SortOrder || 0) - (b.SortOrder || 0)); const left: string[] = choices('AvenueRequiredDocTypes', 'DocType').filter(t => !on.some(x => x.DocType === t)); const [t, setT] = React.useState<string>('');
  const add = (): void => { if (!t) { return; } const old = st.rows.filter(x => x.DocType === t && !x.Active)[0]; run('a', () => (old ? s.store.update('AvenueRequiredDocTypes', old.Id, { Active: true }) : s.store.add('AvenueRequiredDocTypes', { Title: t, DocType: t, Active: true })).then(() => setT('')), 'Now required.').catch(() => undefined); };
  const off = (id: number, name: string): void => { s.ask({ title: `Stop requiring ${name}?`, text: 'Members are no longer asked for it. Documents already sent are kept.', yes: 'Remove', bad: true }).then(n => (n === undefined ? false : run(`r${id}`, () => s.store.update('AvenueRequiredDocTypes', id, { Active: false }), 'No longer required.'))).catch(() => undefined); };
  return <Panel title="Required Documents">{ok && <Form onSubmit={add}><Select label="Add a document" value={t} onChange={setT} options={left} /><div className={styles.acts}><Btn submit kind="ink" off={!t} why="Choose the document." busy={busy === 'a'}>Require</Btn></div></Form>}
    <Ready of={st}>{() => <Rows empty="No documents are required." of={on.map(x => ({ key: x.Id, title: x.Label || x.DocType, sub: x.AppliesTo || 'All members', acts: ok && <Btn kind="text" busy={busy === `r${x.Id}`} onClick={() => off(x.Id, x.Label || x.DocType || '')}>Remove</Btn> }))} />}</Ready>
    <Sec title="Who Is Missing What"><p className={styles.mute}>See Onboarding, Documents.</p><br /><Go to={['onboarding', 'documents']} className={cx(styles.btn, styles.line)}>Open Documents</Go></Sec></Panel>;
}
function Topic({ t, all }: { t?: IAvenueSupportCategories; all: IAvenueSupportCategories[] }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const ok: boolean = s.can('ManageMembers'); const [f, set] = useForm({ n: (t && t.Title) || '', o: t ? String(t.SortOrder ?? '') : String(all.reduce((m, x) => Math.max(m, x.SortOrder || 0), 0) + 10), on: t ? !!t.Active : true });
  const used: number = useList('AvenueSupportCases').rows.filter(c => t && c.Category === t.Title).length; const n: string = f.n.trim();
  const why: string = !n ? 'Enter the topic.' : f.o.trim() === '' || isNaN(Number(f.o)) ? 'Enter the order as a number.' : t && used && n !== t.Title ? 'Messages use this topic, so it cannot be renamed. Hide it and add a new one.' : all.some(x => x.Id !== (t && t.Id) && (x.Title || '').toLowerCase() === n.toLowerCase()) ? 'That topic already exists.' : '';
  // A member may have written on this topic a second ago: the messages are read again before a rename or a delete.
  const free = async (check: boolean): Promise<void> => { if (check && t && (await s.store.fresh('AvenueSupportCases')).some(c => c.Category === t.Title)) { throw new Error('A message now uses this topic: hide it instead.'); } };
  const save = (): void => { if (why || !ok) { return; } const v = { Title: n.slice(0, 255), SortOrder: Number(f.o), Active: f.on }; run('s', () => (t ? free(n !== t.Title).then(() => s.store.update('AvenueSupportCategories', t.Id, v)) : s.store.add('AvenueSupportCategories', v).then(id => go('setup', 'topics', id))), t ? 'Topic saved.' : 'Topic added.').catch(() => undefined); };
  const del = (): void => { if (!t) { return; } s.ask({ title: 'Delete this topic?', yes: 'Delete', bad: true }).then(x => (x === undefined ? false : run('x', () => free(true).then(() => s.store.recycle('AvenueSupportCategories', t.Id)), 'Topic deleted.'))).catch(() => undefined); };
  return <Detail title={t ? t.Title : 'Add a Topic'} sub={t ? `${plural(used, 'message')} on this topic` : undefined} acts={ok && <><Btn kind="ink" off={!!why} why={why} busy={busy === 's'} onClick={save}>{t ? 'Save Topic' : 'Add Topic'}</Btn>{t && s.owner && <Btn kind="bad" off={!!used} why="Messages use this topic: hide it instead." busy={busy === 'x'} onClick={del}>Delete</Btn>}</>}><Form onSubmit={save}><Text label="Topic" value={f.n} onChange={set('n')} off={!ok} max={255} error={why.indexOf('Messages') === 0 || why.indexOf('That') === 0 ? why : undefined} /><Text label="Order" type="number" value={f.o} onChange={set('o')} off={!ok} /><div className={styles.wide}><Switch label="Shown to members" value={f.on} onChange={set('on')} off={!ok} /></div></Form></Detail>;
}

const CAPS: [Exclude<Capability, 'owner'>, string, string][] = [['ApproveBookings', 'Approve Reservations', 'Approve, decline and reserve for members'], ['ManageDocuments', 'Review Documents', 'Verify documents, place holds, edit checklists'], ['ViewPayments', 'See Payments', 'Invoices and expected payments'], ['ManageMembers', 'Manage Members', 'Members, applications, plans and switches'], ['PostNotices', 'Post Notices', 'Notices and e-mails to members'], ['ManageEquipment', 'Edit Equipment', 'Equipment and dining tables'], ['ViewEnvironment', 'See Sensors', 'Temperatures and daily log']];
type Caps = Record<Exclude<Capability, 'owner'>, boolean>;
const capsOf = (c?: IAvenueStaffCapabilities): Caps => CAPS.reduce((a, [k]) => ({ ...a, [k]: !!(c && c[k]) }), {} as Caps);
function Person({ c }: { c: IAvenueStaffCapabilities }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const [f, set, reset] = useForm<Caps>(capsOf(c)); const same: boolean = CAPS.every(([k]) => f[k] === !!c[k]);
  const off = (): void => { s.ask({ title: `Turn everything off for ${c.StaffEmail}?`, text: 'They can still sign in. To stop that, remove the account from the staff group in Microsoft 365.', yes: 'Deactivate', bad: true }).then(n => (n === undefined ? false : run('x', () => s.store.update('AvenueStaffCapabilities', c.Id, { ...capsOf(), Note: `Deactivated by ${s.me.email} on ${date(today())}` }).then(() => reset(capsOf())), 'Deactivated: every switch is off.'))).catch(() => undefined); };
  return <Detail name={c.StaffEmail || ''} title={c.StaffEmail} sub={c.Note} acts={<><Btn kind="ink" off={same} why="Nothing has changed." busy={busy === 's'} onClick={() => { run('s', () => s.store.update('AvenueStaffCapabilities', c.Id, f), 'Saved.').catch(() => undefined); }}>Save</Btn><Btn kind="bad" busy={busy === 'x'} onClick={off}>Deactivate (All Off)</Btn></>}>{CAPS.map(([k, l, h]) => <Switch key={k} label={l} hint={h} value={f[k]} onChange={set(k)} />)}</Detail>;
}
function NewPerson({ all }: { all: IAvenueStaffCapabilities[] }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const [e, setE] = React.useState<string>(''); const id: string = e.trim().toLowerCase(); const why: string = !A.isEmail(id) ? 'Enter a valid e-mail.' : all.some(x => (x.StaffEmail || '').toLowerCase() === id) ? 'This person is already in the list.' : '';
  const add = (): void => { if (!why) { run('a', () => s.store.add('AvenueStaffCapabilities', { Title: id, StaffEmail: id, ...capsOf() }).then(n => go('setup', 'staff', n)), 'Added with everything off. Turn on what they can do, then save.').catch(() => undefined); } };
  return <Detail title="Add a Person" sub="Add the account to the staff group in Microsoft 365 first. Anyone not listed here has full access." acts={<Btn kind="ink" off={!!why} why={why} busy={busy === 'a'} onClick={add}>Add Person</Btn>}><Form onSubmit={add}><Text label="Staff e-mail" type="email" value={e} onChange={setE} /></Form></Detail>;
}

/** Every part of Setup, in the words staff use: [id, name, what it is for, icon]. What changes most comes first. */
const SECTIONS: { title: string; of: [string, string, string, string][] }[] = [
  { title: 'Kitchen', of: [['equipment', 'Equipment', 'Add, edit or turn off what members can reserve', 'oven'], ['tables', 'Dining Tables', 'Tables and seats in the dining room', 'tbl'], ['eventitems', 'Private Event Items', 'Paid add-ons, services and fees', 'evt'], ['trash', 'Trash Room Code', 'Sent to members in their e-mails', 'key'], ['questions', 'Checklist Questions', 'Add, edit, reorder or turn off any question', 'chk']] },
  { title: 'Members', of: [['plans', 'Plans', 'Monthly hours and prices', 'mem'], ['documents', 'Required Documents', 'What members must send', 'doc'], ['topics', 'Message Topics', 'What members can choose when they write', 'msg'], ['rules', 'Reservation Rules', 'Lengths, Early Access and cleanup', 'clock']] },
  { title: 'Payments and E-mails', of: [['switches', 'On and Off Switches', 'Payments, member e-mails and sensors', 'set'], ['emails', 'E-mail Addresses', 'Where alerts and replies go', 'mail'], ['stripe', 'Stripe Account', 'Connection and status', 'pay']] },
  { title: 'Staff', of: [['staff', 'Staff Access', 'Who can do what', 'add'], ['records', 'All Records', 'Every saved record', 'file']] }
];
/** Setup opens on this: every part with what it holds now, and in amber what is still missing. */
function Home(): JSX.Element {
  const s = useStaff(); const f = useFacility(); const eq = useList('AvenueEquipment'); const tb = useList('AvenueDiningTables'); const pl = useList('AvenuePlans'); const tp = useList('AvenueSupportCategories'); const st = useList('AvenueStaffCapabilities'); const ev = useList('AvenueEventItems'); const pv = useList('AvenueFacilityPrivate');
  const on = (l: { rows: { Active?: boolean | null }[] }): number => l.rows.filter(x => x.Active).length; const loaded = (l: { loading: boolean; error?: string }, t: string): string => (l.loading || l.error ? '' : t); const missing = (t: string): JSX.Element => <Word t="warn">{t}</Word>;
  const now: Record<string, React.ReactNode> = {
    equipment: loaded(eq, `${on(eq)} on${eq.rows.length > on(eq) ? `, ${eq.rows.length - on(eq)} off` : ''}`), tables: loaded(tb, `${plural(on(tb), 'table')}, ${plural(tb.rows.filter(t => t.Active).reduce((n, t) => n + (t.Seats || 0), 0), 'seat')}`), eventitems: loaded(ev, plural(on(ev), 'item')),
    trash: loaded(pv, 'x') && (pv.rows[0] && pv.rows[0].TrashRoomCode ? 'Entered' : missing('Not entered')), plans: loaded(pl, `${pl.rows.filter(p => p.Active && p.OpenToNew !== false).length} open`), topics: loaded(tp, plural(on(tp), 'topic')),
    switches: f && `Member e-mails ${isOn(f, 'MemberEmailsOn') ? 'on' : 'off'}`, emails: f && (f.StaffAlertEmail ? 'Set' : missing('No alert address')), stripe: f && stripeState(f), staff: loaded(st, st.rows.length ? plural(st.rows.length, 'person', 'people') : 'Everyone')
  };
  return <nav className={styles.setHome} aria-label="Setup">{SECTIONS.map(g => <section key={g.title} className={styles.pn}><h2>{g.title}</h2><ul>{g.of.filter(x => x[0] !== 'staff' || s.owner).map(([k, l, h, i]) => <li key={k}><Go to={['setup', k]} className={styles.setRow}><Icon n={i} /><span className={styles.tx}><b>{l}</b><span>{h}</span></span>{now[k] && <span className={styles.setNow}>{now[k]}</span>}<Icon n="r" /></Go></li>)}</ul></section>)}</nav>;
}
function Section({ id, sub, rec }: { id: string; sub?: string; rec?: string }): JSX.Element {
  const s = useStaff(); const f = useFacility(); const fs = useList('AvenueFacilities'); const tb = useList('AvenueDiningTables'); const pl = useList('AvenuePlans'); const tp = useList('AvenueSupportCategories'); const st = useList('AvenueStaffCapabilities'); const ev = useList('AvenueEventItems'); const pv = useList('AvenueFacilityPrivate'); useNow();
  const base: string[] = ['setup', id]; const add = (ok: boolean, what: string): React.ReactNode => ok && <Go to={[...base, 'new']} className={cx(styles.btn, styles.ink)}>Add {what}</Go>; const by = <T extends { SortOrder?: number | null }>(a: T, b: T): number => (a.SortOrder || 0) - (b.SortOrder || 0);
  if (id === 'switches' || id === 'emails' || id === 'stripe' || id === 'rules') { return <Ready of={fs}>{() => (f ? id === 'switches' ? <Switches f={f} /> : id === 'emails' ? <Emails f={f} /> : id === 'stripe' ? <Stripe f={f} /> : <Rules f={f} /> : <Empty>The facility settings are missing.</Empty>)}</Ready>; }
  if (id === 'equipment') { return <Equipment open={sub} />; }
  if (id === 'tables') { return <Split state={tb} rows={tb.rows.slice().sort((a, b) => (a.TableId || '').localeCompare(b.TableId || '', undefined, { numeric: true }))} id={t => String(t.Id)} base={base} open={sub} back="Dining Tables" empty="No tables yet." tools={add(s.can('ManageEquipment'), 'Table')} create={s.can('ManageEquipment') && <Table all={tb.rows} />} row={t => ({ title: t.TableId, sub: plural(t.Seats || 0, 'seat'), side: !t.Active && <Word>Off</Word> })} detail={t => <Table t={t} all={tb.rows} />} />; }
  if (id === 'eventitems') { return <Split state={ev} rows={ev.rows.slice().sort(by)} id={t => String(t.Id)} base={base} open={sub} back="Private Event Items" empty="No items yet." tools={add(s.can('ManageMembers'), 'Item')} create={s.can('ManageMembers') && <EventItem all={ev.rows} />} row={t => ({ title: t.Title, sub: t.ItemGroup, side: <><b>{t.FeeCents === null || t.FeeCents === undefined ? 'Quoted' : money(t.FeeCents)}</b>{!t.Active && <Word>Hidden</Word>}</> })} detail={t => <EventItem t={t} all={ev.rows} />} />; }
  if (id === 'trash') { return s.can('ManageMembers') ? <Ready of={pv}>{() => <TrashCode row={pv.rows[0]} />}</Ready> : <Empty>Your account cannot see this.</Empty>; }
  if (id === 'plans') { return <Split state={pl} rows={pl.rows.slice().sort((a, b) => Number(!!b.Active) - Number(!!a.Active) || (a.PlanId || '').localeCompare(b.PlanId || ''))} id={p => String(p.Id)} base={base} open={sub} back="Plans" empty="No plans yet." tools={add(s.can('ManageMembers'), 'Plan')} create={s.can('ManageMembers') && <Plan all={pl.rows} />} row={p => ({ title: p.Title || p.PlanId, sub: `${hours(p.MonthlyHours)} a month`, side: <><b>{p.PriceCents ? money(p.PriceCents) : 'No price'}</b>{!p.Active ? <Word>Removed</Word> : p.OpenToNew !== false ? <Word t="ok">Open</Word> : <Word>Closed to new</Word>}</> })} detail={p => <Plan p={p} all={pl.rows} />} />; }
  if (id === 'documents') { return <RequiredDocs />; }
  if (id === 'topics') { return <Split state={tp} rows={tp.rows.slice().sort(by)} id={t => String(t.Id)} base={base} open={sub} back="Message Topics" empty="No topics yet." tools={add(s.can('ManageMembers'), 'Topic')} create={s.can('ManageMembers') && <Topic all={tp.rows} />} row={t => ({ title: t.Title, side: !t.Active && <Word>Hidden</Word> })} detail={t => <Topic t={t} all={tp.rows} />} />; }
  if (id === 'questions') { return <Questions kind={sub} open={rec} />; }
  if (id === 'staff') { return s.owner ? <Split state={st} rows={st.rows.slice().sort((a, b) => (a.StaffEmail || '').localeCompare(b.StaffEmail || ''))} id={c => String(c.Id)} base={base} open={sub} back="Staff Access" empty="No one is listed, so every staff account has full access." tools={add(true, 'Person')} create={<NewPerson all={st.rows} />} row={c => ({ name: c.StaffEmail || '', title: c.StaffEmail, sub: `${CAPS.filter(([k]) => c[k]).length} of ${CAPS.length} on` })} detail={c => <Person c={c} />} /> : <Empty>Only the owner can change staff access.</Empty>; }
  const list: ListName | undefined = EDITABLE.filter(l => l === sub)[0];
  return list ? <Records key={list} list={list} open={rec} /> : <Panel><div className={styles.parts}><RecordLists /></div></Panel>;
}
export function Setup(): JSX.Element {
  const route = useRoute(); const id: string = route[1] || ''; const list: string | undefined = id === 'records' ? route[2] : undefined;
  if (!id) { return <Page title="Setup" sub="Choose what you want to change."><Home /></Page>; }
  const part = SECTIONS.reduce<[string, string, string, string][]>((a, g) => a.concat(g.of), []).filter(x => x[0] === id)[0]; const label: string = list ? (EDITABLE.indexOf(list as ListName) >= 0 && metaOf(list as ListName).label) || '' : part ? part[1] : '';
  const back: JSX.Element = <Go to={list ? ['setup', 'records'] : ['setup']} className={styles.back}><Icon n="l" />{list ? 'All Records' : 'Setup'}</Go>; const body: JSX.Element = <Section key={id} id={id} sub={route[2]} rec={route[3]} />;
  return <Page title={label} sub={list || !part ? undefined : part[2]} back={back}>{body}</Page>;
}
