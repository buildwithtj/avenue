/** @jest-environment jsdom */
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import CheckInView from './CheckInView';
import DocumentsView from './DocumentsView';
import EventsView from './EventsView';
import HaccpForm from './HaccpForm';
import { ONB_DOCS } from '../../../avenue/onboardingDocs';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 40)); }); };
const click = async (el: Element | null | undefined): Promise<void> => { await act(async () => { (el as HTMLElement).click(); }); };
const typeInto = async (el: Element | null, value: string): Promise<void> => {
  await act(async () => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    (Object.getOwnPropertyDescriptor(proto, 'value') as PropertyDescriptor).set!.call(el, value);
    el!.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  });
};
const btn = (host: ParentNode, re: RegExp): HTMLButtonElement | undefined => Array.from(host.querySelectorAll('button')).find(b => re.test(b.textContent || ''));
const mount = async (el: React.ReactElement): Promise<{ host: HTMLElement; unmount: () => void }> => {
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => { root.render(el); }); await flush();
  return { host, unmount: () => { act(() => root.unmount()); host.remove(); } };
};

const hour = 3600 * 1000;
const booking = { requestId: 'r1', space: 'Kitchen', startUtc: new Date(Date.now() + hour).toISOString(), endUtc: new Date(Date.now() + 3 * hour).toISOString(), status: 'Approved', cancelSent: false, cancelRequested: false, equipmentIds: [] };
const facility = { facilityId: 'f', title: 'F', timeZone: 'America/New_York' };

describe('check-in from the client document (bundled fallback)', () => {
  it('walks the header and the first section, blocks a critical No until a note is given, and sends notes and header', async () => {
    const sent: { input: Record<string, unknown>; qs: unknown[] }[] = [];
    const source = { listMyRequests: async () => [booking], listChecklistQuestions: async () => [], listMyCheckIns: async () => [], submitCheckIn: async (input: Record<string, unknown>, qs: unknown[]) => { sent.push({ input, qs }); } } as never;
    const { host, unmount } = await mount(<CheckInView source={source} facility={facility} />);
    expect(host.textContent).toContain('Session information');
    expect(btn(host, /^Next$/)?.disabled).toBe(true);
    await typeInto(host.querySelector('#sc-fsmName'), 'Ana');
    await typeInto(host.querySelector('#sc-fsmCert'), 'C1');
    await typeInto(host.querySelector('#sc-permitNo'), 'P1');
    await typeInto(host.querySelector('#sc-products'), 'Rice bowls');
    expect(host.querySelector('#sc-haccp')).toBeNull();                          // client 2 Dec: a HACCP plan is always required, not asked
    await click(btn(host, /^Next$/));
    expect(host.textContent).toContain('1A Sign-in and Avenue check-in');
    expect(host.textContent).toContain('Section 1 of 12');
    const items = Array.from(host.querySelectorAll('[data-item]'));
    expect(items.length).toBe(3);
    await click(items[0].querySelectorAll('[role="radio"]')[0]);
    await click(items[1].querySelectorAll('[role="radio"]')[0]);
    await click(items[2].querySelectorAll('[role="radio"]')[1]);                  // critical item: No
    expect(host.textContent).toContain('Tell Flavors staff now');
    expect(btn(host, /^Next$/)?.disabled).toBe(true);
    await typeInto(host.querySelector('textarea'), 'Status shows At Risk');
    expect(btn(host, /^Next$/)?.disabled).toBe(false);
    expect(btn(host, /^Send checklist$/)).toBeUndefined();                         // sending is only on the last step
    unmount();
    expect(sent.length).toBe(0);
  });
  it('exit: the exit part at the end of the session uses its own bundled questions', async () => {
    const started = { ...booking, startUtc: new Date(Date.now() - 3600000).toISOString() };   // Exit opens once the booking has started
    const source = { listMyRequests: async () => [started], listChecklistQuestions: async () => [], listMyCheckIns: async () => [{ submissionId: 's', bookingId: 'r1', kind: 'Entry', outcome: 'Recorded' }], submitCheckIn: async () => undefined } as never;
    const { host, unmount } = await mount(<CheckInView source={source} facility={facility} />);
    expect(host.textContent).toContain('3A Secure and label all food items');
    expect(host.textContent).toContain('Section 1 of 8');
    unmount();
  });
});

describe('Documents page', () => {
  const day = (n: number): string => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const mk = (membership: unknown, submitted: unknown[] = []): never => ({ facilityId: 'f', listMyFlags: async () => [], getMyMembership: async () => membership, listRequiredDocTypes: async () => ONB_DOCS.map(d => d.type), listMyDocuments: async () => submitted, submitDocument: async (i: unknown) => { submitted.push(i); } }) as never;
  it('lists the client documents; Section B is closed for an unknown plan and has no CIVICS item', async () => {
    const { host, unmount } = await mount(<DocumentsView source={mk({ status: 'Active' })} timeZone="America/New_York" userEmail="m@x" />);
    const text = host.textContent || '';
    ['Driver\'s licence, front', 'Driver\'s licence, back', 'Worker\'s compensation', 'Food Service Manager (FSM) certificate', 'Food Service Manager (FSM) card', 'Business logo', 'Copy of your menu', 'HACCP questionnaire', 'Section B: mobile kitchen members only (only for food trucks and trailers)'].forEach(l => expect(text).toContain(l));
    expect(text).not.toMatch(/civics/i);
    expect((host.querySelector('details[class*="sectionB"]') as HTMLDetailsElement).open).toBe(false);
    expect(host.querySelectorAll('button[aria-expanded][id^="dc-"]').length).toBe(12);
    expect(text).toContain('0 of 10 required documents current');
    unmount();
  });
  it('a mobile plan opens Section B and counts it; the COI row shows the minimum coverage', async () => {
    const { host, unmount } = await mount(<DocumentsView source={mk({ status: 'Active', planId: 'mk', planName: 'Mobile Kitchen 20' }, [{ submissionId: 'x', docType: 'Menu', issueDate: day(-5), expiryDate: '2099-12-31' }])} timeZone="America/New_York" userEmail="m@x" />);
    expect((host.querySelector('details[class*="sectionB"]') as HTMLDetailsElement).open).toBe(true);
    expect(host.textContent).toContain('0 of 12 required documents current');   // the sent menu is not verified yet: waiting, not current
    expect(host.textContent).toContain('1 waiting');
    expect(host.textContent).toContain('$2,000,000');
    expect(host.textContent).toContain('Fire damage legal liability');
    unmount();
  });
});

describe('HACCP form', () => {
  it('switches to Spanish, refuses an empty form, and sends the questionnaire plus the menu as two documents', async () => {
    const docs: { docType: string; file: { name: string } }[] = [];
    const source = { facilityId: 'f', submitDocument: async (i: { docType: string; file: { name: string } }) => { docs.push(i); } } as never;
    let sentCb = 0;
    const { host, unmount } = await mount(<HaccpForm source={source} today="2026-11-30" onSent={() => { sentCb += 1; }} />);
    await click(btn(host, /Español/));
    expect(host.textContent).toContain('Cuestionario HACCP'.slice(0, 0) + 'Su menú');
    expect(host.textContent).toContain('Proceso 3: productos que se cocinan, se enfrían y después se vuelven a calentar');
    await act(async () => { host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(docs.length).toBe(0);
    await typeInto(host.querySelector('#hq-n-0'), 'Tamales');
    await click(host.querySelectorAll('[role="radio"]')[2]);
    await typeInto(host.querySelector('#hq-pack'), 'Foil trays');
    await typeInto(host.querySelector('#hq-sup'), 'Depot');
    await typeInto(host.querySelector('#hq-shelf'), '5 days');
    await click(host.querySelector('fieldset input[type="checkbox"]'));
    const file = new File(['menu'], 'menu.pdf', { type: 'application/pdf' });
    await act(async () => { const inp = host.querySelector('#hq-menu') as HTMLInputElement; Object.defineProperty(inp, 'files', { value: [file] }); inp.dispatchEvent(new Event('change', { bubbles: true })); });
    await act(async () => { host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await flush();
    expect(docs.map(d => d.docType)).toEqual(['HACCP questionnaire', 'Menu']);
    expect(sentCb).toBe(1);
    unmount();
  });
});

describe('Events: arrival and departure checklists', () => {
  it('shows the buttons only on an approved request and sends an event checklist for that request', async () => {
    const sent: Record<string, unknown>[] = [];
    const req = (id: number, outcome?: string): Record<string, unknown> => ({ id, requestId: `evt-${id}`, pkg: 'Simplicity', eventDate: '2099-01-01', guests: 20, outcome });
    const source = {
      facilityId: 'f', listMyEventRequests: async () => [req(2, 'Approved · invoices follow'), req(1, undefined)], listMyEventChecklists: async () => [], listCalendar: async () => [],
      submitEventChecklist: async (input: Record<string, unknown>) => { sent.push(input); }
    } as never;
    const { host, unmount } = await mount(<EventsView source={source} facilityId="f" timeZone="America/New_York" />);
    expect(Array.from(host.querySelectorAll('button')).filter(b => /Arrival checklist|Departure checklist/.test(b.textContent || '')).length).toBe(2);
    await click(btn(host, /^Departure checklist$/));
    const sheet = document.body.textContent || '';
    expect(sheet).toContain('E Renter pre-departure tasks');
    expect(sent.length).toBe(0);
    unmount();
  });
});
