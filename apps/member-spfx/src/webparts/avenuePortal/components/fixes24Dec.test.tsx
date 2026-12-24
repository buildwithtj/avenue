/** @jest-environment jsdom */
// Faults found in the full test of 24 Dec 2026, each pinned once.
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import AvenuePortal from './AvenuePortal';
import BillingView from './BillingView';
import CheckInView from './CheckInView';
import MembershipView from './MembershipView';
import NoticesView from './NoticesView';
import { PrivateEventForm } from './PrivateEventForm';
import SupportView from './SupportView';
import { ReservationSummary } from './ReservationSummary';
import { formatWhen } from './ui';
import { eventNotes } from '../../../avenue/events';
import { profileModel } from '../../../avenue/profile';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); }); };
let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear(); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const draw = async (el: React.ReactElement): Promise<void> => { await act(async () => { root.render(el); }); await flush(); };
const btn = (label: RegExp): HTMLButtonElement => Array.from(host.querySelectorAll('button')).find(b => label.test((b.textContent || '').trim())) as HTMLButtonElement;
const click = async (el: Element): Promise<void> => { await act(async () => { (el as HTMLElement).click(); }); await flush(); };
const set = async (el: Element, v: string): Promise<void> => {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => { (Object.getOwnPropertyDescriptor(proto, 'value') as PropertyDescriptor).set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
};
const fail = async (): Promise<never> => { throw new Error('offline'); };
const facility = { facilityId: 'f', title: 'Flavors Culinary Hub | Hyattsville', timeZone: 'America/New_York' };

describe('Check-In answers belong to one person', () => {
  const hour: number = 3600000;
  const src = { listMyRequests: async () => [{ requestId: 'r1', space: 'Kitchen', startUtc: new Date(Date.now() + 600000).toISOString(), endUtc: new Date(Date.now() + 3 * hour).toISOString(), status: 'Approved' }], listChecklistQuestions: async () => [], listMyCheckIns: async () => [], submitCheckIn: async () => undefined,
    listMyTeam: async () => ['Rosa', 'Li Wei'].map((personName, i) => ({ id: i + 1, personName, role: 'Member', active: true })) } as never;
  const pick = async (name: string): Promise<void> => click(Array.from(host.querySelectorAll('[data-person-pick] label')).find(l => l.textContent === name)!.querySelector('input')!);
  const acknowledge = async (): Promise<void> => { for (let i = 0; i < 4; i++) { await click(btn(/^Acknowledge/)); } };
  const visible = (): HTMLElement => host.querySelector('section[aria-label="Check-In Questions"]') as HTMLElement;
  it('another employee starts with nothing answered; the Check-Out tab closes the panel', async () => {
    await draw(<CheckInView source={src} facility={facility} userName="Ana Cook" rosterOn />);
    await click(btn(/^Employee Check-In$/)); await pick('Rosa'); await click(btn(/^Start$/)); await acknowledge();
    await click(visible().querySelectorAll('[role="radio"]')[1]); expect(visible().querySelectorAll('[aria-checked="true"]')).toHaveLength(1);
    const back = async (): Promise<void> => click(Array.from(host.querySelectorAll('section:not([hidden] section) button')).filter(b => b.textContent === 'Back')[0]);
    for (let i = 0; i < 8 && !host.querySelector('[data-person-pick]'); i++) { await back(); }
    await pick('Li Wei'); await click(btn(/^Start$/)); await acknowledge();
    expect(visible().textContent).toContain('Li Wei'); expect(visible().querySelectorAll('[aria-checked="true"]')).toHaveLength(0);
    await click(btn(/^Check-Out$/)); expect(host.querySelector('section[aria-label="Check-In Questions"]')).toBeNull();
  });
});

describe('a failed read is never shown as an empty account', () => {
  const base = { getFacility: async () => facility, listMyRequests: async () => [], listPlans: async () => [], getMyMembership: async () => ({ status: 'Active' }), listMyInvoices: async () => [], listMySupportMessages: async () => [], listMyHostRequests: async () => [] };
  it('Membership and Billing say so, with Try Again', async () => {
    await draw(<MembershipView source={{ ...base, getMyMembership: fail } as never} userEmail="a@b.co" />); expect(host.textContent).toContain('We could not load your membership.'); expect(btn(/^Try Again$/)).toBeTruthy();
    await draw(<BillingView isDemo={false} source={{ ...base, getMyMembership: fail } as never} userEmail="a@b.co" timeZone="UTC" stripeBillingOn />); expect(host.textContent).toContain('We could not load your plan and hours.'); expect(host.textContent).not.toContain('Charges appear once');
  });
  it('Notices shows the error panel', async () => { await draw(<NoticesView source={{ listNotices: fail } as never} facility={facility} />); expect(host.textContent).toContain('We could not load notices.'); });
  it('the Reservation Summary shows no total when the hours are unknown', async () => {
    const no = (): void => undefined;
    await draw(<ReservationSummary kindTitle="Cook Station" resources={[]} dayText="d" timeText="t" hours={2} hoursUnknown onRetryHours={no} addOns={[]} addOnsOffered onEditReservation={no} onEditAddOns={no} onBack={no} onConfirm={no} sending={false} canConfirm />);
    expect(host.textContent).toContain('We could not check your membership hours.'); expect(host.querySelector('[data-testid="order-total"]')).toBeNull(); expect(host.textContent).not.toContain('$0.00Try');
  });
});

describe('someone who is not a member yet', () => {
  const src = { getFacility: async () => facility, listResources: async () => [], listDiningTables: async () => [], listNotices: async () => [], listMyRequests: async () => [], listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listCalendar: async () => [], getMyMembership: async () => undefined, listMyInvoices: async () => [], listPlans: async () => [], listMyHostRequests: async () => [] };
  const portal = (source: object): React.ReactElement => <AvenuePortal source={source as never} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />;
  it('has no dead buttons: only the join screen and the policies, and both open', async () => {
    await draw(portal(src)); expect(host.querySelector('h1')!.textContent).toBe('Become a Member');
    const foot = Array.from(host.querySelectorAll('footer button')).map(b => b.textContent); expect(foot).toContain('Policies and Help'); expect(foot).not.toContain('Billing'); expect(foot.join()).not.toContain('Message Flavors');
    await click(btn(/^Policies and Help$/)); const shown = Array.from(host.querySelectorAll('h1')).filter(h => !h.closest('[hidden]')); expect(shown).toHaveLength(1); expect(shown[0].textContent).not.toBe('Become a Member');
    expect(Array.from(host.querySelectorAll('button')).filter(b => /^Message /.test(b.textContent || ''))).toHaveLength(0);
  });
  it('a failed read of past requests never invites a former member to join', async () => { await draw(portal({ ...src, listMyRequests: fail })); expect(host.textContent).not.toContain('Become a Member'); });
});

it('a message that could not be sent keeps its text', async () => {
  const m = { id: 1, messageId: 'm1', threadId: 't', category: 'Billing', subject: 'Invoice question', body: 'Body' };
  await draw(<SupportView source={{ listMySupportMessages: async () => [m], submitSupportMessage: fail } as never} facilityId="f" timeZone="America/New_York" />);
  await click(btn(/Invoice question/)); const area = host.querySelector('textarea') as HTMLTextAreaElement; await set(area, 'Please look at this'); await click(host.querySelector('button[aria-label="Send"]')!);
  expect(host.querySelector('[role="alert"]')!.textContent).toContain('offline'); expect((host.querySelector('textarea') as HTMLTextAreaElement).value).toBe('Please look at this');
});
it('the hour the spring clock change skips is not offered twice', async () => {
  await draw(<PrivateEventForm source={{ listCalendar: async () => [], listMyRequests: async () => [] } as never} facilityId="f" timeZone="America/New_York" resources={[]} day="2027-03-14" />);
  const at = Array.from(host.querySelectorAll('select option')).map(o => (o.textContent || '').replace(/\s/g, ' ')); expect(at.filter(x => /^3:00 AM/.test(x))).toHaveLength(1); expect(at.filter(x => /^3:30 AM/.test(x))).toHaveLength(1);
});
it('a message to staff names the year', () => { expect(formatWhen('2027-12-31T15:00:00Z', '2027-12-31T17:00:00Z', 'America/New_York', true)).toMatch(/^Fri, Dec 31, 2027, /); });
it('Private Event says what is missing, and a time the day does not have is not kept', async () => {
  await draw(<PrivateEventForm source={{ listCalendar: async () => [], listMyRequests: async () => [] } as never} facilityId="f" timeZone="America/New_York" resources={[]} day="2027-03-15" />);
  await click(host.querySelector('input[type="radio"]') || btn(/Opulence/)); await click(btn(/^Confirm/)); expect(host.textContent).toContain('Choose a start time.');
  const start = Array.from(host.querySelectorAll('select')).filter(x => /Start Time/.test(x.parentElement!.textContent || ''))[0]; await set(start, '02:00'); expect(start.value).toBe('02:00');
  await click(Array.from(host.querySelectorAll('[aria-label="Event date"] button, [aria-label="Event date"] [role="option"]')).filter(b => /Mar(ch)? 14/.test(b.getAttribute('aria-label') || b.textContent || ''))[0]); expect(start.value).toBe(''); await set(start, '03:00'); expect(start.value).toBe('03:00');
});
it('the staff note of an event adds up', () => {
  const t = eventNotes({ pkg: 'Opulence', extraHours: 0, start: '1:00 PM EST', decor: '', picks: [{ id: 'a', quantity: 3 }, { id: 'b', quantity: 1 }], equipment: [], notes: '', accepted: 'x' }, [{ id: 'a', title: 'Chairs', group: 'Equipment', feeCents: 500, quantity: true }, { id: 'b', title: 'DJ', group: 'Services' }] as never);
  expect(t).toContain('Opulence $1,200.00 + Event Cleaning $250.00 + Paid Add-Ons $15.00 = $1,465.00, before quoted items.');
});
it('the account panel says a failed read, never "not set yet"', () => {
  const m = profileModel({ requests: [], documents: [], flags: [], timeZone: 'America/New_York', todayYmd: '2026-12-24', now: new Date(), on: () => true, balance: 0, failed: ['membership', 'documents'] });
  expect(JSON.stringify(m)).not.toContain('not set yet'); expect(m.attention).toEqual([]); expect(m.glance[0].value).toBe('Not available');
});
