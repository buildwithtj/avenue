/** @jest-environment jsdom */
import * as React from 'react';
import { RELEASE_MODULES } from '../../../avenue/release.generated';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import SupportView from './SupportView';
import EventsView from './EventsView';
import StorageView from './StorageView';
import TeamView from './TeamView';
import WellnessCheck from './WellnessCheck';
import ProfileDrawer from './ProfileDrawer';
import OnboardingInfo from './OnboardingInfo';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); }); };

let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const draw = async (el: React.ReactElement): Promise<void> => { await act(async () => { root.render(el); }); await flush(); };
const set = async (el: Element, v: string): Promise<void> => {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => { (Object.getOwnPropertyDescriptor(proto, 'value') as PropertyDescriptor).set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
};
const btn = (label: RegExp): HTMLButtonElement => Array.from(host.querySelectorAll('button')).find(b => label.test(b.textContent || '')) as HTMLButtonElement;
const click = async (el: Element): Promise<void> => { await act(async () => { (el as HTMLElement).click(); }); await flush(); };
const field = (label: RegExp): Element => Array.from(host.querySelectorAll('label')).find(l => label.test(l.textContent || ''))!.querySelector('input,select,textarea')!;
const msg = (id: number, thread: string, o: object = {}): object => ({ id, messageId: `m${id}`, threadId: thread, category: 'Billing', subject: 'Invoice question', body: `Body ${id}`, ...o });

describe('SupportView', () => {
  const sendBtn = (): HTMLButtonElement => host.querySelector('button[aria-label="Send"]') as HTMLButtonElement;
  const row = (re: RegExp): HTMLButtonElement => Array.from(host.querySelectorAll('button')).find(b => re.test(b.textContent || '')) as HTMLButtonElement;
  /** New message -> topic tile -> subject -> chat. */
  const startChat = async (topic: RegExp, subject: string): Promise<void> => {
    await click(btn(/New message/));
    await click(row(topic));
    await set(field(/Subject/), subject);
    await click(btn(/Start chat/));
  };
  it('shows the empty state and refuses an empty message without calling the source', async () => {
    const sent: unknown[][] = [];
    const src = { listMySupportMessages: async () => [], submitSupportMessage: async (...a: unknown[]) => { sent.push(a); } } as never;
    await draw(<SupportView source={src} facilityId="f" />);
    expect(host.textContent).toContain('No messages yet');
    await click(btn(/New message/));
    expect(host.textContent).toContain('What Is It About?');
    await click(row(/^Billing/));
    expect(btn(/Start chat/).disabled).toBe(true);
    await set(field(/Subject/), 'Invoice');
    await click(btn(/Start chat/));
    await click(sendBtn());
    expect(sent.length).toBe(0);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Your message needs 5 to 2000 characters.');
  });
  it('shows the error the source returns when sending fails', async () => {
    const src = { listMySupportMessages: async () => [], submitSupportMessage: async () => { throw new Error('Avenue: requests cannot be sent from this page.'); } } as never;
    await draw(<SupportView source={src} facilityId="f" />);
    await startChat(/^General/, 'Hello there');
    expect(host.textContent).not.toContain('coming soon');
    await set(field(/Message/), 'Some text here');
    await click(sendBtn());
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('requests cannot be sent');
  });
  it('sends category, subject and body; the thread id is left to the source', async () => {
    const sent: unknown[][] = [];
    const src = { listMySupportMessages: async () => [], submitSupportMessage: async (...a: unknown[]) => { sent.push(a); } } as never;
    await draw(<SupportView source={src} facilityId="fac1" />);
    await startChat(/^Billing/, 'Invoice');
    await set(field(/Message/), 'Please check it');
    await click(sendBtn());
    expect(sent[0][0]).toEqual({ facilityId: 'fac1', category: 'Billing', subject: 'Invoice', body: 'Please check it' });
    expect(String(sent[0][1])).toMatch(/^msg-/); expect(sent[0][2]).toBeUndefined();
  });
  it('lists threads newest first with their status, shows the reply, and replies in the same thread', async () => {
    const sent: unknown[][] = [];
    const rows = [msg(1, 'a', { subject: 'First', reply: 'We fixed it' }), msg(2, 'b', { subject: 'Second' })];
    const src = { listMySupportMessages: async () => rows, submitSupportMessage: async (...a: unknown[]) => { sent.push(a); } } as never;
    await draw(<SupportView source={src} facilityId="f" />);
    const cards = Array.from(host.querySelectorAll('ul li button')).filter(b => /First|Second/.test(b.textContent || '')).map(b => b.textContent || '');
    expect(cards[0]).toContain('Second'); expect(cards[1]).toContain('First'); expect(cards[1]).toContain('Answered'); expect(cards[0]).toContain('Open');
    await click(row(/First/));
    expect(host.textContent).toContain('Reply from Flavors'); expect(host.textContent).toContain('We fixed it');
    await set(field(/Reply/), 'Thank you'); await click(sendBtn());
    expect(sent[0][0]).toMatchObject({ category: 'Billing', subject: 'Re: First', body: 'Thank you' }); expect(sent[0][2]).toBe('a');
  });
  it('shows a load error', async () => {
    await draw(<SupportView source={{ listMySupportMessages: async () => { throw new Error('boom'); } } as never} facilityId="f" />);
    expect(host.textContent).toContain('We could not load your conversations.');
    expect(host.textContent).not.toContain('boom');
    expect(host.querySelector('[role="alert"] button')?.textContent).toBe('Try Again');
  });
});

describe('EventsView', () => {
  const src = (sent: unknown[][], mine: object[] = []): never => ({ listMyEventRequests: async () => mine, submitEventRequest: async (...a: unknown[]) => { sent.push(a); } }) as never;
  it('shows the member prices and the deposit and balance rule once a package and date are chosen', async () => {
    await draw(<EventsView source={src([])} facilityId="f" timeZone="America/New_York" />);
    expect(host.textContent).toContain('$950'); expect(host.textContent).toContain('$1,850');
    await click(host.querySelector('input[value="Opulence"]')!);
    await set(field(/Event date/), '2099-06-15'); await set(field(/Guests/), '60');
    const t = host.querySelector('[aria-live="polite"]')!.textContent || '';
    expect(t).toContain('$1,200.00'); expect(t).toContain('$500.00'); expect(t).toContain('30 days before the event'); expect(t).toContain('More than 50 guests');
  });
  it('sends the request with the chosen values', async () => {
    const sent: unknown[][] = [];
    await draw(<EventsView source={src(sent)} facilityId="fac1" timeZone="America/New_York" />);
    await click(host.querySelector('input[value="Simplicity"]')!);
    await set(field(/Event date/), '2099-06-15'); await set(field(/Guests/), '30'); await set(field(/Notes/), 'Birthday');
    await click(btn(/Send Request/));
    expect(sent[0][0]).toEqual({ facilityId: 'fac1', pkg: 'Simplicity', eventDate: '2099-06-15', guests: 30, notes: 'Birthday' });
  });
  it('refuses without a package, and lists earlier requests with their status and reply', async () => {
    const sent: unknown[][] = [];
    await draw(<EventsView source={src(sent, [{ id: 1, requestId: 'e1', pkg: 'Platinum', eventDate: '2099-01-02', guests: 20, outcome: 'Received.', reply: 'Approved for that date' }])} facilityId="f" timeZone="America/New_York" />);
    await click(btn(/Send Request/));
    expect(sent.length).toBe(0); expect(host.querySelector('[role="alert"]')?.textContent).toContain('Choose a package');
    expect(host.textContent).toContain('Platinum'); expect(host.textContent).toContain('Approved for that date');
  });
});

describe('StorageView', () => {
  const src = (sent: unknown[][], mine: object[] = []): never => ({ listMyStorageRequests: async () => mine, submitStorageRequest: async (...a: unknown[]) => { sent.push(a); } }) as never;
  const quote = (): string => host.querySelector('[aria-live="polite"]')!.textContent || '';
  it('prices every unit from the 5 Dec rates: Unit, Portion and Rental Period choose the estimate; the rates table is shown', async () => {
    await draw(<StorageView source={src([])} facilityId="f" />);
    const units = Array.from(field(/^Unit/).querySelectorAll('option')).map(o => o.textContent);
    expect(units).toEqual(['Choose…', 'Full Refrigerator', 'Full Freezer', 'Half Door Refrigerator', 'Half Door Freezer', 'Single Dry Storage Cage', 'Double Dry Storage Cage']);
    expect(host.textContent).toContain('bundled rate');
    expect(host.querySelector('table[aria-label="Storage rates"]')!.textContent).toContain('$385.00');
    expect(quote()).toContain('Choose a unit, portion and rental period');
    await set(field(/^Unit/), 'Full Refrigerator');
    expect(Array.from(field(/^Portion/).querySelectorAll('option')).map(o => o.textContent)).toEqual(['Choose…', 'Full Unit', '1 Door', '1 Shelf']);
    await set(field(/^Portion/), '1 Door'); await set(field(/Rental Period/), 'Monthly');
    expect(quote()).toContain('$385.00');
    await set(field(/Quantity/), '2');
    expect(quote()).toContain('$770.00');
    await set(field(/^Unit/), 'Half Door Freezer');                       // one portion only: chosen for the member
    expect((field(/^Portion/) as HTMLSelectElement).value).toBe('1 Door');
    await set(field(/Rental Period/), 'Weekly');
    expect(quote()).toContain('$200.00');
    await set(field(/^Unit/), 'Double Dry Storage Cage'); await set(field(/^Portion/), 'Full Unit'); await set(field(/Rental Period/), 'Daily'); await set(field(/Quantity/), '1');
    expect(quote()).toContain('$100.00');
  });
  it('sends the request with portion and rental period, and shows earlier ones', async () => {
    const sent: unknown[][] = [];
    await draw(<StorageView source={src(sent, [{ id: 1, requestId: 's1', item: 'Full Refrigerator', quantity: 3, outcome: 'Received.', reply: 'Shelf A' }])} facilityId="f" />);
    expect(host.querySelector('[aria-label="Your Requests"], section')!.textContent).toContain('Full Refrigerator × 3'); expect(host.textContent).toContain('Shelf A');
    await set(field(/^Unit/), 'Half Door Freezer'); await set(field(/Rental Period/), 'Daily'); await set(field(/Notes/), 'Near the door'); await click(btn(/Send Request/));
    expect(sent[0][0]).toEqual({ facilityId: 'f', item: 'Half Door Freezer', portion: '1 Door', rentalPeriod: 'Daily', quantity: 1, notes: 'Near the door' });
    expect(String(sent[0][1])).toMatch(/^sto/);
  });
  it('refuses an incomplete choice: no unit and no rental period', async () => {
    const sent: unknown[][] = [];
    await draw(<StorageView source={src(sent)} facilityId="f" />);
    await click(btn(/Send Request/));
    const alert = host.querySelector('[role="alert"]')?.textContent || '';
    expect(sent.length).toBe(0); expect(alert).toContain('Choose a unit.'); expect(alert).toContain('Choose a rental period.');
    await set(field(/^Unit/), 'Full Freezer'); await set(field(/Rental Period/), 'Weekly'); await click(btn(/Send Request/));
    expect(sent.length).toBe(0); expect(host.querySelector('[role="alert"]')?.textContent).toContain('Choose a portion for this unit.');   // Full Freezer has three portions
  });
});

describe('TeamView', () => {
  it('adds, removes and brings back people', async () => {
    const team = [{ id: 1, teamMemberId: 't1', personName: 'Ana', role: 'Lead', active: true }, { id: 2, teamMemberId: 't2', personName: 'Bo', role: 'Member', active: false }];
    const calls: unknown[][] = [];
    const src = { listMyTeam: async () => team, addTeamMember: async (...a: unknown[]) => { calls.push(['add', ...a]); }, setTeamMemberActive: async (...a: unknown[]) => { calls.push(['set', ...a]); } } as never;
    await draw(<TeamView source={src} />);
    expect(host.textContent).toContain('Ana'); expect(host.textContent).toContain('Removed (1)');
    await set(host.querySelector('#team-name')!, 'Cy'); await set(host.querySelector('#team-role')!, 'Lead'); await click(btn(/^Add$/));
    expect(calls[0].slice(0, 3)).toEqual(['add', 'Cy', 'Lead']);
    await click(host.querySelector('[aria-label="Remove Ana"]')!); expect(calls[1]).toEqual(['set', 1, false]);
    await click(host.querySelector('[aria-label="Bring back Bo"]')!); expect(calls[2]).toEqual(['set', 2, true]);
  });
  it('refuses a duplicate name without calling the source', async () => {
    const calls: unknown[] = [];
    const src = { listMyTeam: async () => [{ id: 1, teamMemberId: 't1', personName: 'Ana', role: 'Lead', active: true }], addTeamMember: async () => { calls.push(1); }, setTeamMemberActive: async () => undefined } as never;
    await draw(<TeamView source={src} />);
    await set(host.querySelector('#team-name')!, 'ana'); await click(btn(/^Add$/));
    expect(calls.length).toBe(0); expect(host.querySelector('[role="alert"]')?.textContent).toContain('already on your team');
  });
});

describe('WellnessCheck roster', () => {
  it('prefills the names from the roster and still lets the lead remove one for today', async () => {
    const src = { submitCheckIn: async () => undefined } as never;
    await draw(<WellnessCheck source={src} facilityId="f" timeZone="America/New_York" bookingId="b1" roster={['Ana', 'Bo']} leadName="Lead" questions={[{ id: 1, kind: 'Wellness', text: 'Well?', order: 1 }]} onDone={() => undefined} />);
    await click(btn(/^Check-In$/));
    expect(Array.from(host.querySelectorAll('li span')).map(x => x.textContent)).toEqual(['Ana', 'Bo']);
    await click(host.querySelector('[aria-label="Remove Bo"]')!);
    expect(Array.from(host.querySelectorAll('li span')).map(x => x.textContent)).toEqual(['Ana']);
    expect((btn(/Start Check-In Process/)).disabled).toBe(false);
  });
  it('without a roster the member is the first person', async () => {
    await draw(<WellnessCheck source={{} as never} facilityId="f" timeZone="UTC" bookingId="b1" leadName="Lead Cook" questions={[]} onDone={() => undefined} />);
    await click(btn(/^Check-In$/));
    expect(Array.from(host.querySelectorAll('li span')).map(x => x.textContent)).toEqual(['Lead Cook']);
  });
});

describe('profile drawer: new entries', () => {
  const base = { getMyMembership: async () => ({ status: 'Active', planName: 'Emerging-10', monthlyHours: 10, collectionDay: 5, businessName: 'Maple' }), listMyRequests: async () => [], listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listMyInvoices: async () => [] };
  const open = async (src: object, isDemo = true): Promise<void> => draw(<ProfileDrawer open={true} onClose={() => undefined} source={src as never} isDemo={isDemo} userName="Ana Cook" userEmail="a@b.co" timeZone="America/New_York" prefs={{ sound: true, haptics: true, alerts: false }} setPref={() => undefined} full={false} setFull={() => undefined} onNavigate={() => undefined} />);
  const dlg = (): string => (document.querySelector('[role="dialog"]') as HTMLElement).textContent || '';
  it('shows Event request, Storage, My team and Messages with Flavors in demo, with a reply dot only when a reply waits', async () => {
    await open({ ...base, listMySupportMessages: async () => [{ id: 1, threadId: 'a', messageId: 'm1', category: 'Billing', subject: 's', body: 'b', reply: 'Hi' }] });
    const t = dlg();
    expect(t).toContain('Events'); expect(t).toContain('Storage'); expect(t).toContain('My Team'); expect(t).toContain('Messages'); expect(t).toContain('Reply received');
    expect(t.indexOf('Your Account')).toBeLessThan(t.indexOf('Reserve the dining room'));
    expect(t.indexOf('Help')).toBeLessThan(t.lastIndexOf('Messages'));
  });
  it('has no dot when no reply waits, and survives a source without the new methods', async () => {
    await open({ ...base, listMySupportMessages: async () => [{ id: 1, threadId: 'a', messageId: 'm1', category: 'Billing', subject: 's', body: 'b' }] });
    expect(dlg()).not.toContain('Reply received');
    act(() => root.unmount()); root = createRoot(host);
    await open(base);
    expect(dlg()).toContain('Messages');
  });
  it('hides an entry in a real release that does not list its module', async () => {
    await open(base, false);
    const t = dlg();
    // Follows the real release list: an entry is shown only when its module is listed in release/release.json.
    expect(t.includes('My Team')).toBe((RELEASE_MODULES || []).indexOf('team') >= 0);
    expect(t.includes('Reserve the dining room')).toBe((RELEASE_MODULES || []).indexOf('events') >= 0);
  });
});

describe('OnboardingInfo (New Member Onboarding, 3 Dec 2026)', () => {
  it('shows fees with who is paid, the permit fee for the plan kind, and storage rates when asked', async () => {
    await draw(<OnboardingInfo group="Mobile Kitchen" steps storage />);
    const text = host.textContent || '';
    ['Step 1: Membership and fees', 'Annual Membership Admin & Technology Fee', '$500', '$508.20', 'Prince George\'s County', 'WSSC', 'Membership rates will be increasing on 1/1/2027.', 'Half Door Refrigerator', 'Full Refrigerator', '$385.00', '$265.00', 'bundled rate'].forEach(t => expect(text).toContain(t));
    expect(text).not.toContain('$1,003');
    expect(Array.from(host.querySelectorAll('td[data-h]')).length).toBeGreaterThanOrEqual(20);   // fee table: 5 fees x 4 labelled cells for the stacked phone layout (the rates table scrolls sideways instead)
    await draw(<OnboardingInfo group="Emerging" />);
    expect(host.textContent).toContain('$1,003');
    expect(host.textContent).toContain('High-Priority Food Service Facility: typically a healthcare facility');
    expect(host.textContent).not.toContain('Half Door Refrigerator');
  });
});
