// Every page of the staff portal, on a phone and on a desktop, over made-up data: it renders, says what failed, and saves what it should.
import * as React from 'react';
import { act } from 'react-dom/test-utils';
import { createRoot, type Root } from 'react-dom/client';
import StaffApp from './StaffApp';
import { StaffStore } from '../../staff/store';
import { type ISample, SAMPLE_FACILITY, sampleData, sampleSite } from '../../staff/sample';
import { EDITABLE } from '../../staff/records';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const OWNER: { name: string; email: string } = { name: 'Owner', email: 'hyattsville@flavorsculinaryhub.com' };
let box: HTMLDivElement; let root: Root; let site: ISample;
const wait = (): Promise<void> => act(async () => { for (let i: number = 0; i < 12; i++) { await Promise.resolve(); } });
async function open(path: string, phone: boolean = false, me: { name: string; email: string } = OWNER, change?: (s: ISample) => void): Promise<void> {
  window.matchMedia = ((q: string) => ({ matches: phone && /max-width/.test(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined })) as never;
  Object.defineProperty(window, 'innerWidth', { value: phone ? 390 : 1440, configurable: true });
  window.location.hash = `#/${path}`; site = sampleSite(sampleData()); if (change) { change(site); }
  box = document.createElement('div'); document.body.appendChild(box); root = createRoot(box);
  await act(async () => { root.render(<StaffApp store={new StaffStore(site, SAMPLE_FACILITY)} me={me} />); }); await wait(); await wait();
}
const text = (): string => box.textContent || '';
const button = (name: string, last?: boolean): HTMLButtonElement => { const all = Array.prototype.slice.call(document.querySelectorAll('button')).filter((b: HTMLButtonElement) => b.textContent === name || b.getAttribute('aria-label') === name) as HTMLButtonElement[]; if (!all.length) { throw new Error(`No button "${name}" in: ${Array.prototype.slice.call(document.querySelectorAll('button')).map((b: HTMLElement) => b.textContent).join(' | ')}`); } return all[last ? all.length - 1 : 0]; };
const press = async (name: string, last?: boolean): Promise<void> => { await act(async () => { button(name, last).click(); }); await wait(); };
const type = async (el: Element | null, v: string): Promise<void> => { const e = el as HTMLInputElement; const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value')!.set!; await act(async () => { set.call(e, v); e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }); };
const field = (label: string): Element => { const l = Array.prototype.slice.call(document.querySelectorAll('label')).filter((x: HTMLLabelElement) => (x.textContent || '').indexOf(label) === 0)[0] as HTMLLabelElement; if (!l) { throw new Error(`No field ${label}`); } return document.getElementById(l.htmlFor) || l.querySelector('input')!; };
afterEach(async () => { await act(async () => { root.unmount(); }); box.remove(); });

const PAGES: string[] = ['', 'reservations', 'reservations/pending/1', 'reservations/approved/3', 'reservations/extensions', 'reservations/reserve', 'calendar', 'checkins/followup', 'checkins/sessions', 'checkins/events', 'checkins/food', 'checkins/kos',
  'members', 'members/1', 'members/1/reservations', 'members/1/hours', 'members/1/documents', 'members/1/team', 'members/1/test', 'members/new', 'onboarding/applications', 'onboarding/applications/1', 'onboarding/applications/new', 'onboarding/documents/1',
  'compliance/documents', 'compliance/documents/1', 'compliance/cases/1', 'compliance/cases/new', 'compliance/overrides/1', 'compliance/overrides/new', 'compliance/haccp/1', 'payments/invoices/1', 'payments/invoices/new', 'payments/expected/2', 'messages/1', 'messages/2',
  'notices/published/1', 'notices/published/new', 'notices/drafts/1', 'notices/drafts/2', 'notices/emails/1', 'notices/emails/new', 'events/1', 'events/2', 'storage/1', 'sensors/units/1', 'sensors/excursions/1', 'sensors/log', 'sensors/settings/1',
  'setup', 'setup/switches', 'setup/emails', 'setup/stripe', 'setup/rules', 'setup/equipment', 'setup/equipment/1', 'setup/tables/1', 'setup/tables/new', 'setup/eventitems', 'setup/eventitems/1', 'setup/eventitems/new', 'setup/trash', 'setup/plans/1', 'setup/plans/new', 'setup/documents', 'setup/topics/1', 'setup/topics/new', 'setup/staff/1', 'setup/staff/new', 'setup/questions/Entry/1', 'setup/questions/KOS', 'setup/questions/FoodCompliance/4', 'setup/records', 'more', 'nowhere'];
describe('every page', () => {
  [false, true].forEach(phone => PAGES.forEach(p => it(`${phone ? 'phone' : 'desktop'}: ${p || 'home'}`, async () => {
    await open(p, phone); const t: string = text();
    expect(t).not.toMatch(/could not open|undefined|NaN|\[object|Invalid Date|·/); expect(t.length).toBeGreaterThan(60);
    const names = Array.prototype.slice.call(box.querySelectorAll('button, a, input, select, textarea')).filter((e: HTMLElement) => !(e.textContent || '').trim() && !e.getAttribute('aria-label') && !(e.id && box.querySelector(`label[for="${e.id}"]`)) && !e.closest('label'));
    expect(names.map((e: HTMLElement) => e.outerHTML)).toEqual([]);
    const ids: string[] = Array.prototype.slice.call(box.querySelectorAll('[id]')).map((e: Element) => e.id); expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual([]);
  })));
  it('the record editor opens every list, with a row and without', async () => {
    for (const l of EDITABLE) { await open(`setup/records/${l}`); expect(text()).not.toMatch(/could not open|undefined|NaN|\[object|Invalid Date/); await act(async () => { root.unmount(); }); box.remove(); }
    await open('setup');
  }, 60000);
  it('says so when a list cannot be read, and offers another try', async () => { await open('members', false, OWNER, s => { s.fail = 'AvenueMembers'; }); expect(text()).toContain('SharePoint returned 500.'); site.fail = undefined; await press('Try Again'); expect(text()).toContain('Bright Bowl Kitchen'); });
  it('has no reports, insights or charts', async () => { await open(''); expect(text()).not.toMatch(/report|insight|chart|analytics/i); });
});

describe('what a person may do', () => {
  const HELPER = { name: 'Helper', email: 'helper@example.com' };
  it('hides the buttons that are switched off', async () => { await open('members/1', false, HELPER); expect(() => button('Save')).toThrow(); expect(() => button('Deactivate')).toThrow(); });
  it('hides payments', async () => { await open('payments', false, HELPER); expect(text()).not.toContain('F-000'); });
  it('keeps staff access for the owner', async () => { await open('setup/staff', false, HELPER); expect(text()).toContain('Only the owner'); });
});

describe('decisions', () => {
  it('approves a request after asking', async () => { await open('reservations/pending/1'); await press('Approve'); expect(site.log).toHaveLength(0); await press('Approve', true); await wait(); expect(site.data.AvenueBookings.filter(b => b.Id === 1)[0].Status).toBe('Approved'); });
  it('declines, with a note for the member', async () => { await open('reservations/pending/1'); await press('Decline'); await type(document.querySelector('[role=dialog] textarea, [role=dialog] input'), 'Hood is off'); await press('Decline', true); await wait(); const b = site.data.AvenueBookings.filter(x => x.Id === 1)[0]; expect(b).toMatchObject({ Status: 'Declined', OverlapNote: 'Hood is off' }); });
  it('asks before a switch that charges or e-mails', async () => { await open('setup/switches'); await act(async () => { (field('100% discount coupon') as HTMLInputElement).click(); }); expect(site.log).toHaveLength(0); expect(document.querySelector('[role=dialog]')!.textContent).toContain('members pay $0'); await press('Turn On'); expect(site.data.AvenueFacilities[0].DiscountCouponOn).toBe(true); });
  it('adds equipment from one line, with an ID of its own', async () => { await open('setup/equipment'); await type(field('Name'), 'Deck Oven #1'); const c = field('Category') as HTMLSelectElement; await act(async () => { c.value = 'Oven'; c.dispatchEvent(new Event('change', { bubbles: true })); }); await press('Add'); expect(site.log[0].body).toMatchObject({ Title: 'Deck Oven #1', EquipmentId: 'deck-oven-1', Kind: 'Equipment', Category: 'Oven', Active: true, BookableByMembers: true }); expect((field('Name') as HTMLInputElement).value).toBe(''); });
  it('deletes equipment no reservation uses, after asking once', async () => { await open('setup/equipment', false, OWNER, s => { s.data.AvenueEquipment[0].EquipmentId = 'never-used'; }); const u = site.data.AvenueEquipment[0]; await press(`Delete ${u.Title}`); expect(site.log).toHaveLength(0); await press('Delete', true); expect(site.data.AvenueEquipment.some(x => x.Id === u.Id)).toBe(false); });
  it('turns off, never deletes, equipment that is in a reservation', async () => { await open('setup/equipment', false, OWNER, s => { s.data.AvenueBookings[0].EquipmentIds = String(s.data.AvenueEquipment[0].EquipmentId); s.data.AvenueEquipment[0].Active = true; }); const u = site.data.AvenueEquipment[0]; await press(`Delete ${u.Title}`); await press('Turn Off', true); expect(site.log).toEqual([expect.objectContaining({ body: { Active: false }, method: 'update' })]); });
  it('adds a checklist question at the end of its section, where Check-In asks it', async () => {
    await open('setup/questions/Entry'); expect(text()).toContain('Are you wearing clean clothes?'); await type(field('Question'), 'Lights are on'); await type(field('Section'), 'Hygiene'); await press('Add');
    expect(site.log[0].body).toMatchObject({ Kind: 'Entry', Question: 'Part 1|Hygiene|yn|-|Lights are on', SortOrder: 31, Active: true });
  });
  it('moves, turns off and deletes a checklist question from its row', async () => {
    await open('setup/questions/Entry'); await press('Move up: Surfaces are clean'); expect(site.log[site.log.length - 1].body).toEqual({ SortOrder: 1 });
    await act(async () => { (document.querySelector('[aria-label="Fridge temperature on or off"]') as HTMLInputElement).click(); }); await wait(); expect(site.log[site.log.length - 1].body).toEqual({ Active: false });
    const n: number = site.data.AvenueChecklistQuestions.length; await press('Delete Hands are washed'); expect(site.data.AvenueChecklistQuestions).toHaveLength(n); await press('Delete', true); expect(site.data.AvenueChecklistQuestions).toHaveLength(n - 1);
  });
  it('edits a staff checklist item in place', async () => { await open('setup/questions/KOS/2'); const box2 = document.querySelector('[aria-label=Details] textarea'); await type(box2, 'Walk-in cooler temperature'); await press('Save'); expect(site.log[0]).toMatchObject({ path: 'AvenueStaffChecklistItems', body: { Prompt: 'Walk-in cooler temperature', Response: 'Temp', SortOrder: 1 } }); });
  it('counts blank member e-mails as on', async () => { await open('setup/switches'); expect((field('Member e-mails') as HTMLInputElement).checked).toBe(true); });
  it('does not save rules that contradict each other', async () => { await open('setup/rules'); await type(field('Shortest reservation'), '900'); expect(text()).toContain('The shortest cannot be above the longest'); expect(button('Save Rules').disabled).toBe(true); });
  it('changes only the edited column of a record', async () => { await open('setup/records/AvenueMembers/1'); await type(field('Business Name'), 'Bright Bowl'); await press('Save Changes'); expect(site.log).toEqual([{ path: 'AvenueMembers', body: { BusinessName: 'Bright Bowl' }, method: 'update' }]); });
  it('never offers to delete a real member', async () => { await open('setup/records/AvenueMembers/1'); expect(() => button('Delete')).toThrow(); expect(() => button('Delete Test Record')).toThrow(); });
  it('asks twice before deleting a test row, the second time by typing its key', async () => {
    await open('setup/records/AvenueMembers/1', false, OWNER, s => { s.data.AvenueMembers[0].MemberId = 'gaptest-one@example.com'; }); await press('Delete Test Record'); await press('Continue'); expect(button('Delete', true).disabled).toBe(true); expect(site.log).toHaveLength(0);
    await type(document.querySelector('[role=dialog] input'), 'gaptest-one@example.com'); await press('Delete', true); expect(site.log[0].method).toBe('recycle');
  });
  it('adds a notice that hides after its hours', async () => { await open('notices/published/new'); await type(field('Heading'), 'Closed'); await type(field('Text'), 'We are closed.'); await press('Publish'); await press('Publish', true); const n = site.data.AvenueNotices[1]; expect(n).toMatchObject({ Title: 'Closed', Active: true }); expect(Math.round((Date.parse(n.ExpiresAt as string) - Date.now()) / 3600000)).toBe(24); });
  it('asks before an e-mail goes out', async () => { await open('notices/emails/new'); await type(field('Heading'), 'Hi'); await type(field('Message'), 'Text'); await press('Send'); expect(site.log).toHaveLength(0); expect(document.querySelector('[role=dialog]')!.textContent).toContain('Send to 5 members?'); });
});

describe('what people see while they work', () => {
  const H: number = 3600000;
  it('a failed background read keeps the page and says it may be old', async () => {
    jest.useFakeTimers(); try {
      await open('members/1'); await type(field('Business name'), 'Half typed'); site.fail = 'AvenueMembers';
      await act(async () => { jest.advanceTimersByTime(61000); }); await wait(); await act(async () => { jest.advanceTimersByTime(61000); }); await wait();
      expect((field('Business name') as HTMLInputElement).value).toBe('Half typed'); expect(text()).toContain('It may be out of date.'); site.fail = undefined; await press('Try Again'); await act(async () => { jest.advanceTimersByTime(16000); }); expect(text()).not.toContain('It may be out of date.');
    } finally { jest.useRealTimers(); }
  });
  it('never shows a failed list as zero on the Dashboard', async () => { await open('', false, OWNER, s => { s.fail = 'AvenueInvoices'; }); expect(box.querySelector('[role=tab] [aria-label="Not available"]')).toBeTruthy(); });
  it('the open record stays when a new request arrives above it', async () => {
    await open('checkins/sessions/1'); const was: string = box.querySelector('[aria-label=Details] h2')!.textContent!; site.data.AvenueCheckIns.push({ Id: 77, FacilityId: SAMPLE_FACILITY, BookingId: 'b7', MemberId: 'tierra@example.com', Kind: 'Entry', Answers: '[]', AllPassed: true, SubmittedAt: new Date().toISOString() });
    await press('Refresh'); expect(box.querySelectorAll('[aria-label=List] li')).toHaveLength(3); expect(box.querySelector('[aria-label=Details] h2')!.textContent).toBe(was);
  });
  it('reserves for a member: clears the form, waits for the answer, shows it', async () => {
    const d: string = new Date(Date.now() + 72 * H).toISOString().slice(0, 10); await open(`reservations/reserve/${d}`); await type(field('Member'), 'tierra@example.com'); await type(field('Start'), '03:00'); await type(field('End'), '05:15'); await act(async () => { (field('Gas Stove #1') as HTMLInputElement).click(); });
    await press('Reserve'); expect(site.data.AvenueBookingRequests).toHaveLength(1); expect((field('Member') as HTMLSelectElement).value).toBe(''); expect(text()).toContain('Checking. This takes up to a minute.'); expect(button('Reserve').title).toContain('Wait for the last request');
    site.data.AvenueBookingRequests[0].Outcome = 'Approved'; await act(async () => { await new Promise(resolve => setTimeout(resolve, 5100)); }); await wait(); expect(text()).toContain('Approved'); expect(button('Reserve').title).toBe('Choose a member.');
  }, 15000);
  it('offers only active members a reservation', async () => { await open('reservations/reserve'); const o = Array.prototype.slice.call((field('Member') as HTMLSelectElement).options).map((x: HTMLOptionElement) => x.value); expect(o).toContain('bright@example.com'); expect(o).not.toContain('sunday@example.com'); });
  it('keeps the calendar header on a phone after a day is tapped', async () => { await open('calendar/month/2026-12-24', true); expect(box.querySelector('h1')!.textContent).toBe('Calendar'); expect(button('Month')).toBeTruthy(); });
  it('the entire facility fills every equipment lane', async () => { await open(''); const b = site.data.AvenueBookings.filter(x => x.BookingId === 'b5')[0]; await act(async () => { root.unmount(); }); box.remove(); await open(`calendar/equipment/${new Date(Date.parse(String(b.StartUtc)) - 5 * H).toISOString().slice(0, 10)}`, false, OWNER, s => { s.data.AvenueBookings = s.data.AvenueBookings.filter(x => x.BookingId === 'b5'); }); expect(box.querySelectorAll('[aria-label^="Noor Foods"]')).toHaveLength(7); });
  it('a deactivated member shows what the server answers about the subscription', async () => {
    await open('members/1', false, OWNER, s => { s.data.AvenueMembers[0].SubscriptionId = 'sub_9'; }); await press('Deactivate'); await type(document.querySelector('[role=dialog] textarea'), 'Moved away'); await press('Deactivate', true); await wait(); expect(site.data.AvenueMembers[0].Status).toBe('Inactive'); expect(text()).toContain('Subscription: Waiting for Stripe.');
  });
  it('a storage case the flow left without its size and period takes them from the member\'s request', async () => {
    await open('storage/1', false, OWNER, s => {
      Object.assign(s.data.AvenueStorageCases[0], { Item: 'Single Dry Storage Cage', RentalPeriod: null, Portion: null });
      s.data.AvenueStorageRequests = [{ Id: 1, RequestId: 'r3', RentalPeriod: 'Weekly', Portion: '1 Shelf' }] as typeof s.data.AvenueStorageRequests;
    });
    expect(text()).toContain('Weekly'); expect(text()).toContain('Amount each week ($)'); expect((field('Amount each week') as HTMLInputElement).value).toBe('100.00');
  });
  it('payments show the totals of the month', async () => { await open('payments/invoices'); ['Paid This Month', 'Open This Month', 'Overdue Invoices'].forEach(t => expect(text()).toContain(t)); await act(async () => { window.location.hash = '#/payments/expected'; window.dispatchEvent(new HashChangeEvent('hashchange')); }); await wait(); ['Expected Monthly', 'Additional Hours So Far', 'Plans Without a Price', 'Active Members'].forEach(t => expect(text()).toContain(t)); });
  it('a withdrawn notice can be published again but not deleted', async () => { await open('notices/drafts/2'); expect(button('Publish Again')).toBeTruthy(); expect(() => button('Delete')).toThrow(); });
  it('a draft is read-only without the right to post', async () => { await open('notices/drafts/1', false, { name: 'Helper', email: 'helper@example.com' }, s => { s.data.AvenueStaffCapabilities[0].PostNotices = false; }); expect(text()).toContain('We close at noon.'); expect(() => button('Publish')).toThrow(); });
  it('a new plan is open to new members unless switched off', async () => { await open('setup/plans/new'); expect((field('Open to new members') as HTMLInputElement).checked).toBe(true); expect((field('Group') as HTMLSelectElement).value).toBe('Emerging'); });
  it('only the owner can choose the payment override in the records', async () => { await open('setup/records/AvenueMembers/1'); expect(Array.prototype.slice.call((field('Payment Status') as HTMLSelectElement).options).map((o: HTMLOptionElement) => o.value)).toContain('OwnerOverride'); await act(async () => { root.unmount(); }); box.remove(); await open('setup/records/AvenueMembers/1', false, { name: 'Helper', email: 'helper@example.com' }, s => { s.data.AvenueStaffCapabilities[0].ManageMembers = true; }); expect(Array.prototype.slice.call((field('Payment Status') as HTMLSelectElement).options).map((o: HTMLOptionElement) => o.value)).not.toContain('OwnerOverride'); });
  it('hides every button until the switches are read, and when they cannot be read', async () => { await open('members/1', false, { name: 'Helper', email: 'helper@example.com' }, s => { s.fail = 'AvenueStaffCapabilities'; }); expect(() => button('Deactivate')).toThrow(); expect(() => button('Save')).toThrow(); });
});

it('the Dashboard shows one list at a time beside the work, on both sizes', async () => {
  for (const phone of [false, true]) {
    await open('', phone); expect(text()).toContain('Reservations for the Day'); expect(text()).not.toContain('Recent Requests');
    await press('Recent'); expect(text()).toContain('Recent Requests'); expect(text()).not.toContain('Reservations for the Day'); await press('Hours'); expect(text()).toMatch(/Hours in [A-Z]/);
    if (phone) { await press('To Do'); expect(text()).toContain('Also Needs Attention'); await act(async () => { root.unmount(); }); box.remove(); }
    else { expect(text()).toContain('Also Needs Attention'); await act(async () => { root.unmount(); }); box.remove(); }
  }
  await open('');
});

describe('gaps closed on 24 Dec 2026', () => {
  it('adds a private event item with its fee, and refuses a second one with the same name', async () => {
    await open('setup/eventitems/new'); await type(field('Name'), 'Chairs'); await type(field('Shown under'), 'Services'); expect(text()).toContain('This item already exists.');
    await type(field('Name'), 'Photo Booth'); await type(field('Fee ($)'), '125.50'); await press('Add Item'); await wait();
    expect(site.data.AvenueEventItems.filter(x => x.ItemId === 'photo-booth')[0]).toMatchObject({ Title: 'Photo Booth', ItemGroup: 'Services', FeeCents: 12550, AllowQuantity: false, Active: true, FacilityId: SAMPLE_FACILITY });
  });
  it('keeps the item id on a rename, and an empty fee is a quote', async () => { await open('setup/eventitems/2'); await type(field('Name'), 'Place Settings'); await type(field('Fee ($)'), ''); await press('Save Item'); await wait(); expect(site.data.AvenueEventItems.filter(x => x.Id === 2)[0]).toMatchObject({ Title: 'Place Settings', ItemId: 'table-settings', FeeCents: null }); });
  it('saves the trash room code in the private list: a new row first, then the same row', async () => {
    await open('setup/trash'); await type(field('Code'), 'sample'); await press('Save'); await wait(); await type(field('Code'), ''); await press('Save'); await wait();
    expect(site.data.AvenueFacilityPrivate).toHaveLength(1); expect(site.data.AvenueFacilityPrivate[0]).toMatchObject({ TrashRoomCode: null, FacilityId: SAMPLE_FACILITY });
  });
  it('hides the trash room code from an account that cannot manage members', async () => { await open('setup/trash', false, { name: 'Helper', email: 'helper@example.com' }); expect(text()).toContain('Your account cannot see this.'); });
});
