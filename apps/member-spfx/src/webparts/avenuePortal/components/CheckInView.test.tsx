/** @jest-environment jsdom */
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import CheckInView from './CheckInView';
import ChecklistStepper from './ChecklistStepper';
import type { Answer } from '../../../avenue/checkin';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const hour = 3600 * 1000;
// Starts in 10 minutes: today, so Check-In is open (client 5 Dec: only a reservation that day; developer 9 Dec: any time that day).
const booking = { requestId: 'r1', space: 'Kitchen', startUtc: new Date(Date.now() + 10 * 60000).toISOString(), endUtc: new Date(Date.now() + 3 * hour).toISOString(), status: 'Approved', cancelSent: false, cancelRequested: false, equipmentIds: [] };
const questions = [{ id: 9, kind: 'Wellness', text: 'Well?', order: 1 }, { id: 3, kind: 'Exit', text: 'Locked?', order: 1 }, { id: 1, kind: 'Entry', text: 'Clean?', order: 1 }, { id: 2, kind: 'Entry', text: 'Healthy?', order: 2 }];
const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); }); };

describe('CheckInView journey', () => {
  // The stepper serves plain (non-v2) questions. CheckInView no longer shows it for Entry/Exit legacy rows (the bundled client
  // checklist replaces them), so it is exercised on its own here.
  function Stepper(p: { sent: unknown[] }): React.ReactElement {
    const [answers, setAnswers] = React.useState<Record<number, Answer>>({});
    const qs = questions.filter(q => q.kind === 'Entry').sort((a, b) => a.order - b.order) as never[];
    return <ChecklistStepper questions={qs} answers={answers} onAnswer={(id, a) => setAnswers(prev => ({ ...prev, [id]: a }))} onSend={() => p.sent.push({ answers })} sending={false} canSend />;
  }
  it('guided stepper: one question at a time, review step, then send', async () => {
    const sent: unknown[] = [];
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<Stepper sent={sent} />); });
    await flush();
    expect(host.querySelector('#q-1')?.textContent).toBe('Clean?');
    expect(host.querySelector('#q-2')).toBeNull();                 // only the current question is shown
    expect(host.textContent).toContain('Question 1 of 2');
    expect(Array.from(host.querySelectorAll('button')).some(b => /Send Checklist/.test(b.textContent || ''))).toBe(false);
    await act(async () => { (host.querySelector('#q-1-Yes') as HTMLButtonElement).click(); });
    await flush();                                                  // no matchMedia in jsdom: reduced motion, so it advances at once
    expect(host.querySelector('#q-2')?.textContent).toBe('Healthy?');
    expect(host.textContent).toContain('Question 2 of 2');
    await act(async () => { (host.querySelector('#q-2-No') as HTMLButtonElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); });
    await act(async () => { (host.querySelector('#q-2-No') as HTMLButtonElement).click(); });
    await flush();
    expect(host.textContent).toContain('Check your answers');
    expect(host.textContent).toContain('Flavors Culinary Hub | Hyattsville can see every answer');
    const send = (): HTMLButtonElement => Array.from(host.querySelectorAll('button')).find(b => /Send Checklist/.test(b.textContent || '')) as HTMLButtonElement;
    expect(send().disabled).toBe(false);
    await act(async () => { send().click(); });
    expect(sent.length).toBe(1);
    expect((sent[0] as { answers: Record<number, string> }).answers).toEqual({ 1: 'Yes', 2: 'No' });
    act(() => root.unmount());
  });

  it('Y and N keys answer, Back returns to the previous question, review lets you change an answer', async () => {
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<Stepper sent={[]} />); });
    await flush();
    const press = async (key: string): Promise<void> => { await act(async () => { (host.querySelector('.cl-step, [class*="cl-step"]') as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); }); await flush(); };
    await press('y');
    expect(host.querySelector('#q-2')).not.toBeNull();
    await act(async () => { (Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Back') as HTMLButtonElement).click(); });
    expect(host.querySelector('#q-1')).not.toBeNull();
    expect((host.querySelector('#q-1-Yes') as HTMLElement).getAttribute('aria-checked')).toBe('true');
    await press('n'); await press('n');
    expect(host.textContent).toContain('Check your answers');
    await act(async () => { (host.querySelector('button[aria-label="Change answer to question 1"]') as HTMLButtonElement).click(); });
    expect(host.querySelector('#q-1')).not.toBeNull();
    act(() => root.unmount());
  });

  const mount = async (history: unknown[], sent: unknown[] = [], b: unknown = booking): Promise<{ host: HTMLElement; stop: () => void }> => {
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    const src = { listMyRequests: async () => [b], listChecklistQuestions: async () => questions, listMyCheckIns: async () => history, submitCheckIn: async (input: unknown) => { sent.push(input); } } as never;
    await act(async () => { root.render(<CheckInView source={src} facility={{ facilityId: 'f', title: 'F', timeZone: 'America/New_York' }} userName="Ana Cook" />); });
    await flush();
    return { host, stop: () => act(() => root.unmount()) };
  };
  const tab = async (host: HTMLElement, name: 'Check-In' | 'Check-Out'): Promise<void> => {
    await act(async () => { (Array.from(host.querySelectorAll('[aria-label="Check-In or Check-Out"] button')).find(x => x.textContent === name) as HTMLButtonElement).click(); });
  };
  const press = async (host: HTMLElement, re: RegExp): Promise<void> => {
    const b = Array.from(host.querySelectorAll('button')).filter(x => re.test(x.textContent || '')).pop() as HTMLButtonElement;   // the step's own button (the tab is also "Check-In")
    expect(b).toBeTruthy(); expect(b.disabled).toBe(false);
    await act(async () => { b.click(); }); await flush();
  };
  const wellSent = { submissionId: 'w1', bookingId: 'r1', kind: 'Wellness', personName: 'Ana Cook', outcome: 'Recorded' };

  it('says Check-In and Check-Out, never Arriving or Leaving, and has no countdown', async () => {
    const { host, stop } = await mount([]);
    const words = (): string => (host.textContent || '') + Array.from(host.querySelectorAll('[aria-label]')).map(e => e.getAttribute('aria-label')).join(' ');
    expect(Array.from(host.querySelectorAll('[aria-label="Check-In or Check-Out"] button')).map(x => x.textContent)).toEqual(['Check-In', 'Check-Out']);
    expect(words()).not.toMatch(/Arriving|Leaving|closes in/i);
    expect(host.textContent).toContain('Open until completed');
    await tab(host, 'Check-Out');
    expect(words()).not.toMatch(/Arriving|Leaving|closes in/i);
    stop();
  });

  it('shows only a reservation that day: tomorrow\'s is never offered (later today: checklist.test.ts, todaysReservations)', async () => {
    const tomorrow = { ...booking, requestId: 't1', startUtc: new Date(Date.now() + 25 * hour).toISOString(), endUtc: new Date(Date.now() + 27 * hour).toISOString() };
    const { host, stop } = await mount([], [], tomorrow);
    expect(host.querySelectorAll('input[name="booking"]').length).toBe(0);
    expect(host.textContent).toContain('no reservation to check in to right now');
    stop();
  });

  it('an ended reservation with no Check-In is not offered; with Check-In sent and no Check-Out it opens on Check-Out (developer, 9 Dec 2026)', async () => {
    const ended = { ...booking, requestId: 'r1', startUtc: new Date(Date.now() - 3 * 60000 - 2 * hour).toISOString(), endUtc: new Date(Date.now() - 3 * 60000).toISOString() };
    const none = await mount([], [], ended);
    expect(none.host.querySelectorAll('input[name="booking"]').length).toBe(0);
    none.stop();
    const pending = await mount([wellSent, { submissionId: 's1', bookingId: 'r1', kind: 'Entry', outcome: 'Recorded.', createdUtc: new Date(Date.now() - 2 * hour).toISOString() }], [], ended);
    expect(pending.host.querySelectorAll('input[name="booking"]').length).toBe(1);
    expect(pending.host.querySelector('[aria-label="Check-In or Check-Out"] [aria-pressed="true"]')!.textContent).toBe('Check-Out');
    expect(pending.host.querySelector('[data-testid="kitchen-countdown"]')).toBeNull();
    pending.stop();
  });

  it('Show All loads every sent checklist, not the first 20 (developer, 9 Dec 2026)', async () => {
    const many = Array.from({ length: 25 }, (_x, i) => ({ submissionId: `h${i}`, bookingId: 'old', kind: 'Entry', outcome: 'Recorded.', createdUtc: new Date(Date.now() - (i + 2) * 24 * hour).toISOString() }));
    const { host, stop } = await mount(many);
    const rows = (): number => host.querySelectorAll('[class*="ciSentRow"]').length;
    expect(rows()).toBe(3);
    const all = Array.from(host.querySelectorAll('button')).find(b => /^Show All/.test(b.textContent || '')) as HTMLButtonElement;
    expect(all.textContent).toBe('Show All (25)');
    await act(async () => { all.click(); });
    expect(rows()).toBe(25);
    stop();
  });

  const clickEl = async (el: Element | null | undefined): Promise<void> => { expect(el).toBeTruthy(); await act(async () => { (el as HTMLElement).click(); }); };
  const answerSection = async (host: ParentNode): Promise<void> => {
    for (const it of Array.from(host.querySelectorAll('[data-item]'))) {
      await clickEl(it.querySelectorAll('[role="radio"]')[0]);
      const v = it.querySelector('input[aria-label^="Reading"]') as HTMLInputElement | null;
      if (v) { await act(async () => { (Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value') as PropertyDescriptor).set!.call(v, '-5'); v.dispatchEvent(new Event('input', { bubbles: true })); }); }
    }
  };

  // Reminders are step 1 (client, 24 Dec 2026): acknowledge all four to reach the team.
  const openTeam = async (host: HTMLElement): Promise<void> => {
    await press(host, /^Check-In$/);
    for (let i = 0; i < 4; i++) { await press(host, /^Acknowledge/); }
  };

  it('Check-In runs the client\'s order in one flow: reminders first, team, Check-In Questions, Wellness faces, critical items, one reminder per step, sign; then it sends the Wellness and the Entry', async () => {
    const sent: Record<string, unknown>[] = [];
    const { host, stop } = await mount([], sent);
    expect(host.textContent).toContain('Welcome to Your Compliance Checklist');
    expect(host.querySelectorAll('[data-item]').length).toBe(0);                      // the critical items wait for the earlier steps
    const titles: string[] = [];
    const title = (): void => { titles.push((host.querySelector('h4') as HTMLElement).textContent || ''); };
    await press(host, /^Check-In$/); title();
    // Reminders: one per step, each with Acknowledge; reminders 1 and 2 stand in for critical items 32 and 36.
    const reminders = ['Wash your hands before starting your shift.', 'Change gloves frequently in accordance with food safety protocols.', 'Rinse food and dishes only in the rinse sink, not in the 3-compartment sink.', 'Soap and sanitizer are located above the 3-compartment sink.'];
    for (const r of reminders) { expect(host.textContent).toContain(r); expect(host.textContent).not.toContain(reminders.filter(x => x !== r).join('')); await press(host, /^Acknowledge$/); }
    title();
    expect(host.textContent).toContain('Select Team Members');
    expect(host.textContent).toContain('Checked-In Team');
    expect(Array.from(host.querySelectorAll('[data-team-pick] input:checked')).map(x => x.parentElement!.textContent)).toEqual(['Ana Cook']);
    expect(host.querySelector('#wl-name')).toBeNull();                                // nothing typed: the name field opens only from Add New Employee
    await press(host, /^Start Check-In Process$/); title();
    // Check-In Questions: the client's five, in her order and words, YES / NO per person.
    const qs = Array.from(host.querySelectorAll('tbody tr td:nth-child(2)')).map(x => x.textContent);
    expect(qs).toEqual(['Are you wearing clean clothes?', 'Are you wearing slip-free shoes?', 'Are you wearing closed-toe shoes?', 'Please confirm that you have access to a hair net and/or beard net.', 'Please confirm that you are not wearing jewelry (a plain band ring is allowed).']);
    for (const r of Array.from(host.querySelectorAll('tbody tr'))) { await clickEl(r.querySelectorAll('[role="radio"]')[0]); }
    await press(host, /^Next$/); title();
    // Wellness Check: the three faces, then the list's wellness question; a face is chosen with aria-pressed.
    expect(Array.from(host.querySelectorAll('tbody tr td:nth-child(2)')).map(x => x.textContent).slice(0, 3)).toEqual(['Mental Wellness', 'Emotional Wellness', 'Physical Wellness']);
    for (const r of Array.from(host.querySelectorAll('tbody tr'))) { await clickEl(r.querySelector('button[aria-pressed]')); expect(r.querySelector('button[aria-pressed="true"]')).not.toBeNull(); }
    await press(host, /^Next$/); title();
    // Critical items: only the document's critical Part 1 and 2 items, minus the two the Reminders cover.
    expect(host.textContent).toContain('Section 1 of 11');
    expect(host.textContent).toContain('0 of 30 answered');
    const fsmSel = host.querySelector('#sc-fsmName') as HTMLSelectElement;
    await act(async () => { fsmSel.value = 'None on duty'; fsmSel.dispatchEvent(new Event('change', { bubbles: true })); });
    for (let i = 0; i < 40 && !host.querySelector('[aria-label="Review"]'); i++) { await answerSection(host); await press(host, /^(Next|Review)$/); }
    expect(host.textContent).toContain('30 of 30 answered');
    await press(host, /^Continue$/); title();
    expect(host.textContent).toContain('By completing this Kitchen Check-In, I acknowledge');
    await press(host, /^Complete Check-In$/);
    expect(titles).toEqual(['Reminders', 'Shift Check-In', 'Check-In Questions', 'Wellness Check', 'Critical Items', 'Sign Here']);
    expect(sent).toHaveLength(2);
    expect(sent[0]).toMatchObject({ kind: 'Wellness', personName: 'Ana Cook', bookingId: 'r1', session: { 'Mental Wellness': 'Good', 'Kitchen Check-In signed by': 'Ana Cook' } });
    expect(Object.keys(sent[0].answers as object).filter(k => Number(k) <= -9001 && Number(k) >= -9005)).toHaveLength(5);   // stable new ids
    const entry = sent[1] as { kind: string; answers: Record<string, string> };
    expect(entry.kind).toBe('Entry');
    const ids = Object.keys(entry.answers).map(Number);
    expect(ids).toHaveLength(32);                                                         // every critical item; no non-critical Part 1/2 item
    expect(entry.answers['-32']).toBe('Yes'); expect(entry.answers['-36']).toBe('Yes');   // the acknowledged reminders answer items 32 and 36
    expect(ids).not.toContain(-4);                                                        // a non-critical item is never sent
    expect(host.textContent).toContain('Check-In sent');                                  // the flow ends on the sent line at once (the Entry is on the list)
    expect(host.textContent).toContain('View Response'); expect(host.textContent).not.toContain('No Response');   // the lead's own row, before any re-read (24 Dec 2026)
    expect(host.querySelector('[data-team-pick]')).toBeNull();
    stop();
  });

  it('entry already sent: Check-In Already Sent with the team, no questions', async () => {
    const { host, stop } = await mount([wellSent, { submissionId: 's1', bookingId: 'r1', kind: 'Entry', createdUtc: new Date().toISOString() }]);
    await tab(host, 'Check-In');
    expect(host.textContent).toContain('Check-In sent');
    expect(host.textContent).toContain('Checked-In Team');
    expect(host.querySelector('[data-item]')).toBeNull();
    stop();
  });

  it('refused entry shows the questions again with the reason', async () => {
    const { host, stop } = await mount([wellSent, { submissionId: 's1', bookingId: 'r1', kind: 'Entry', outcome: 'Not recorded: booking not approved.' }]);
    await tab(host, 'Check-In');
    expect(host.textContent).not.toContain('Already Sent');
    expect(host.textContent).toContain('Not recorded: booking not approved.');
    expect(host.textContent).toContain('0 of 32 answered');   // plain list rows are legacy: the client's critical Part 1 and 2 items are shown
    stop();
  });

  it('Member Session Information: business name, date and check-in time pre-filled; no products; no FSM on file says so, permit hidden without data', async () => {
    const { host, stop } = await mount([wellSent]);
    const text = host.textContent || '';
    ['Member Session Information', 'Member Business Name:', 'Ana Cook', 'Date:', 'Check-In Time:', 'FSM On Duty:', 'No FSM on file.'].forEach(t => expect(text).toContain(t));
    expect(text).not.toMatch(/Products Being Prepared|FSM Cert #|Permit #/);
    expect(Array.from((host.querySelector('#sc-fsmName') as HTMLSelectElement).options).map(o => o.textContent)).toEqual(['Choose', 'None on duty']);
    expect(host.querySelectorAll('[aria-label="Session information"] input, [aria-label="Session information"] textarea').length).toBe(0);
    stop();
  });

  // Developer, 8 Dec 2026: Check-In fields come from onboarding data (My Team, documents); typing is only for readings, notes and signatures.
  const mountWith = async (extra: Record<string, unknown>, history: unknown[] = [wellSent], sent: unknown[] = [], b: unknown = booking): Promise<{ host: HTMLElement; stop: () => void }> => {
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    const src = { listMyRequests: async () => [b], listChecklistQuestions: async () => questions, listMyCheckIns: async () => history, submitCheckIn: async (input: unknown) => { sent.push(input); }, ...((extra.src as object) || {}) } as never;
    await act(async () => { root.render(<CheckInView source={src} facility={{ facilityId: 'f', title: 'F', timeZone: 'America/New_York' }} userName="Ana Cook" {...(extra.props as object)} />); });
    await flush();
    return { host, stop: () => act(() => root.unmount()) };
  };
  const sessionText = (host: HTMLElement): string => (host.querySelector('[aria-label="Session information"]') as HTMLElement).textContent || '';

  it('FSM On Duty: one FSM on file is filled in read-only with the Cert #; several are a drop-down that fills the Cert #; the permit is pre-filled', async () => {
    const one = await mountWith({ props: { fsms: [{ name: 'Rita Lee', certNo: 'FSM-77' }], permitNo: 'PG-123', rosterOn: true } });
    expect((one.host.querySelector('#sc-fsmName') as HTMLSelectElement).value).toBe('Rita Lee');
    expect(sessionText(one.host)).toContain('FSM Cert #:FSM-77');
    expect(sessionText(one.host)).toContain('Permit #:PG-123');
    expect(Array.from((one.host.querySelector('#sc-fsmName') as HTMLSelectElement).options).map(o => o.textContent)).toEqual(['Choose', 'Rita Lee', 'None on duty']);
    one.stop();
    const two = await mountWith({ props: { fsms: [{ name: 'Rita Lee', certNo: 'FSM-77' }, { name: 'Bo Kim', certNo: 'FSM-88' }] } });
    const sel = two.host.querySelector('#sc-fsmName') as HTMLSelectElement;
    expect(Array.from(sel.options).map(o => o.textContent)).toEqual(['Choose', 'Rita Lee', 'Bo Kim', 'None on duty']);   // only the company's FSMs, nothing invented
    await act(async () => { sel.value = 'Bo Kim'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(sessionText(two.host)).toContain('FSM Cert #:FSM-88');
    two.stop();
  });

  it('FSM On Duty: empty says where to add one; a failed team read says so', async () => {
    const none = await mountWith({ props: { fsms: [], rosterOn: true } });
    expect(sessionText(none.host)).toContain('No FSM on file. Add one in My Team.');
    none.stop();
    const err = await mountWith({ props: { fsms: [], fsmError: true } });
    expect((err.host.querySelector('[aria-label="Session information"] [role="alert"]') as HTMLElement).textContent).toBe('We could not load your team.');
    err.stop();
  });

  it('Shift Check-In: team members are ticked from My Team plus the member; untick removes; empty and error states', async () => {
    const team = [{ id: 1, teamMemberId: 't1', personName: 'Bo Kim', role: 'Member', active: true }, { id: 2, teamMemberId: 't2', personName: 'Old Hand', role: 'Member', active: false }];
    const picks = (host: HTMLElement): { name: string; on: boolean }[] => Array.from(host.querySelectorAll('[data-team-pick] input')).map(x => ({ name: x.parentElement!.textContent || '', on: (x as HTMLInputElement).checked }));
    const a = await mountWith({ props: { rosterOn: true }, src: { listMyTeam: async () => team } }, []);
    await openTeam(a.host);
    expect(picks(a.host)).toEqual([{ name: 'Ana Cook', on: false }, { name: 'Bo Kim', on: true }]);   // inactive people are not offered
    await clickEl(Array.from(a.host.querySelectorAll('[data-team-pick] input'))[0]);
    expect(picks(a.host).filter(p => p.on).map(p => p.name)).toEqual(['Ana Cook', 'Bo Kim']);
    expect(Array.from(a.host.querySelectorAll('[aria-label="Checked-In Team"] li')).map(l => l.textContent)).toEqual(['Ana CookPending', 'Bo KimPending']);
    a.stop();
    const empty = await mountWith({ props: { rosterOn: true }, src: { listMyTeam: async () => [] } }, []);
    await openTeam(empty.host);
    expect(empty.host.textContent).toContain('No team members on file. Add them in My Team.');
    expect(picks(empty.host)).toEqual([{ name: 'Ana Cook', on: true }]);
    empty.stop();
    const bad = await mountWith({ props: { rosterOn: true }, src: { listMyTeam: async () => { throw new Error('x'); } } }, []);
    await openTeam(bad.host);
    expect(bad.host.querySelector('[role="alert"]')!.textContent).toBe('We could not load your team.');
    expect(picks(bad.host)).toEqual([{ name: 'Ana Cook', on: true }]);
    bad.stop();
  });

  it('Check-Out is not offered before this reservation\'s Check-In is sent (developer, 9 Dec 2026)', async () => {
    const { host, stop } = await mount([]);
    await tab(host, 'Check-Out');
    expect(host.textContent).toContain('Check-Out opens once this reservation\'s Check-In is sent.');
    expect(host.textContent).not.toContain('Secure & Label All Food Items');
    stop();
  });

  it('two reservations today: only the earliest takes Check-In; the next one opens once the first is checked out (developer, 9 Dec 2026)', async () => {
    const second = { ...booking, requestId: 'r9', startUtc: new Date(Date.now() + 15 * 60000).toISOString(), endUtc: new Date(Date.now() + 4 * hour).toISOString() };
    const render = async (history: unknown[]): Promise<{ host: HTMLElement; stop: () => void }> => {
      const src = { listMyRequests: async () => [second, booking], listChecklistQuestions: async () => questions, listMyCheckIns: async () => history, submitCheckIn: async () => undefined } as never;
      const host = document.createElement('div'); document.body.appendChild(host);
      const root = createRoot(host);
      await act(async () => { root.render(<CheckInView source={src} facility={{ facilityId: 'f', title: 'F', timeZone: 'America/New_York' }} userName="Ana Cook" />); });
      await flush();
      return { host, stop: () => act(() => root.unmount()) };
    };
    const radios = (host: HTMLElement): HTMLInputElement[] => Array.from(host.querySelectorAll('input[name="booking"]'));
    const first = await render([]);
    expect(radios(first.host).map(r => r.checked)).toEqual([true, false]);   // the earliest is pre-picked
    expect(first.host.textContent).toContain('Open until completed');
    await act(async () => { radios(first.host)[1].click(); });
    expect(first.host.textContent).toContain('first: Check-In opens here once its Check-Out is sent.');
    expect(first.host.textContent).not.toContain('Open until completed');
    first.stop();
    const next = await render([{ submissionId: 'a', bookingId: 'r1', kind: 'Entry', outcome: 'Recorded.' }, { submissionId: 'b', bookingId: 'r1', kind: 'Exit', outcome: 'Recorded.' }]);
    expect(radios(next.host).map(r => r.checked)).toEqual([false, true]);
    expect(next.host.textContent).toContain('Open until completed');
    next.stop();
  });

  it('Exit uses the client checklist when the list has only a legacy row plus Sample rows (30 Nov live case)', async () => {
    const started = { ...booking, requestId: 'r2', startUtc: new Date(Date.now() - hour).toISOString() };
    const legacy = [{ id: 1, kind: 'Entry', text: 'Part 1|1A Sign-in|yn|-|Checked in?', order: 1 }, { id: 20, kind: 'Exit', text: 'Kitchen Clean?', order: 1 }]
      .concat([21, 22, 23].map(id => ({ id, kind: 'Exit', text: `Sample: exit ${id}`, order: id })));
    const src = { listMyRequests: async () => [started], listChecklistQuestions: async () => legacy, listMyCheckIns: async () => [{ submissionId: 's', bookingId: 'r2', kind: 'Entry', outcome: 'Recorded.' }], submitCheckIn: async () => undefined } as never;
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<CheckInView source={src} facility={{ facilityId: 'f', title: 'F', timeZone: 'America/New_York' }} />); });
    await flush();
    await tab(host, 'Check-Out');
    expect(host.textContent).toContain('Secure & Label All Food Items');
    expect(host.textContent).not.toContain('Kitchen Clean?');
    act(() => root.unmount());
  });

  it('a booking staff made for the member (mirror only, no own request) can be checked in', async () => {
    const mirrorOnly = { ...booking, requestId: 'staff-7' };
    const src = { listMyRequests: async () => [mirrorOnly], listChecklistQuestions: async () => [], listMyCheckIns: async () => [], submitCheckIn: async () => undefined } as never;
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<CheckInView source={src} facility={{ facilityId: 'f', title: 'F', timeZone: 'America/New_York' }} />); });
    await flush();
    expect(host.querySelectorAll('input[name="booking"]').length).toBe(1);
    expect((host.querySelector('input[name="booking"]') as HTMLInputElement).checked).toBe(true);
    act(() => root.unmount());
  });

  it('Check-Out already sent shows its card', async () => {
    const { host, stop } = await mount([{ submissionId: 's1', bookingId: 'r1', kind: 'Entry', outcome: 'Recorded.' }, { submissionId: 's2', bookingId: 'r1', kind: 'Exit', outcome: 'Recorded.' }]);
    await tab(host, 'Check-Out');
    expect(host.textContent).toContain('Check-Out sent');
    stop();
  });

  describe('CHK-06: Check-Out offers Extend instead of leaving', () => {
    const started = { ...booking, requestId: 'r3', startUtc: new Date(Date.now() - hour).toISOString() };
    const render = async (b: unknown, onExtend?: (id: string) => void): Promise<{ host: HTMLElement; stop: () => void }> => {
      const src = { listMyRequests: async () => [b], listChecklistQuestions: async () => [], listMyCheckIns: async () => [{ submissionId: 's', bookingId: 'r3', kind: 'Entry', outcome: 'Recorded.' }], submitCheckIn: async () => undefined } as never;
      const host = document.createElement('div'); document.body.appendChild(host);
      const root = createRoot(host);
      await act(async () => { root.render(<CheckInView source={src} facility={{ facilityId: 'f', title: 'F', timeZone: 'America/New_York' }} onExtend={onExtend} />); });
      await flush();
      await tab(host, 'Check-Out');
      return { host, stop: () => act(() => root.unmount()) };
    };
    const extendBtn = (host: HTMLElement): HTMLButtonElement | undefined => Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Extend');

    it('a started approved booking shows Extend next to the exit checklist and opens it for that booking', async () => {
      const asked: string[] = [];
      const { host, stop } = await render(started, id => asked.push(id));
      expect(host.textContent).toContain('Need additional time?');
      expect(host.textContent).toContain('Secure & Label All Food Items');   // the checklist stays: Extend is an alternative, not a skip
      await act(async () => { extendBtn(host)!.click(); });
      expect(asked).toEqual(['r3']);
      stop();
    });

    it('a waiting extension says so instead of offering a second one', async () => {
      const { host, stop } = await render({ ...started, extension: { requestId: 'e1', bookingId: 'r3', endUtc: started.endUtc } }, () => undefined);
      expect(extendBtn(host)).toBeUndefined();
      expect(host.textContent).toContain('Extension requested');
      stop();
    });

    it('no Extend before the reservation starts, on Check-In, or without a handler', async () => {
      const early = await render({ ...booking, requestId: 'r3' }, () => undefined);
      expect(extendBtn(early.host)).toBeUndefined();
      early.stop();
      const none = await render(started);
      expect(extendBtn(none.host)).toBeUndefined();
      none.stop();
      const arriving = await render(started, () => undefined);
      await tab(arriving.host, 'Check-In');
      expect(extendBtn(arriving.host)).toBeUndefined();
      arriving.stop();
    });
  });
});

// Developer, 8-9 Dec 2026 (option C, Liquid level): the Check-In sent state while the reservation runs is the liquid countdown.
describe('In the kitchen: the liquid countdown on the Check-In sent state', () => {
  const run = async (endsInMs: number, alert: number | undefined, extra: unknown[] = []): Promise<{ host: HTMLElement; stop: () => void }> => {
    const b = { ...booking, requestId: 'k1', startUtc: new Date(Date.now() - hour).toISOString(), endUtc: new Date(Date.now() + endsInMs).toISOString() };
    const src = { listMyRequests: async () => [b], listChecklistQuestions: async () => [], listMyCheckIns: async () => [{ submissionId: 'w', bookingId: 'k1', kind: 'Wellness', personName: 'Ana', outcome: 'Recorded' }, { submissionId: 's', bookingId: 'k1', kind: 'Entry', outcome: 'Recorded.', createdUtc: new Date().toISOString() }, ...extra], submitCheckIn: async () => undefined } as never;
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<CheckInView source={src} facility={{ facilityId: 'f', title: 'F', timeZone: 'America/New_York', checkoutAlertMinutes: alert }} onExtend={() => undefined} />); });
    await flush();
    // Developer, 9 Dec 2026: while the reservation runs with the Entry sent, the screen opens on the Check-In tab's countdown (openingKind).
    return { host, stop: () => { act(() => root.unmount()); host.remove(); } };
  };
  const card = (host: HTMLElement): HTMLElement => host.querySelector('[data-testid="kitchen-countdown"]') as HTMLElement;
  const count = (text: string, word: string): number => text.split(word).length - 1;

  it('renders the liquid card with the figure and the state word once, keeps the team and switches to Check-Out', async () => {
    const { host, stop } = await run(2 * hour + 10 * 60000 - 30000, 30);
    const c = card(host);
    expect(c).not.toBeNull();                                               // opened on the countdown, no tab click (developer, 9 Dec 2026)
    expect(host.querySelector('[aria-label="Check-In or Check-Out"] [aria-pressed="true"]')!.textContent).toBe('Check-In');
    expect(c.textContent).toMatch(/(Today|Yesterday), \d/);                // the real day label, not a hard-coded "Today," (overnight: Yesterday)
    expect(c.querySelector('[class*="srOnly"]')!.textContent).toBe('2 h 10 min');
    expect(count(c.textContent || '', 'In Progress')).toBe(1);
    expect(c.textContent).toContain('Ends in');
    expect(c.textContent).toMatch(/Check-In sent at \d+:\d\d [AP]M/);
    expect(c.textContent).toContain('Recorded');
    expect(c.textContent).not.toContain('Need additional time?');               // Extend only in the clean-up window
    expect(host.textContent).toContain('Checked-In Team');
    const co = Array.from(c.querySelectorAll('button')).find(x => x.textContent === 'Check-Out') as HTMLButtonElement;
    await act(async () => { co.click(); }); await flush();
    expect(card(host)).toBeNull();
    expect(host.querySelector('[aria-label="Check-In or Check-Out"] [aria-pressed="true"]')!.textContent).toBe('Check-Out');
    stop();
  });

  it('the clean-up window is the facility setting (checkoutAlertMinutes), not a fixed 30', async () => {
    const a = await run(20 * 60000, 30);
    expect(card(a.host).getAttribute('data-phase')).toBe('clean');
    expect(count(card(a.host).textContent || '', 'Time to clean up')).toBe(1);
    expect(card(a.host).textContent).toContain('Need additional time?');
    a.stop();
    const b = await run(20 * 60000, 15);
    expect(card(b.host).getAttribute('data-phase')).toBe('run');
    expect(card(b.host).textContent).toContain('In Progress');
    b.stop();
    const c = await run(20 * 60000, undefined);                            // no setting, no clean-up window
    expect(card(c.host).getAttribute('data-phase')).toBe('run');
    c.stop();
    const d = await run(4 * 60000, 30);
    expect(card(d.host).getAttribute('data-phase')).toBe('last');
    d.stop();
  });

  it('reduced motion renders a static level (no waves, no loop) and no card once Check-Out is sent', async () => {
    const raf: jest.SpyInstance = jest.spyOn(window, 'requestAnimationFrame');
    const { host, stop } = await run(hour, 30);
    const lq = card(host).querySelector('[data-tone]') as HTMLElement;
    expect(lq.hasAttribute('data-still')).toBe(true);
    expect((lq.firstElementChild as HTMLElement).style.transform).toMatch(/^translate3d\(0,\s?[\d.]+%,\s?0(px)?\)$/);
    expect(raf).not.toHaveBeenCalled();
    raf.mockRestore();
    stop();
    const done = await run(hour, 30, [{ submissionId: 'x', bookingId: 'k1', kind: 'Exit', outcome: 'Recorded.' }]);
    expect(card(done.host)).toBeNull();
    done.stop();
  });
});
