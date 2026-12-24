/** @jest-environment jsdom */
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import DocumentsView from './DocumentsView';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 40)); }); };
const day = (n: number): string => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const rec = (id: number, docType: string, expiry: number, verified: boolean): Record<string, unknown> => ({ submissionId: `record-${id}`, docType, issueDate: day(-300), expiryDate: day(expiry), outcome: 'Received. Flavors will verify it.', fromRecord: true, verified, recordStatus: 'Current' });
const source = {
  facilityId: 'f', listMyFlags: async () => [], getMyMembership: async () => ({ status: 'Active' }),
  listRequiredDocTypes: async () => ['County food permit', 'MD good standing', 'Liability insurance', 'Workers comp or waiver', 'Food handler card'],
  listMyDocuments: async () => [rec(1, 'County food permit', 200, true), rec(2, 'MD good standing', 10, true), rec(3, 'Liability insurance', 120, false), rec(4, 'Workers comp or waiver', -5, true)]
} as never;

describe('DocumentsView compliance states', () => {
  it('shows every state as a word, the count in words (no ring), and an expandable detail row', async () => {
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<DocumentsView source={source} timeZone="America/New_York" userEmail="m@x" />); });
    await flush();
    const text = host.textContent || '';
    ['Current', 'Expiring', 'Waiting for verification', 'Expired', 'Missing'].forEach(l => expect(text).toContain(l));
    expect(host.querySelector('[role="img"][aria-label$="required documents current"]')).toBeNull();
    expect(text).toMatch(/\d+ to send/);
    const head = host.querySelector('button[aria-expanded]') as HTMLButtonElement;
    expect(head.getAttribute('aria-expanded')).toBe('false');
    await act(async () => { head.click(); });
    expect(head.getAttribute('aria-expanded')).toBe('true');
    act(() => root.unmount());
  });
});

describe('DocumentsView status first (developer, 8 Dec 2026, option A)', () => {
  const mount = async (src: unknown): Promise<{ host: HTMLElement; unmount: () => void }> => {
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<DocumentsView source={src as never} timeZone="America/New_York" userEmail="m@x" />); });
    await flush();
    return { host, unmount: () => { act(() => root.unmount()); host.remove(); } };
  };
  const flag = (id: string, docType: string, outcome: string): Record<string, unknown> => ({ submissionId: id, docType, reason: 'Name or business differs', outcome });
  it('the ink band holds the only count, names the first missing or expired document as a link that opens and scrolls to that row; three small facts', async () => {
    const { host, unmount } = await mount(source);
    const band = host.querySelector('[data-testid="doc-band"]') as HTMLElement;
    const fig = band.querySelector('p')!.textContent!;
    expect(fig).toMatch(/^\d+ to send$/);
    // Developer, 9 Dec 2026: the band holds the only "N to send"; section heads show only "N of M sent".
    expect((host.textContent!.match(/to send/g) || []).length).toBe(1);
    expect(host.textContent).not.toMatch(/required documents current|still to send|Missing or expired/);
    expect(host.querySelector('[class*="module-count"]')).toBeNull(); // My Documents no longer repeats the count
    expect(Array.from(band.querySelectorAll('[role="listitem"] b')).map(b => b.textContent!.replace(/^\d+ /, ''))).toEqual(['current', 'waiting', 'expiring']);
    // No Upload in the band (the row's own Upload does the same, developer 9 Dec 2026): the document's name is the one link.
    expect(band.querySelectorAll('button').length).toBe(1);
    const go = band.querySelector('p:nth-child(2) button') as HTMLButtonElement;
    const first = go.textContent!;
    expect(first).not.toMatch(/^(Upload|Upload New|Fill In|Fill In Again)$/);
    await act(async () => { go.click(); });
    const head = Array.from(host.querySelectorAll('button[aria-expanded]')).find(b => b.querySelector('b')!.textContent === first) as HTMLElement;
    expect(head.getAttribute('aria-expanded')).toBe('true');
    unmount();
  });
  it('each section is one white card with "N of M sent"; rows needing a document come first; status a word and the action in the row', async () => {
    const { host, unmount } = await mount(source);
    const a = host.querySelector('[data-testid="doc-section-A"]') as HTMLElement;
    expect(a.tagName).toBe('SECTION');
    expect(a.querySelector('h2')!.textContent).toBe('Section A: Required for All Members');
    expect(a.querySelector('h2')!.parentElement!.lastElementChild!.textContent).toMatch(/^\d+ of \d+ sent$/);
    expect(a.getAttribute('data-attn')).toBe('warn'); // Option A attention: a missing document raises the card and names the count
    expect(a.querySelector('[data-testid="doc-section-A-attn"]')).toBeNull();          // 9 Dec 2026: no second "N to send" in the head
    expect(a.querySelector('h2')!.parentElement!.textContent).not.toMatch(/to send/);
    // One status per row (9 Dec 2026): a missing row says Missing once, no "Not sent yet" line beside it.
    const missing = a.querySelector('[data-state="missing"]') as HTMLElement;
    expect(missing.querySelector('button[aria-expanded]')!.textContent).toMatch(/Missing$/);
    expect(missing.querySelector('button[aria-expanded]')!.textContent).not.toContain('Not sent yet');
    const states = Array.from(a.querySelectorAll('[data-state]')).map(r => r.getAttribute('data-state'));
    const rank: Record<string, number> = { missing: 0, expired: 0, expiring: 1, waiting: 2, current: 3 };
    expect(states.map(x => rank[x!])).toEqual(states.map(x => rank[x!]).slice().sort());
    expect(states[0]).toMatch(/missing|expired/);
    for (const r of Array.from(a.querySelectorAll('[data-state]'))) { expect(Array.from(r.children).filter(c => c.tagName === 'BUTTON').map(b => b.textContent)[1]).toMatch(/^(Upload|Upload New|Fill In|Fill In Again)$/); }
    expect(host.querySelector('details[class*="sectionB"], [class*="dc-chip"], [class*="dc-ico"]')).toBeNull();
    unmount();
  });
  it('Getting Started is one line while a step is open and gone when none is; a cleared case is a history line in its row, open ones stay listed', async () => {
    const flags = [flag('f1', 'MD good standing', 'Cleared'), flag('f2', 'County food permit', '')];
    const { host, unmount } = await mount({ ...(source as object), getMyMembership: async () => ({ status: 'Onboarding' }), listMyFlags: async () => flags });
    expect(host.querySelector('[data-testid="getting-started"]')!.textContent).toBe('Still to Do: Membership Active, Plan and Payment Due Date, Compliance Documents');
    expect(host.textContent).not.toMatch(/Done|To do|Each one is listed below/);
    const cases = host.querySelector('[aria-label="Your compliance cases"]') as HTMLElement;
    expect(cases.textContent).toContain('County food permit: Name or business differs');
    expect(cases.textContent).not.toContain('MD good standing');
    const row = Array.from(host.querySelectorAll('[data-state]')).find(r => /Good Standing|MD good standing/.test(r.textContent || '')) as HTMLElement;
    expect(row.textContent).toContain('Name or business differs: Cleared');
    unmount();
    const done = await mount({ ...(source as object), getMyMembership: async () => ({ status: 'Active', planName: 'Emerging-10', collectionDay: 2 }), listMyDocuments: async () => [] , listRequiredDocTypes: async () => [] });
    expect(done.host.querySelector('[data-testid="getting-started"]')!.textContent).toBe('Still to Do: Compliance Documents');
    done.unmount();
    const all = await mount({ ...(source as object), getMyMembership: async () => ({ status: 'Active', planName: 'Emerging-10', collectionDay: 2 }), listRequiredDocTypes: async () => ['County food permit'] });
    expect(all.host.querySelector('[data-testid="getting-started"]')).toBeNull();
    expect(all.host.querySelector('[data-testid="doc-band"]')!.textContent).toMatch(/^Nothing missing/);
    all.unmount();
  });
});

describe('DocumentsView Section B for a plan that is not a mobile kitchen (developer, 9 Dec 2026)', () => {
  it('its documents are muted "Not required", never a red Missing, and add no count', async () => {
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    const src = { ...(source as object), getMyMembership: async () => ({ status: 'Active', planName: 'Emerging-10', collectionDay: 2 }), listRequiredDocTypes: async () => ['County food permit', 'Vehicle registration', 'Floor plan'] } as never;
    await act(async () => { root.render(<DocumentsView source={src} timeZone="America/New_York" userEmail="m@x" />); });
    await flush();
    const b = host.querySelector('[data-testid="doc-section-B"]') as HTMLElement;
    const words = Array.from(b.querySelectorAll('[data-state] [data-tone]'));
    expect(words.length).toBeGreaterThan(0);
    words.forEach(w => { expect(w.getAttribute('data-tone')).toBe('muted'); expect(w.textContent).toBe('Not required'); });
    expect(b.textContent).not.toMatch(/Missing|to send|of \d+ sent/);
    expect(b.getAttribute('data-attn')).toBeNull();
    expect(b.querySelector('[class*="btnCitrus"]')).toBeNull();
    act(() => root.unmount()); host.remove();
  });
});

describe('DocumentsView permit and certificate numbers (Part 2 B4)', () => {
  const setValue = async (el: Element | null, value: string): Promise<void> => {
    await act(async () => {
      const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
      el!.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    });
  };
  it('asks for the Permit Number on a permit and the Certificate Number on the FSM certificate, requires it, and sends it; shows it in My Documents', async () => {
    const sent: unknown[][] = [];
    const src = { ...(source as object), listMyDocuments: async () => [{ ...rec(1, 'County food permit', 200, true), docNumber: 'PG-123' }], submitDocument: async (...a: unknown[]) => { sent.push(a); } } as never;
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<DocumentsView source={src} timeZone="America/New_York" userEmail="m@x" />); });
    await flush();
    expect(host.textContent).toContain('Permit Number: PG-123');
    expect(host.querySelector('#avenue-doc-number')).toBeNull();
    await setValue(host.querySelector('#avenue-doc-type'), 'Food safety manager');
    expect(host.querySelector('label[for="avenue-doc-number"]')!.textContent).toBe('Certificate Number');
    await setValue(host.querySelector('#avenue-doc-type'), 'County food permit');
    expect(host.querySelector('label[for="avenue-doc-number"]')!.textContent).toBe('Permit Number');
    await setValue(host.querySelector('#avenue-doc-issue'), day(-10));
    await setValue(host.querySelector('#avenue-doc-expiry'), day(300));
    const file = new File(['x'], 'permit.pdf', { type: 'application/pdf' });
    await act(async () => { const inp = host.querySelector('#avenue-doc-file') as HTMLInputElement; Object.defineProperty(inp, 'files', { value: [file] }); inp.dispatchEvent(new Event('change', { bubbles: true })); });
    const form = host.querySelector('form[aria-label="Send a document"]') as HTMLFormElement;
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await flush(); // Fluent's MessageBar shows its text after a short delay (DelayedRender)
    expect(sent.length).toBe(0);
    expect(host.textContent).toContain('Enter the Permit Number.');
    await setValue(host.querySelector('#avenue-doc-number'), 'PG-999');
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await flush();
    expect(sent.length).toBe(1);
    expect(sent[0][3]).toBe('PG-999');
    act(() => root.unmount());
  });
});

describe('DocumentsView 20 Dec 2026 portal test fixes', () => {
  const setValue = async (el: Element | null, value: string): Promise<void> => {
    await act(async () => {
      const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
      el!.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    });
  };
  const mount = async (src: unknown): Promise<{ host: HTMLElement; unmount: () => void }> => {
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<DocumentsView source={src as never} timeZone="America/New_York" userEmail="m@x" />); });
    await flush();
    return { host, unmount: () => { act(() => root.unmount()); host.remove(); } };
  };
  it('#15 an error goes as soon as its field is fixed', async () => {
    const { host, unmount } = await mount(source);
    await setValue(host.querySelector('#avenue-doc-type'), 'County food permit');
    const form = host.querySelector('form[aria-label="Send a document"]') as HTMLFormElement;
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await flush();
    expect(host.textContent).toContain('Enter the Permit Number.');
    await setValue(host.querySelector('#avenue-doc-number'), 'PG-1');
    await flush();
    expect(host.textContent).not.toContain('Enter the Permit Number.');
    unmount();
  });
  it('#16 a cleared case never shows on a missing document', async () => {
    const flags = [{ submissionId: 'f9', docType: 'Food handler card', reason: 'Name or business differs', outcome: 'Cleared' }];
    const { host, unmount } = await mount({ ...(source as object), listMyFlags: async () => flags });
    const row = Array.from(host.querySelectorAll('[data-state="missing"]')).find(r => /Food handler card/.test(r.textContent || '')) as HTMLElement;
    expect(row).toBeTruthy();
    expect(row.textContent).not.toContain('Name or business differs');
    unmount();
  });
  it('#17 the type list starts with the required documents by name, then the checklist, without the four generic types; US spelling', async () => {
    const { host, unmount } = await mount(source);
    const opts = Array.from(host.querySelectorAll('#avenue-doc-type option')).map(o => (o as HTMLOptionElement).value).filter(Boolean);
    expect(opts.slice(0, 5)).toEqual(['County food permit', 'MD good standing', 'Liability insurance', 'Workers comp or waiver', 'Food handler card']);
    ['Permit', 'Licence', 'Insurance', 'Certification'].forEach(t => expect(opts).not.toContain(t));
    expect(new Set(opts).size).toBe(opts.length);
    expect(opts).toContain('Government ID front');
    expect(host.textContent).not.toMatch(/licence/i);
    unmount();
  });
});
