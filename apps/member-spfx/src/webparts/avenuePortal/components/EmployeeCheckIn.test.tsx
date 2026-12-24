/** @jest-environment jsdom */
// Client, 24 Dec 2026: every team member does their own Check-In (late arrivals too); a conflicting or failing answer and no FSM
// on duty reach management as a message.
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import CheckInView from './CheckInView';
import { NONE_ON_DUTY, reviewAlerts } from '../../../avenue/checkin';
import { withClientName } from '../../../avenue/checklistText';
import type { IMyCheckIn } from '../../../avenue/contracts';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const hour = 3600 * 1000;
const booking = (startIn: number, endIn: number): Record<string, unknown> => ({ requestId: 'r1', space: 'Kitchen', startUtc: new Date(Date.now() + startIn).toISOString(), endUtc: new Date(Date.now() + endIn).toISOString(), status: 'Approved', cancelSent: false, cancelRequested: false, equipmentIds: [] });
const wellness = (personName: string, answers: { q: string; a: string; v?: string }[]): IMyCheckIn => ({ submissionId: `w-${personName}`, bookingId: 'r1', kind: 'Wellness', personName, outcome: 'Recorded', answers });
const lead = wellness('Ana Cook', [{ q: 'Are you wearing clean clothes?', a: 'Yes' }, { q: 'Working Team', a: 'Info', v: 'Ana Cook; Bo Kim' }]);
const entrySent: IMyCheckIn = { submissionId: 'e1', bookingId: 'r1', kind: 'Entry', outcome: 'Recorded', createdUtc: new Date().toISOString() };
const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); }); };
const click = async (el: Element | null | undefined): Promise<void> => { expect(el).toBeTruthy(); await act(async () => { (el as HTMLElement).click(); }); await flush(); };
const button = (host: HTMLElement, re: RegExp): HTMLButtonElement => Array.from(host.querySelectorAll('button')).filter(x => re.test(x.textContent || '')).pop() as HTMLButtonElement;
const teamList = (host: HTMLElement): (string | null)[] => Array.from(host.querySelectorAll('[aria-label="Checked-In Team"] li')).map(l => l.textContent);

interface IMock { history: IMyCheckIn[]; sent: Record<string, unknown>[]; messages: { messageId: string; outcome?: string }[]; posted: { id: string; subject: string; body: string; category: string }[]; failSupport: number; failCheckIn: number }
const mount = async (b: unknown, history: IMyCheckIn[], over: Partial<IMock> = {}): Promise<{ host: HTMLElement; m: IMock; stop: () => void }> => {
  const m: IMock = { history: history.slice(), sent: [], messages: [], posted: [], failSupport: 0, failCheckIn: 0, ...over };
  const src = {
    listMyRequests: async () => [b], listChecklistQuestions: async () => [], listMyCheckIns: async () => m.history.slice(),
    listMyTeam: async () => [{ id: 1, teamMemberId: 't1', personName: 'Bo Kim', role: 'Member', active: true }],
    submitCheckIn: async (input: Record<string, unknown>, _q: unknown, id: string) => {
      m.sent.push({ ...input, id });
      const session = (input.session || {}) as Record<string, string>;
      const answers = Object.keys(session).map(q => ({ q, a: 'Info', v: session[q] }));
      m.history.push({ submissionId: id, bookingId: 'r1', kind: input.kind as 'Wellness', personName: input.personName as string, createdUtc: new Date().toISOString(), answers });
      // The answer reached the list but the reply was lost.
      if (m.failCheckIn > 0) { m.failCheckIn -= 1; throw new Error('Network lost.'); }
    },
    listMySupportMessages: async () => m.messages.slice(), listSupportCategories: async () => ['Booking', 'Reservation'],
    submitSupportMessage: async (i: { subject: string; body: string; category: string }, id: string) => {
      if (m.failSupport > 0) { m.failSupport -= 1; throw new Error('down'); }
      m.posted.push({ id, subject: i.subject, body: i.body, category: i.category });
      m.messages.push({ messageId: id });
    }
  } as never;
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => { root.render(<CheckInView source={src} facility={{ facilityId: 'f', title: 'F', timeZone: 'America/New_York' }} userName="Sunrise Foods" rosterOn />); });
  await flush();
  return { host, m, stop: () => { act(() => root.unmount()); host.remove(); } };
};

const employeeToSign = async (host: HTMLElement, name: string, yes: boolean): Promise<void> => {
  await click(button(host, /^Employee Check-In$/));
  const pick = Array.from(host.querySelectorAll('[data-person-pick] label')).find(l => l.textContent === name);
  await click(pick!.querySelector('input'));
  await click(button(host, /^Start$/));
  for (let i = 0; i < 4; i++) { await click(button(host, /^Acknowledge/)); }          // Reminders first
  for (const r of Array.from(host.querySelectorAll('tbody tr'))) { await click(r.querySelectorAll('[role="radio"]')[yes ? 0 : 1]); }
  await click(button(host, /^Next$/));
  for (const r of Array.from(host.querySelectorAll('tbody tr'))) { await click(r.querySelector('button[aria-pressed]')); }
  await click(button(host, /^Next$/));
};

it('each new step starts at its top (24 Dec 2026)', async () => {
  const tops: string[] = [];
  const proto = Element.prototype as unknown as { scrollIntoView?: () => void };
  const before = proto.scrollIntoView;
  proto.scrollIntoView = function (this: Element): void { tops.push(this.getAttribute('aria-label') || ''); };
  const x = await mount(booking(-hour, hour), [lead, entrySent]);
  await employeeToSign(x.host, 'Bo Kim', true);
  expect(tops).toEqual(expect.arrayContaining(['Reminders', 'Check-In Questions', 'Wellness Check', 'Sign Here']));
  x.stop(); proto.scrollIntoView = before;
});

describe('Employee Check-In', () => {
  it('late arrival: after the lead\'s Check-In, a team member adds their own; the list turns from No Response to View Response', async () => {
    const { host, m, stop } = await mount(booking(-hour, hour), [lead, entrySent]);
    expect(teamList(host)).toEqual(['Ana CookView Response', 'Bo KimNo Response']);
    await employeeToSign(host, 'Bo Kim', true);
    await click(button(host, /^Complete Check-In$/));
    await click(button(host, /^Done$/));
    expect(m.sent).toHaveLength(1);
    expect(m.sent[0]).toMatchObject({ kind: 'Wellness', personName: 'Bo Kim', session: { 'Employee Check-In': 'Yes', 'Team Member': 'Bo Kim', 'Kitchen Check-In signed by': 'Bo Kim' } });
    expect(teamList(host)).toEqual(['Ana CookView Response', 'Bo KimView Response']);
    expect(m.posted).toEqual([]);                                                        // nothing to review, nothing sent
    stop();
  });

  it('leaving by Check-In instead of Done keeps the name as sent, so it is not asked again (24 Dec 2026)', async () => {
    const { host, stop } = await mount(booking(-hour, hour), [lead, entrySent]);
    await employeeToSign(host, 'Bo Kim', true);
    await click(button(host, /^Complete Check-In$/));
    await click(button(host, /^Check-Out$/)); await click(button(host, /^Check-In$/));
    expect(teamList(host)).toEqual(['Ana CookView Response', 'Bo KimView Response']);
    stop();
  });

  it('before the lead: the list is Pending, the lead\'s own Check-In is still offered', async () => {
    const { host, stop } = await mount(booking(10 * 60000, 2 * hour), []);
    expect(button(host, /^Employee Check-In$/)).toBeTruthy();
    expect(button(host, /^Check-In$/)).toBeTruthy();
    stop();
  });

  it('reservation just ended: still open until Check-Out, and a name already sent cannot be picked again', async () => {
    const { host, stop } = await mount(booking(-2 * hour, -60000), [lead, entrySent]);
    await click(button(host, /^Employee Check-In$/));
    const picks = Array.from(host.querySelectorAll('[data-person-pick] input')) as HTMLInputElement[];
    expect(picks.map(p => [p.parentElement!.textContent, p.disabled])).toEqual([['Ana Cook, already sent', true], ['Bo Kim', false]]);
    stop();
  });

  it('retry without duplicates: the reply is lost, Complete Check-In again sends nothing twice', async () => {
    const { host, m, stop } = await mount(booking(-hour, hour), [lead, entrySent], { failCheckIn: 1 });
    await employeeToSign(host, 'Bo Kim', true);
    await click(button(host, /^Complete Check-In$/));
    expect(host.textContent).toContain('Network lost.');
    await click(button(host, /^Complete Check-In$/));
    expect(m.sent).toHaveLength(1);
    stop();
  });

  it('a conflicting answer goes to management once; a failed message is never called sent and can be retried', async () => {
    const bo = wellness('Bo Kim', [{ q: 'Are you wearing clean clothes?', a: 'No' }, { q: 'Mental Wellness', a: 'Info', v: 'Not good' }, { q: 'Employee Check-In', a: 'Info', v: 'Yes' }]);
    const { host, m, stop } = await mount(booking(-hour, hour), [lead, entrySent, bo], { failSupport: 1 });
    expect(host.textContent).toContain('the message to management was not sent');
    expect(host.textContent).not.toContain('management for review');
    await click(button(host, /^Try Again$/));
    expect(m.posted).toHaveLength(1);
    expect(m.posted[0].category).toBe('Reservation');
    expect(m.posted[0].subject).toContain('Check-In review: Bo Kim');
    expect(m.posted[0].body).toContain('Are you wearing clean clothes?: No (the lead answered Yes)');
    expect(m.posted[0].body).toContain('Mental Wellness: Not good');
    expect(host.textContent).toContain('Sent to Flavors Culinary Hub | Hyattsville management for review.');
    stop();
    const again = await mount(booking(-hour, hour), [lead, entrySent, bo], { messages: m.messages });
    expect(again.m.posted).toEqual([]);
    again.stop();
  });

  it('none on duty alerts management, with a stable id per reservation', () => {
    const entry: IMyCheckIn = { ...entrySent, answers: [{ q: 'Food Service Manager on duty', a: 'Info', v: NONE_ON_DUTY }] };
    const a = reviewAlerts([entry], 'r1', 'Thu, Dec 24');
    expect(a.map(x => x.subject)).toEqual(['No FSM on duty, Thu, Dec 24']);
    expect(a[0].messageId).toMatch(/^[A-Za-z0-9_-]{1,80}$/);
    expect(reviewAlerts([entry], 'r1', 'Thu, Dec 24')[0].messageId).toBe(a[0].messageId);
  });

  it('the list\'s short client name is shown in full, and only when it stands alone', () => {
    expect(withClientName('accessing and working in the Flavors shared commercial kitchen.')).toBe('accessing and working in Flavors Culinary Hub | Hyattsville.');
    expect(withClientName('Ask Flavors staff. Flavors is open.')).toBe('Ask Flavors Culinary Hub | Hyattsville staff. Flavors Culinary Hub | Hyattsville is open.');
    ['Flavors Culinary Hub | Hyattsville', 'Flavors, LLC', 'FlavorsKey'].forEach(t => expect(withClientName(t)).toBe(t));
  });
});
