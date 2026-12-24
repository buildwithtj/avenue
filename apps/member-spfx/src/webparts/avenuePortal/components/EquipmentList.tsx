import * as React from 'react';
import e from './Equip.module.scss';
import { type BusyMap, type IDayTimeline, cookingLoad } from '../../../avenue/availability';
import { RANGE_DASH } from '../../../avenue/calendar';
import type { IResource } from '../../../avenue/contracts';
import { categoryGroups, unitAtTime, unitDayText } from '../../../avenue/ui-view';
import { EquipmentArt } from './EquipmentArt';

export interface IEquipmentListProps {
  resources: IResource[];
  busy: BusyMap;
  timeline: IDayTimeline;
  /** Device zone (displayTimeZone). */
  tz: string;
  picked: string[];
  /** The member's time, when both ends are picked. */
  startUtc?: string;
  endUtc?: string;
  onToggle: (unitId: string, button: HTMLButtonElement) => void;
  /** For a busy unit: the nearest start (minutes into the day) at which the member's length fits, if any. */
  moveTo?: (unitId: string, freeFromUtc: string) => number | undefined;
  onMove?: (startMin: number) => void;
  formatMin: (m: number) => string;
  lengthMin: number;
  /** The bookings could not be read: say so on every unit instead of claiming it is free; nothing is blocked (Flavors checks). */
  unknown?: boolean;
}

/**
 * "Requested Equipment" (1.17.17; renamed 5 Dec 2026). Each unit says in words what the member needs to decide: before a time is picked, its day
 * ("Available all day", "Busy 2:00 – 4:00 PM"); after, "Available at your time" or "Busy, available from 4:00 PM". A busy unit
 * can still be added (Book then warns, 3 Dec 2026). Free units come first in each category.
 * 9 Dec 2026: the status is a coloured word (no pill), the unlabelled 24-hour bars are gone, and the nearest time a busy piece
 * fits is offered once per category ("Move to …"), not on every unit.
 */
export function EquipmentList(props: IEquipmentListProps): React.ReactElement {
  const { busy, timeline, tz, picked, startUtc, endUtc } = props;
  const timed: boolean = !!(startUtc && endUtc);
  // Free at the picked time comes from the one shared rule (`cookingLoad`), the same count the Open calendar and Home use.
  const freeIds: string[] | undefined = !props.unknown && timed && startUtc && endUtc ? cookingLoad(props.resources, busy, startUtc, endUtc).freeIds : undefined;
  const groups = categoryGroups(props.resources).map(g => {
    const rows = g.units.map(u => {
      const at = !props.unknown && timed && startUtc && endUtc ? unitAtTime(u.resourceId, startUtc, endUtc, busy, tz) : undefined;
      const allDay: string = props.unknown ? 'Availability not checked: Flavors Culinary Hub | Hyattsville checks it' : unitDayText(u.resourceId, busy, timeline.dayStartUtc, timeline.dayEndUtc, tz);
      return { u, at, allDay, free: freeIds ? freeIds.indexOf(u.resourceId) >= 0 : allDay === 'Available all day' };
    });
    // Free first at the picked time (stable within each half); before a time is picked, the catalogue order.
    const sorted = timed ? rows.filter(r => r.free).concat(rows.filter(r => !r.free)) : rows;
    // One suggestion per category: the earliest start at which a busy piece here fits the member's length.
    const busyRows = rows.filter(r => r.at && !r.at.free);
    const alts: number[] = busyRows.map(r => (r.at && r.at.freeFromUtc && props.moveTo ? props.moveTo(r.u.resourceId, r.at.freeFromUtc) : undefined))
      .filter((m): m is number => m !== undefined).sort((a, b) => a - b);
    return { g, rows: sorted, free: rows.filter(r => r.free).length, alt: alts[0], anyBusy: busyRows.length > 0, allBusy: busyRows.length === rows.length };
  });
  return (
    <div className={e.eq} data-testid="equipment-list">
      {groups.map(({ g, rows, free, alt, anyBusy, allBusy }) => (
        <section key={g.category} className={e.group} aria-label={g.title}>
          <div className={e.groupHead}><h3>{g.title}</h3>{!props.unknown && <span data-testid="group-count">{`${free} of ${g.units.length} available${timed ? '' : ' all day'}`}</span>}</div>
          <ul className={e.rows}>
            {rows.map(({ u, at, allDay }) => {
              const on: boolean = picked.indexOf(u.resourceId) >= 0;
              // A busy piece can still be added (client, 3 Dec 2026): Book then warns and offers another time, other equipment or assistance.
              const busyNow: boolean = !!at && !at.free;
              // Client, 5 Dec 2026 (Part 2 sec. 2.4): a free piece says AVAILABLE, and REQUESTED once picked; busy times stay in words.
              const freeNow: boolean = at ? at.free : allDay === 'Available all day';
              const status: string = freeNow ? (on ? 'REQUESTED' : 'AVAILABLE') : at ? at.text : allDay;
              const tone: string | undefined = at ? (at.free ? 'ok' : 'bad') : freeNow ? 'ok' : props.unknown ? undefined : 'warn';
              const label: string = on ? `Remove ${u.title}` : busyNow ? `Add ${u.title} (${status})` : `Add ${u.title}`;
              return (
                <li key={u.resourceId} className={e.row} data-unit-row={u.resourceId} data-on={on ? '1' : undefined}>
                  <EquipmentArt unit={u} size="sm" />
                  <span className={e.text}><strong className={e.name} title={u.title}>{u.title}</strong><em className={e.status} data-tone={tone} data-testid="unit-status">{status}</em></span>
                  <button type="button" className={e.add} data-unit={u.resourceId} aria-pressed={on} aria-label={label} title={busyNow ? status : undefined}
                    onClick={ev => props.onToggle(u.resourceId, ev.currentTarget)}>{on ? '✓' : '+'}</button>
                </li>
              );
            })}
          </ul>
          {anyBusy && (alt !== undefined && props.onMove
            ? <button type="button" className={e.move} data-testid="move-to" onClick={() => props.onMove && props.onMove(alt)}>Move to {props.formatMin(alt)}{RANGE_DASH}{props.formatMin(alt + props.lengthMin)}</button>
            : allBusy ? <span className={e.none}>Not available for your length later this day. Try another day.</span> : null)}
        </section>
      ))}
    </div>
  );
}
