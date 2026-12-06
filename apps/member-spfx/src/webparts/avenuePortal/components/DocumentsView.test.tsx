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
  it('shows every state with an icon label, the completeness ring, and an expandable detail row', async () => {
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<DocumentsView source={source} timeZone="America/New_York" userEmail="m@x" />); });
    await flush();
    const text = host.textContent || '';
    ['Current', 'Expiring', 'Waiting for verification', 'Expired', 'Missing'].forEach(l => expect(text).toContain(l));
    expect(host.querySelector('[role="img"][aria-label$="required documents current"]')).not.toBeNull();
    const head = host.querySelector('button[aria-expanded]') as HTMLButtonElement;
    expect(head.getAttribute('aria-expanded')).toBe('false');
    await act(async () => { head.click(); });
    expect(head.getAttribute('aria-expanded')).toBe('true');
    act(() => root.unmount());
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
