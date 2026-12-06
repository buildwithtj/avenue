import * as React from 'react';
import e from './Equip.module.scss';
import { type BusyMap, type IDayTimeline, cookingLoad } from '../../../avenue/availability';
import type { IResource } from '../../../avenue/contracts';
import { categoryGroups, clockRange, unitAtTime, unitDayText } from '../../../avenue/ui-view';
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
  startMin?: number;
  endMin?: number;
  /** Wide screens show the 24-hour bars under one shared scale; mid and phone show the words only. */
  bars: boolean;
  onToggle: (unitId: string, button: HTMLButtonElement) => void;
  /** For a busy unit: the nearest start (minutes into the day) at which the member's length fits, if any. */
  moveTo?: (unitId: string, freeFromUtc: string) => number | undefined;
  onMove?: (startMin: number) => void;
  formatMin: (m: number) => string;
  lengthMin: number;
  /** The bookings could not be read: say so on every unit instead of claiming it is free; nothing is blocked (Flavors checks). */
  unknown?: boolean;
}

const TICKS: string[] = ['12a', '3a', '6a', '9a', '12p', '3p', '6p', '9p'];

/**
 * "Requested Equipment" (1.17.17; renamed 5 Dec 2026). Each unit says in words what the member needs to decide: before a time is picked, its day
 * ("Free all day", "Busy 2:00 – 4:00 PM"); after, "Free at your time" or "Busy · free from 4:00 PM". A busy unit
 * can still be added (Book then warns, 3 Dec 2026) and offers the nearest time it fits. Free units come first in each category.
 */
export function EquipmentList(props: IEquipmentListProps): React.ReactElement {
  const { busy, timeline, tz, picked, startUtc, endUtc, startMin, endMin } = props;
  const timed: boolean = !!(startUtc && endUtc);
  const total: number = timeline.totalMinutes || 1440;
  const pct = (m: number): number => Math.max(0, Math.min(100, (m / total) * 100));
  const dayStart: number = Date.parse(timeline.dayStartUtc);
  // Free at the picked time comes from the one shared rule (`cookingLoad`), the same count the Open calendar and Home use.
  const freeIds: string[] | undefined = !props.unknown && timed && startUtc && endUtc ? cookingLoad(props.resources, busy, startUtc, endUtc).freeIds : undefined;
  const groups = categoryGroups(props.resources).map(g => {
    const rows = g.units.map(u => {
      const at = !props.unknown && timed && startUtc && endUtc ? unitAtTime(u.resourceId, startUtc, endUtc, busy, tz) : undefined;
      const allDay: string = props.unknown ? 'Availability not checked: Flavors checks it' : unitDayText(u.resourceId, busy, timeline.dayStartUtc, timeline.dayEndUtc, tz);
      return { u, at, allDay, free: freeIds ? freeIds.indexOf(u.resourceId) >= 0 : allDay === 'Free all day' };
    });
    // Free first at the picked time (stable within each half); before a time is picked, the catalogue order.
    const sorted = timed ? rows.filter(r => r.free).concat(rows.filter(r => !r.free)) : rows;
    return { g, rows: sorted, free: rows.filter(r => r.free).length };
  });
  return (
    <div className={e.eq} data-testid="equipment-list">
      {props.bars && !props.unknown && (
        <div className={e.head}>
          <ul className={e.legend}><li><i className={e.keyBusy} aria-hidden="true" />Reserved by others</li>{timed && <li><i className={e.keyMine} aria-hidden="true" />Your time</li>}</ul>
          <ol className={e.scale} aria-label="24-hour scale, every 3 hours">{TICKS.map((t, i) => <li key={t} style={{ left: `${(i * 180 / 1440) * 100}%` }}>{t}</li>)}</ol>
        </div>
      )}
      {groups.map(({ g, rows, free }) => (
        <section key={g.category} className={e.group} aria-label={g.title}>
          <div className={e.groupHead}><h3>{g.title}</h3>{!props.unknown && <span data-testid="group-count">{`${free} of ${g.units.length} available${timed ? '' : ' all day'}`}</span>}</div>
          <ul className={e.rows}>
            {rows.map(({ u, at, allDay }) => {
              const on: boolean = picked.indexOf(u.resourceId) >= 0;
              // A busy piece can still be added (client, 3 Dec 2026): Book then warns and offers another time, other equipment or assistance.
              const busyNow: boolean = !!at && !at.free;
              // Client, 5 Dec 2026 (Part 2 sec. 2.4): a free piece says AVAILABLE, and REQUESTED once picked; busy times stay in words.
              const freeNow: boolean = at ? at.free : allDay === 'Free all day';
              const status: string = freeNow ? (on ? 'REQUESTED' : 'AVAILABLE') : at ? at.text : allDay;
              const tone: string | undefined = at ? (at.free ? 'ok' : 'bad') : freeNow ? 'ok' : undefined;
              const alt: number | undefined = at && !at.free && at.freeFromUtc && props.moveTo ? props.moveTo(u.resourceId, at.freeFromUtc) : undefined;
              const row = timeline.rows.filter(r => r.unitId === u.resourceId)[0];
              const label: string = on ? `Remove ${u.title}` : busyNow ? `Add ${u.title} (${status})` : `Add ${u.title}`;
              return (
                <li key={u.resourceId} className={e.row} data-unit-row={u.resourceId} data-on={on ? '1' : undefined}>
                  <EquipmentArt unit={u} size="sm" />
                  <span className={e.text}><strong className={e.name} title={u.title}>{u.title}</strong><em className={e.status} data-tone={tone} data-testid="unit-status">{status}</em></span>
                  <button type="button" className={e.add} data-unit={u.resourceId} aria-pressed={on} aria-label={label} title={busyNow ? status : undefined}
                    onClick={ev => props.onToggle(u.resourceId, ev.currentTarget)}>{on ? '✓' : '+'}</button>
                  {at && !at.free && (alt !== undefined && props.onMove
                    ? <button type="button" className={e.move} onClick={() => props.onMove && props.onMove(alt)}>Move to {props.formatMin(alt)} – {props.formatMin(alt + props.lengthMin)}</button>
                    : <span className={e.none}>Not free for your length later this day. Try another day.</span>)}
                  {props.bars && !props.unknown && (
                    <span className={e.bar} role="img" aria-label={`${u.title}, ${allDay.toLowerCase()}`}>
                      {(row ? row.segments : []).map((sgm, i) => {
                        const txt: string = `Reserved ${clockRange(dayStart + sgm.startMin * 60000, dayStart + sgm.endMin * 60000, tz)}`;
                        return <i key={i} className={e.seg} title={txt} style={{ left: `${pct(sgm.startMin)}%`, width: `${pct(sgm.endMin) - pct(sgm.startMin)}%` }} />;
                      })}
                      {timed && startMin !== undefined && endMin !== undefined && <i className={e.mine} title="Your time" style={{ left: `${pct(startMin)}%`, width: `${pct(endMin) - pct(startMin)}%` }} />}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
