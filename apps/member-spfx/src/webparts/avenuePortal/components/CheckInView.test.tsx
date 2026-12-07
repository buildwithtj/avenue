/** @jest-environment jsdom */
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import CheckInView from './CheckInView';
import ChecklistStepper from './ChecklistStepper';
import type { Answer } from '../../../avenue/checkin';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const hour = 3600 * 1000;
// Starts in 10 minutes: inside the 30-minute early window, so Check-In is open today (client 5 Dec: only a reservation that day).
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
    expect(host.textContent).toContain('Flavors can see every answer');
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

  it('shows only a reservation that day: a later one is never offered', async () => {
    const tomorrow = { ...booking, requestId: 't1', startUtc: new Date(Date.now() + 25 * hour).toISOString(), endUtc: new Date(Date.now() + 27 * hour).toISOString() };
    const { host, stop } = await mount([], [], tomorrow);
    expect(host.querySelectorAll('input[name="booking"]').length).toBe(0);
    expect(host.textContent).toContain('no reservation to check in to right now');
    stop();
    const later = await mount([], [], { ...booking, requestId: 't2', startUtc: new Date(Date.now() + 2 * hour).toISOString() });
    expect(later.host.querySelectorAll('input[name="booking"]').length).toBe(0);
    later.stop();
  });

  it('Check-In starts with the Wellness Check-In in the old order, then the Entry checklist without the 1B questions', async () => {
    const sent: Record<string, unknown>[] = [];
    const { host, stop } = await mount([], sent);
    expect(host.textContent).toContain('Welcome to Your Compliance Checklist');
    expect(host.querySelectorAll('tr[data-item]').length).toBe(0);                    // the Entry table waits for the Wellness Check-In
    const titles: string[] = [];
    const title = (): void => { titles.push((host.querySelector('h4') as HTMLElement).textContent || ''); };
    await press(host, /^Check-In$/); title();
    expect(host.textContent).toContain('Select Team Members');
    expect(host.textContent).toContain('Checked-In Team');
    expect(Array.from(host.querySelectorAll('li span')).map(x => x.textContent)).toEqual(['Ana Cook']);
    await press(host, /^Start Check-In Process$/); title();
    // Check-In Questions: section 1B (items 4-10), one YES / NO column per person. The list's wellness question moves to the Wellness Check.
    expect(host.textContent).toContain('You and all team members are wearing clean clothes and non-slip, closed-toe shoes (no open-toed shoes or Crocs).');
    const rows = Array.from(host.querySelectorAll('tbody tr'));
    expect(rows.map(r => r.querySelector('td')!.textContent)).toEqual(['4', '5', '6', '7', '8', '9', '10']);
    for (const r of rows) { await act(async () => { (r.querySelector('input[type="radio"]') as HTMLInputElement).click(); }); }
    await press(host, /^Next$/); title();
    for (const r of Array.from(host.querySelectorAll('tbody tr'))) { await act(async () => { (r.querySelector('input[type="radio"]') as HTMLInputElement).click(); }); }
    // Wellness Check: the three faces, then the list's wellness question, all answered with emoji only (4 Dec meeting).
    expect(Array.from(host.querySelectorAll('tbody tr td:nth-child(2)')).map(x => x.textContent).slice(0, 3)).toEqual(['Mental Wellness', 'Emotional Wellness', 'Physical Wellness']);
    expect(host.querySelectorAll('tbody tr').length).toBe(4);
    await press(host, /^Next$/); title();
    expect(host.textContent).toContain('Rinse food and dishes only in the rinse sink, not in the 3-compartment sink.');
    for (const c of Array.from(host.querySelectorAll('input[type="checkbox"]'))) { await act(async () => { (c as HTMLInputElement).click(); }); }
    await press(host, /^Next$/); title();
    expect(host.textContent).toContain('By completing this Kitchen Check-In, I acknowledge');
    await press(host, /^Complete Check-In$/);
    expect(titles).toEqual(['Shift Check-In', 'Check-In Questions', 'Wellness Check', 'Reminders', 'Sign Here']);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ kind: 'Wellness', personName: 'Ana Cook', bookingId: 'r1', session: { 'Mental Wellness': 'Good', 'Kitchen Check-In signed by': 'Ana Cook' } });
    await press(host, /^Continue to Entry Checklist$/);
    // The 1B questions are asked once, in the Wellness Check-In: the Entry table no longer repeats them before Send.
    expect(host.querySelectorAll('tr[data-item]').length).toBe(60);
    expect(host.textContent).not.toContain('DRESS CODE & PERSONAL READINESS');
    expect(host.textContent).toContain('0 of 60 items answered');
    stop();
  });

  it('entry already sent: Check-In Already Sent with the team, no questions', async () => {
    const { host, stop } = await mount([wellSent, { submissionId: 's1', bookingId: 'r1', kind: 'Entry', createdUtc: new Date().toISOString() }]);
    await tab(host, 'Check-In');
    expect(host.textContent).toContain('Check-In Already Sent');
    expect(host.textContent).toContain('Checked-In Team');
    expect(host.querySelector('tr[data-item]')).toBeNull();
    stop();
  });

  it('refused entry shows the questions again with the reason', async () => {
    const { host, stop } = await mount([wellSent, { submissionId: 's1', bookingId: 'r1', kind: 'Entry', outcome: 'Not recorded: booking not approved.' }]);
    await tab(host, 'Check-In');
    expect(host.textContent).not.toContain('Already Sent');
    expect(host.textContent).toContain('Not recorded: booking not approved.');
    expect(host.textContent).toContain('0 of 60 items answered');   // plain list rows are legacy: the client checklist (67 items, 1B asked in the wellness step) is shown
    stop();
  });

  it('Member Session Information: business name, date and check-in time pre-filled; no products; FSM and permit hidden without data', async () => {
    const { host, stop } = await mount([wellSent]);
    const text = host.textContent || '';
    ['MEMBER SESSION INFORMATION', 'Member Business Name:', 'Ana Cook', 'Date:', 'Check-In Time:'].forEach(t => expect(text).toContain(t));
    expect(text).not.toMatch(/Products Being Prepared|FSM On Duty|FSM Cert #|Permit #/);
    expect(host.querySelector('#sc-fsmName')).toBeNull();
    stop();
  });

  it('Check-Out is not offered before the reservation starts (here it starts in 10 minutes)', async () => {
    const { host, stop } = await mount([]);
    await tab(host, 'Check-Out');
    expect(host.textContent).toContain('Check-Out opens when this reservation starts');
    expect(host.textContent).not.toContain('SECURE & LABEL ALL FOOD ITEMS');
    stop();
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
    expect(host.textContent).toContain('SECURE & LABEL ALL FOOD ITEMS');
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
    expect(host.textContent).toContain('Check-Out Already Sent');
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
      expect(host.textContent).toContain('Need more time?');
      expect(host.textContent).toContain('SECURE & LABEL ALL FOOD ITEMS');   // the checklist stays: Extend is an alternative, not a skip
      await act(async () => { extendBtn(host)!.click(); });
      expect(asked).toEqual(['r3']);
      stop();
    });

    it('a waiting extension says so instead of offering a second one', async () => {
      const { host, stop } = await render({ ...started, extension: { requestId: 'e1', bookingId: 'r3', endUtc: started.endUtc } }, () => undefined);
      expect(extendBtn(host)).toBeUndefined();
      expect(host.textContent).toContain('You asked for more time');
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
