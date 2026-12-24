import { eventNotes } from '../avenue/events';
import { readNotes } from './notes';

describe('request notes', () => {
  it('reads what the member form writes: facts, amounts that add up, the rest as text', () => {
    const n = readNotes(eventNotes({ pkg: 'Simplicity', extraHours: 2, start: '10:00 AM EST', decor: 'Balloons', picks: [], equipment: ['Gas Stove #1'], notes: 'Quiet music', accepted: 'Guidelines accepted.' }));
    expect(n.facts.map(f => f[0])).toEqual(['Start', 'Hours', 'Decor request', 'Kitchen equipment', 'Member notes']);
    const sum: number = n.bill.reduce((a, b) => a + Number(b[1].replace(/[$,]/g, '')), 0); expect(sum).toBe(Number(n.total.replace(/[$,]/g, ''))); expect(n.bill[1][0]).toContain('Additional Hours (2 x');
    expect(n.deposit).toMatch(/^\$/); expect(n.text).toEqual(['Reserves the entire facility.', 'Guidelines accepted.']);
  });
  it('keeps a line it cannot read', () => { expect(readNotes('Total: to be confirmed\nBirthday').facts).toEqual([['Total', 'to be confirmed']]); expect(readNotes('Birthday').text).toEqual(['Birthday']); expect(readNotes(null).text).toEqual([]); });
});
