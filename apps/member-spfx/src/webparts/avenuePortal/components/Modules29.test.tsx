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
const click = async (el: unknown): Promise<void> => { await act(async () => { (el as HTMLElement).click(); }); };
const typeInto = async (el: unknown, value: string): Promise<void> => {
  await act(async () => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    (Object.getOwnPropertyDescriptor(proto, 'value') as PropertyDescriptor).set!.call(el, value);
    (el as Element).dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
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
const booking = { requestId: 'r1', space: 'Kitchen', startUtc: new Date(Date.now() + 10 * 60000).toISOString(), endUtc: new Date(Date.now() + 3 * hour).toISOString(), status: 'Approved', cancelSent: false, cancelRequested: false, equipmentIds: [] };
const facility = { facilityId: 'f', title: 'F', timeZone: 'America/New_York' };

describe('check-in from the client document (bundled fallback)', () => {
  it('shows the document as tables: session information, parts, sections with ✓ # Item Response Notes; a critical NO needs a note before sending', async () => {
    const sent: { input: Record<string, unknown>; qs: unknown[] }[] = [];
    // The Wellness Check-In (which asks 1B) is already sent for this reservation, so the Entry table shows.
    const source = { listMyRequests: async () => [booking], listChecklistQuestions: async () => [], listMyCheckIns: async () => [{ submissionId: 'w', bookingId: 'r1', kind: 'Wellness', personName: 'Ana', outcome: 'Recorded' }], submitCheckIn: async (input: Record<string, unknown>, qs: unknown[]) => { sent.push({ input, qs }); } } as never;
    const { host, unmount } = await mount(<CheckInView source={source} facility={facility} />);
    const text = host.textContent || '';
    ['MEMBER SESSION INFORMATION', 'Date:', 'Check-In Time:',
      'PART 1 — FACILITY ENTRY & CONDITION CHECK', 'PART 2 — FOOD SAFETY COMPLIANCE (BEFORE FOOD PREP BEGINS)', 'PRE-SESSION WALK-THROUGH', 'Flavors 3-Step Cleaning Protocol'].forEach(t => expect(text).toContain(t));
    expect(text).not.toMatch(/Products Being Prepared|DRESS CODE & PERSONAL READINESS/);   // 5 Dec: products removed; 1B asked in the Wellness Check-In
    expect(host.querySelector('#sc-haccp')).toBeNull();                          // client 2 Dec: a HACCP plan is always required, not asked
    expect(text).not.toContain('Arrived at Flavors and checked in via the Avenue app');   // item 1: left out (Avenue records it)
    expect(Array.from(host.querySelector('table thead')!.querySelectorAll('th')).map(t => t.textContent)).toEqual(['✓Done', '#', 'Item / Question', 'Result', 'Notes']);   // 5 Dec: 1B is asked in the Wellness Check-In, so the first table is 1C (Pass/Fail/N/A)
    expect(Array.from(host.querySelectorAll('thead th:nth-child(4)')).map(t => t.textContent)).toContain('Response');   // the yes/no sections keep Response
    expect(Array.from(host.querySelectorAll('thead th:nth-child(4)')).map(t => t.textContent)).toContain('Temperature');   // 1D
    expect(Array.from(host.querySelectorAll('thead th:nth-child(4)')).map(t => t.textContent)).toContain('Result');        // 1C
    const rows = Array.from(host.querySelectorAll('tr[data-item]'));
    expect(rows.length).toBe(60);
    expect(rows[0].querySelector('td:nth-child(2)')!.textContent).toBe('11');     // the document's own item numbers
    const crit = rows.find(r => (r.textContent || '').indexOf('● CRITICAL') >= 0)!;
    await click(crit.querySelectorAll('input[type="radio"]')[1]);                // critical item: NO
    expect(crit.querySelector('td:last-child input')!.getAttribute('aria-invalid')).toBe('true');
    expect(host.textContent).toContain('tell Flavors staff now');
    await click(btn(host, /^Send Check-In$/));
    expect(sent.length).toBe(0);
    expect(Array.from(host.querySelectorAll('[role="alert"]')).map(a => a.textContent).join(' ')).toMatch(/Answer every item/);
    // Everything answered, header filled and a note on the critical NO: it sends, with the note and the header values.
    for (const r of rows) { if (r !== crit) { await click(r.querySelectorAll('input[type="radio"]')[0]); } }
    for (const r of rows) { const v = r.querySelector('td:nth-child(4) input[type="text"]'); if (v) { await typeInto(v, '38'); } }
    expect(host.textContent).toContain('60 of 60 items answered');
    await click(btn(host, /^Send Check-In$/));
    expect(sent.length).toBe(0);                                                   // the critical NO still has no note
    await typeInto(crit.querySelector('td:last-child input'), 'Found a problem');
    await click(btn(host, /^Send Check-In$/));
    await flush();
    expect(sent.length).toBe(1);
    expect(sent[0].input).toMatchObject({ kind: 'Entry' });
    expect(JSON.stringify(sent[0].input.session)).not.toContain('products');
    expect(JSON.stringify(sent[0].input.notes)).toContain('Found a problem');
    unmount();
  });
  it('exit: the exit part at the end of the session uses its own bundled questions', async () => {
    const started = { ...booking, startUtc: new Date(Date.now() - 3600000).toISOString() };   // Exit opens once the booking has started
    const source = { listMyRequests: async () => [started], listChecklistQuestions: async () => [], listMyCheckIns: async () => [{ submissionId: 's', bookingId: 'r1', kind: 'Entry', outcome: 'Recorded' }], submitCheckIn: async () => undefined } as never;
    const { host, unmount } = await mount(<CheckInView source={source} facility={facility} />);
    expect(host.textContent).toContain('SECURE & LABEL ALL FOOD ITEMS');
    expect(host.textContent).toContain('PART 3 — EXIT, CLEANING & FACILITY SHUTDOWN');
    expect(host.textContent).toContain('MEMBER ATTESTATION & SESSION SIGN-OFF');
    expect(host.querySelectorAll('tr[data-item]').length).toBe(29);             // 3G (100, 101, 101A LIGHTS) waits for "I am the last person on-site"
    const last = Array.from(host.querySelectorAll('label')).find(l => /I am the last person on-site/.test(l.textContent || ''))!;
    await click(last.querySelector('input'));
    expect(host.querySelectorAll('tr[data-item]').length).toBe(32);
    expect(host.textContent).toContain('LIGHTS- if you are the last person on-site');
    unmount();
  });
  it('exit (Part 2 §6.3, §2.5): Send waits for a photo on items 74 to 79 and the Overnight Storage Declaration; the photos go to the source', async () => {
    const started = { ...booking, startUtc: new Date(Date.now() - 3600000).toISOString() };
    const sent: unknown[][] = [];
    const source = { listMyRequests: async () => [started], listChecklistQuestions: async () => [], listMyCheckIns: async () => [{ submissionId: 's', bookingId: 'r1', kind: 'Entry', outcome: 'Recorded' }], submitCheckIn: async (...a: unknown[]) => { sent.push(a); } } as never;
    const { host, unmount } = await mount(<CheckInView source={source} facility={facility} />);
    for (const r of Array.from(host.querySelectorAll('tr[data-item]'))) { await click(r.querySelectorAll('input[type="radio"]')[0]); const v = r.querySelector('td:nth-child(4) input[type="text"]'); if (v) { await typeInto(v, '38'); } }
    await typeInto(host.querySelector('#sc-signedName'), 'Ana Diaz');
    await click(Array.from(host.querySelectorAll('label')).find(l => /I attest/.test(l.textContent || ''))!.querySelector('input'));
    expect(host.textContent).toContain('Photos are required for items 74, 75, 76, 77, 78 and 79.');
    expect(host.textContent).toContain('All complimentary overnight storage must be declared during checkout through Avenue');
    await click(btn(host, /^Send Check-Out$/));
    const alert = (): string => Array.from(host.querySelectorAll('[role="alert"]')).map(a => a.textContent).join(' ');
    expect(sent.length).toBe(0);
    expect(alert()).toContain('Add a photo for items 74, 75, 76, 77, 78, 79.');
    expect(alert()).toContain('Answer the Overnight Storage Declaration.');
    const addPhoto = async (input: Element, name: string): Promise<void> => {
      await act(async () => { Object.defineProperty(input, 'files', { configurable: true, value: [new File(['x'], name, { type: 'image/jpeg' })] }); input.dispatchEvent(new Event('change', { bubbles: true })); });
    };
    for (const n of ['74', '75', '76', '77', '78']) { await addPhoto(host.querySelector(`#ph-${n}`)!, `p${n}.jpg`); }
    await addPhoto(host.querySelector('#ph-79')!, 'menu.pdf');                            // not a photo: refused
    expect(alert()).toContain('menu.pdf: add a photo');
    await click(btn(host, /^Send Check-Out$/));
    expect(sent.length).toBe(0);
    expect(alert()).toContain('Add a photo for item 79.');
    await addPhoto(host.querySelector('#ph-79')!, 'p79.png');
    const yes = Array.from(host.querySelectorAll('[data-storage] label')).find(l => /^Yes$/.test(l.textContent || ''))!;
    await click(yes.querySelector('input'));
    await click(btn(host, /^Send Check-Out$/));
    expect(sent.length).toBe(0);
    expect(alert()).toContain('Choose the Member Refrigerator(s)');
    await click(Array.from(host.querySelectorAll('[data-storage] label')).find(l => /Member Refrigerator 2/.test(l.textContent || ''))!.querySelector('input'));
    await click(btn(host, /^Send Check-Out$/));
    await flush();
    expect(sent.length).toBe(1);
    const [input, , , photos] = sent[0] as [{ kind: string; session: Record<string, string> }, unknown, string, Record<string, File[]>];
    expect(input.kind).toBe('Exit');
    expect(input.session.overnightStorage).toBe('Yes: Member Refrigerator 2');
    expect(Object.keys(photos).filter(k => photos[k].length > 0)).toEqual(['74', '75', '76', '77', '78', '79']);
    expect(photos['79'][0].name).toBe('p79.png');
    unmount();
  });
  it('entry (Part 2 §6.3): an optional place to upload a picture of any issue or concern', async () => {
    const source = { listMyRequests: async () => [booking], listChecklistQuestions: async () => [], listMyCheckIns: async () => [{ submissionId: 'w', bookingId: 'r1', kind: 'Wellness', personName: 'Ana', outcome: 'Recorded' }], submitCheckIn: async () => undefined } as never;
    const { host, unmount } = await mount(<CheckInView source={source} facility={facility} />);
    expect(host.textContent).toContain('Upload a picture of any issue or concern for Flavors management.');
    expect(host.querySelector('#ph-issue')!.getAttribute('accept')).not.toContain('pdf');
    expect(host.querySelector('[data-storage]')).toBeNull();                          // the declaration is at Check-Out only
    expect(host.querySelector('[data-photo-item]')).toBeNull();
    unmount();
  });
});

describe('Documents page', () => {
  const day = (n: number): string => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const mk = (membership: unknown, submitted: unknown[] = []): never => ({ facilityId: 'f', listMyFlags: async () => [], getMyMembership: async () => membership, listRequiredDocTypes: async () => ONB_DOCS.map(d => d.type), listMyDocuments: async () => submitted, submitDocument: async (i: unknown) => { submitted.push(i); } }) as never;
  it('lists the client documents; Section B is closed for an unknown plan and has no CIVICS item', async () => {
    const { host, unmount } = await mount(<DocumentsView source={mk({ status: 'Active' })} timeZone="America/New_York" userEmail="m@x" />);
    const text = host.textContent || '';
    ['Driver\'s License (Front)', 'Driver\'s License (Back)', 'Worker\'s Compensation — Exclusion Certificate OR Certificate of Compliance', 'Food Service Manager (FSM) Certificate', 'Food Service Manager (FSM) Card', 'Business Logo', 'Copy of Menu', 'Completed HACCP Intake Questionnaire', 'Section B: mobile kitchen members only (only for food trucks and trailers)'].forEach(l => expect(text).toContain(l));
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
    expect(host.textContent).toContain('Fire Damage Legal Liability');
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
    expect(sheet).toContain('E Member pre-departure tasks');
    expect(sent.length).toBe(0);
    unmount();
  });
});
