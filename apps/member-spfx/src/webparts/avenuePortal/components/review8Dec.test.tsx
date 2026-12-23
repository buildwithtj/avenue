// Client review meeting, 8 Dec 2026: hours figures share one key-figure rule; every photo upload offers Take Photo beside Choose File.
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import CheckInPhotos from './CheckInPhotos';
import { PhotoPick } from './RefUi';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readFileSync(p: string, enc: string): string } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const dir: string = require('process').cwd() + '/src/webparts/avenuePortal/components/';
const read = (f: string): string => fs.readFileSync(dir + f, 'utf8');

const mount = async (el: React.ReactElement): Promise<{ host: HTMLElement; unmount: () => void }> => {
  const host: HTMLElement = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => { root.render(el); });
  return { host, unmount: () => { act(() => root.unmount()); host.remove(); } };
};
const choose = async (input: Element, name: string): Promise<void> => {
  await act(async () => { Object.defineProperty(input, 'files', { configurable: true, value: [new File(['x'], name, { type: 'image/jpeg' })] }); input.dispatchEvent(new Event('change', { bubbles: true })); });
};

describe('8 Dec 2026 client review: key figures', () => {
  it('one shared rule: equal columns, label over value, the number never breaks, tabular numerals, 28/36 and 20/28 on a phone', () => {
    const t: string = read('_tokens.scss');
    expect(t).toMatch(/@mixin key-figure-value \{[^}]*font-size: 24px; line-height: 32px;[^}]*white-space: nowrap; font-variant-numeric: tabular-nums;/);
    expect(t).toMatch(/@mixin key-figure-value-phone \{ font-size: 20px; line-height: 28px; \}/);
    expect(t).toMatch(/@mixin key-figure-label \{[^}]*overflow-wrap: normal; word-break: normal;/);
    expect(t).toMatch(/grid-template-columns: repeat\(\$cols, minmax\(0, 1fr\)\)/);
    expect(t).toMatch(/> div \{ min-width: 0; display: grid;[^}]*justify-items: start; text-align: left; \}/);
    expect(t).toMatch(/\[data-size='phone'\] & \{ grid-template-columns: repeat\(\$phone-cols, minmax\(0, 1fr\)\); dd \{ @include key-figure-value-phone; \} \}/);
  });
  it('Make a Reservation, Home and Membership all use it', () => {
    expect(read('Reservation.module.scss')).toMatch(/^\.figs \{ @include key-figures\(4, 2\);/m);
    expect(read('Site.module.scss')).toMatch(/^\.planFigs \{ @include kf\.key-figures\(3\);/m);
    expect(read('Ref.module.scss')).toMatch(/^\.plan-facts \.module-stat-card h3 \{ @include kf\.key-figure-value;/m);
    expect(read('Ref.module.scss')).toMatch(/^\.plan-facts \.module-stat-card p \{ order: -1;/m);
    expect(read('ReservationSummary.tsx')).toMatch(/<dd>\{`\$\{Math\.round\(v \* 100\) \/ 100\} h`\}<\/dd>/);
  });
});

describe('8 Dec 2026 client review: Take Photo beside Choose File', () => {
  it('PhotoPick has a camera input and a file input, and both call the same handler', async () => {
    const onPick = jest.fn();
    const { host, unmount } = await mount(<PhotoPick id="pp" label="Menu" accept=".pdf,.jpg" onPick={onPick} />);
    const cam = host.querySelector('input[data-capture]') as HTMLInputElement;
    const file = host.querySelector('#pp') as HTMLInputElement;
    expect(cam.getAttribute('capture')).toBe('environment');
    expect(cam.getAttribute('accept')).toBe('image/*');
    expect(file.getAttribute('accept')).toBe('.pdf,.jpg');
    expect(file.hasAttribute('capture')).toBe(false);
    expect(Array.from(host.querySelectorAll('label')).map(l => l.textContent)).toEqual(['Take Photo', 'Choose File']);
    await choose(cam, 'a.jpg');
    await choose(file, 'b.jpg');
    expect(onPick).toHaveBeenCalledTimes(2);
    expect(onPick.mock.calls.map(c => (c[0] as File[])[0].name)).toEqual(['a.jpg', 'b.jpg']);
    unmount();
  });
  it('Check-In photos: Take Photo is primary, both inputs add to the same slot', async () => {
    const changes: [string, string[]][] = [];
    const { host, unmount } = await mount(<CheckInPhotos kind="Exit" required={[{ no: '74', text: 'Sinks clean' }]} photos={{}} onChange={(slot, f) => changes.push([slot, f.map(x => x.name)])} note="" onNote={() => undefined} shown={false} />);
    const row = host.querySelector('[data-photo-item="74"]')!;
    const take = row.querySelector('label') as HTMLElement;
    expect(take.textContent).toBe('Take Photo');
    expect(take.className).toMatch(/primary-button/);
    await choose(row.querySelector('input[data-capture]')!, 'cam.jpg');
    await choose(row.querySelector('#ph-74')!, 'file.jpg');
    expect(changes).toEqual([['74', ['cam.jpg']], ['74', ['file.jpg']]]);
    unmount();
  });
  it('every member photo upload offers it (Documents, Compliance, HACCP menu, Messages)', () => {
    for (const f of ['DocumentsView.tsx', 'ComplianceWizard.tsx', 'HaccpForm.tsx']) { expect(read(f)).toMatch(/<PhotoPick /); expect(read(f)).not.toMatch(/photoFirst/); }
    expect(read('SupportView.tsx')).toMatch(/accept="image\/\*" capture="environment"[^>]*onChange=\{e => \{ pick\(e\.target\.files\)/);
  });
});
