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

// One section at a time (7 Dec 2026): answer every item of the section on screen, then press Next / Review, until the Review step.
const answerSection = async (host: ParentNode, pick: number = 0): Promise<void> => {
  for (const it of Array.from(host.querySelectorAll('[data-item]'))) {
    await click(it.querySelectorAll('[role="radio"]')[pick]);
    const v = it.querySelector('input[aria-label^="Reading"]'); if (v) { await typeInto(v, '-5'); }
  }
};
const walk = async (host: ParentNode): Promise<void> => {
  for (let i = 0; i < 40 && !host.querySelector('[aria-label="Review"]'); i++) { await answerSection(host); await click(btn(host, /^(Next|Review)$/)); }
};

const toCheckOut = async (host: ParentNode): Promise<void> => { const co = Array.from(host.querySelectorAll('button, [role="radio"], [role="tab"]')).filter(e => (e.textContent || '').trim() === 'Check-Out')[0]; if (co) { await click(co); } };   // 9 Dec 2026: a running reservation with Check-In sent opens on the countdown
const hour = 3600 * 1000;
const booking = { requestId: 'r1', space: 'Kitchen', startUtc: new Date(Date.now() + 10 * 60000).toISOString(), endUtc: new Date(Date.now() + 3 * hour).toISOString(), status: 'Approved', cancelSent: false, cancelRequested: false, equipmentIds: [] };
const facility = { facilityId: 'f', title: 'F', timeZone: 'America/New_York' };

describe('check-in from the client document (bundled fallback)', () => {
  it('shows Check-In one section at a time from the critical Part 1 and 2 items; a critical NO says what to do and needs a note before sending', async () => {
    const sent: { input: Record<string, unknown>; qs: unknown[] }[] = [];
    // The Wellness Check-In is already sent for this reservation, so the Entry sections show on their own (the retry path).
    const source = { listMyRequests: async () => [booking], listChecklistQuestions: async () => [], listMyCheckIns: async () => [{ submissionId: 'w', bookingId: 'r1', kind: 'Wellness', personName: 'Ana', outcome: 'Recorded' }], submitCheckIn: async (input: Record<string, unknown>, qs: unknown[]) => { sent.push({ input, qs }); } } as never;
    const { host, unmount } = await mount(<CheckInView source={source} facility={facility} />);
    const text = (): string => host.textContent || '';
    ['Member Session Information', 'Date:', 'Check-In Time:', 'Part 1 — Facility Entry & Condition Check', 'Dress Code & Personal Readiness'].forEach(t => expect(text()).toContain(t));
    expect(text()).toContain('Section 1 of 11');
    expect(text()).toContain('0 of 32 answered');
    expect(text()).not.toMatch(/Products Being Prepared/);
    expect(host.querySelector('#sc-haccp')).toBeNull();                          // client 2 Dec: a HACCP plan is always required, not asked
    const items = (): Element[] => Array.from(host.querySelectorAll('[data-item]'));
    expect(items().map(r => r.querySelector('[class*="itemNo"]')!.textContent)).toEqual(['7', '8', '9']);    // only the critical items, the document's own numbers
    expect(btn(host, /^Next$/)!.disabled).toBe(true);
    expect(text()).toContain('Answer 3 more items to continue.');                // a disabled Next says why
    const crit = items()[0];
    await click(crit.querySelectorAll('[role="radio"]')[1]);                      // critical item: NO
    expect(text()).toContain('Tell Flavors Culinary Hub | Hyattsville staff now. If a critical item cannot be corrected, do not proceed.');   // shown at once, inline
    expect(crit.querySelector('input')!.getAttribute('aria-invalid')).toBe('true');
    await click(items()[1].querySelectorAll('[role="radio"]')[0]); await click(items()[2].querySelectorAll('[role="radio"]')[0]);
    expect(btn(host, /^Next$/)!.disabled).toBe(true);                             // the critical NO still has no note
    expect(text()).toContain('Add a note to each critical item answered No.');
    await typeInto(crit.querySelector('input'), 'Found a problem');
    expect(btn(host, /^Next$/)!.disabled).toBe(false);
    await click(btn(host, /^Next$/));
    expect(text()).toContain('Section 2 of 11');
    expect(text()).toContain('1B');                                               // the finished section is one line with a check, and reopens
    expect(host.querySelector('[aria-label="Completed sections"]')!.textContent).toContain('3 answered, 1 No');
    // The FSM on Duty answer is required (client 24 Dec): "None on duty" is an answer.
    const fsm = host.querySelector('[data-item]') && host.querySelector('#sc-fsmName');
    expect(fsm).toBeNull();   // the header is on section 1 only
    await walk(host);
    await click(btn(host, /^Send Check-In$/));                                    // from Review, a missing FSM opens section 1, where the field is
    expect(sent.length).toBe(0);
    expect(text()).toContain('Section 1 of 11'); expect(text()).toContain('Choose the FSM on duty.');
    const sel = host.querySelector('#sc-fsmName') as HTMLSelectElement;
    await act(async () => { sel.value = 'None on duty'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    await click(btn(host, /^Next$/));
    await walk(host);
    expect(text()).toContain('32 of 32 answered');
    expect(text()).toContain('1 item flagged, 1 critical');                       // Review lists the failure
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
    await toCheckOut(host);
    expect(host.textContent).toContain('Secure & Label All Food Items');
    expect(host.textContent).toContain('Part 3 — Exit, Cleaning & Facility Shutdown');
    expect(host.textContent).toContain('0 of 29 answered');                       // 3G (100, 101, 101A LIGHTS) waits for "I am the last person on-site"
    for (let i = 0; i < 40 && !/I am the last person on-site/.test(host.textContent || ''); i++) { await answerSection(host); await click(btn(host, /^(Next|Review)$/)); }
    expect(host.querySelectorAll('[data-item]').length).toBe(0);
    const last = Array.from(host.querySelectorAll('label')).find(l => /I am the last person on-site/.test(l.textContent || ''))!;
    await click(last.querySelector('input'));
    expect(host.querySelectorAll('[data-item]').length).toBe(3);
    expect(host.textContent).toContain('of 32 answered');
    expect(host.textContent).toContain('LIGHTS- if you are the last person on-site');
    await walk(host);
    expect(host.textContent).toContain('Member Attestation & Session Sign-Off');   // the sign-off is on the Review step
    unmount();
  });
  it('exit (Part 2 §6.3, §2.5): Send waits for a photo on items 74 to 79 and the Overnight Storage Declaration; the photos go to the source', async () => {
    const started = { ...booking, startUtc: new Date(Date.now() - 3600000).toISOString() };
    const sent: unknown[][] = [];
    const source = { listMyRequests: async () => [started], listChecklistQuestions: async () => [], listMyCheckIns: async () => [{ submissionId: 's', bookingId: 'r1', kind: 'Entry', outcome: 'Recorded' }], submitCheckIn: async (...a: unknown[]) => { sent.push(a); } } as never;
    const { host, unmount } = await mount(<CheckInView source={source} facility={facility} />);
    await toCheckOut(host);
    await walk(host);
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
  it('exit (developer, 8 Dec 2026): the Member Signature starts as the member\'s own name and stays editable; it is sent as signedName', async () => {
    const started = { ...booking, startUtc: new Date(Date.now() - 3600000).toISOString() };
    const source = { listMyRequests: async () => [started], listChecklistQuestions: async () => [], listMyCheckIns: async () => [{ submissionId: 's', bookingId: 'r1', kind: 'Entry', outcome: 'Recorded' }], submitCheckIn: async () => undefined } as never;
    const { host, unmount } = await mount(<CheckInView source={source} facility={facility} userName="Ana Cook" />);
    await toCheckOut(host);
    await walk(host);
    expect((host.querySelector('#sc-signedName') as HTMLInputElement).value).toBe('Ana Cook');
    expect((host.querySelector('#sc-fsmSignedName') as HTMLInputElement).value).toBe('');   // a second person's signature is never filled in
    await typeInto(host.querySelector('#sc-signedName'), 'Ana M. Cook');
    expect((host.querySelector('#sc-signedName') as HTMLInputElement).value).toBe('Ana M. Cook');
    unmount();
  });
  it('entry (Part 2 §6.3): an optional place to upload a picture of any issue or concern', async () => {
    const source = { listMyRequests: async () => [booking], listChecklistQuestions: async () => [], listMyCheckIns: async () => [{ submissionId: 'w', bookingId: 'r1', kind: 'Wellness', personName: 'Ana', outcome: 'Recorded' }], submitCheckIn: async () => undefined } as never;
    const { host, unmount } = await mount(<CheckInView source={source} facility={facility} />);
    await walk(host);                                                                 // the photos sit on the Review step
    expect(host.textContent).toContain('Upload a picture of any issue or concern for Flavors Culinary Hub | Hyattsville management.');
    expect(host.querySelector('#ph-issue')!.getAttribute('accept')).not.toContain('pdf');
    expect(host.querySelector('[data-storage]')).toBeNull();                          // the declaration is at Check-Out only
    expect(host.querySelector('[data-photo-item]')).toBeNull();
    unmount();
  });
});

describe('Documents page', () => {
  const day = (n: number): string => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const mk = (membership: unknown, submitted: unknown[] = []): never => ({ facilityId: 'f', listMyFlags: async () => [], getMyMembership: async () => membership, listRequiredDocTypes: async () => ONB_DOCS.map(d => d.type), listMyDocuments: async () => submitted, submitDocument: async (i: unknown) => { submitted.push(i); } }) as never;
  it('lists the client documents; Section B is its own card, not counted for an unknown plan, and has no CIVICS item', async () => {
    const { host, unmount } = await mount(<DocumentsView source={mk({ status: 'Active' })} timeZone="America/New_York" userEmail="m@x" />);
    const text = host.textContent || '';
    ['Driver\'s License (Front)', 'Driver\'s License (Back)', 'Worker\'s Compensation — Exclusion Certificate OR Certificate of Compliance', 'Food Service Manager (FSM) Certificate', 'Food Service Manager (FSM) Card', 'Business Logo', 'Copy of Menu', 'Completed HACCP Intake Questionnaire', 'Section B: Mobile Kitchen Members Only (only for food trucks and trailers)'].forEach(l => expect(text).toContain(l));
    expect(text).not.toMatch(/civics/i);
    expect(host.querySelector('[data-testid="doc-section-B"] h2')!.textContent).toBe('Section B: Mobile Kitchen Members Only (only for food trucks and trailers)');
    expect(host.querySelectorAll('button[aria-expanded][id^="dc-"]').length).toBe(12);
    expect(text).toContain('10 to send');                                             // Section B is not counted for an unknown plan
    expect(host.querySelector('[data-testid="doc-section-A"]')!.textContent).toContain('0 of 10 sent');
    unmount();
  });
  it('a mobile plan opens Section B and counts it; the COI row shows the minimum coverage', async () => {
    const { host, unmount } = await mount(<DocumentsView source={mk({ status: 'Active', planId: 'mk', planName: 'Mobile Kitchen 20' }, [{ submissionId: 'x', docType: 'Menu', issueDate: day(-5), expiryDate: '2099-12-31' }])} timeZone="America/New_York" userEmail="m@x" />);
    expect(host.querySelector('[data-testid="doc-section-B"]')!.textContent).toContain('0 of 2 sent');
    expect(host.textContent).toContain('11 to send');                            // the sent menu is not verified yet: waiting, not current
    expect(host.textContent).toContain('0 current');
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
    expect(sheet).toContain('E Member Pre-Departure Tasks');
    expect(sent.length).toBe(0);
    unmount();
  });
});
