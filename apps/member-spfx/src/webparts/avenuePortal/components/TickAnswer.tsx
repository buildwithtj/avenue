import * as React from 'react';
import type { Answer } from '../../../avenue/checkin';
import m from './ChecklistTable.module.scss';

/** The mark drawn in a chosen box: a tick for Yes / Pass, a cross for No / Fail, a dash for N/A. */
const MARK: Record<Answer, string> = { Yes: 'M3.5 9.5l3.5 3.5 7.5-8', No: 'M4.5 4.5l9 9M13.5 4.5l-9 9', 'N/A': 'M4.5 9h9' };

export interface ITickChoice { value: Answer; label: string }

/**
 * Checklist answer, YES and NO boxes (developer, 8 Dec 2026, option B): one 56px column per choice holding a 28px box. Choosing one
 * fills it and draws its mark; the others clear. Answers stay required: tapping the chosen box again does nothing. A radio group:
 * arrows move between the boxes, Space or Enter chooses. `labelled` prints each choice's name under its box (where no column head is shown).
 */
export default function TickAnswer(props: { label: string; value: Answer | undefined; choices: ITickChoice[]; onChange: (a: Answer) => void; labelled?: boolean }): React.ReactElement {
  // The box pops only after the member chooses here, never on load or when a section is reopened (nothing animates on load).
  const touched: React.MutableRefObject<boolean> = React.useRef<boolean>(false);
  const n: number = props.choices.length;
  const chosen: number = props.choices.map(c => c.value).indexOf(props.value as Answer);
  return (
    <div className={m.ticks} role="radiogroup" aria-label={props.label} data-pop={touched.current ? '1' : undefined}>
      {props.choices.map((c, x) => {
        const on: boolean = c.value === props.value;
        return (
          <button key={c.value} type="button" className={m.tickCell} role="radio" aria-checked={on} aria-label={c.label} data-v={c.value}
            tabIndex={x === (chosen < 0 ? 0 : chosen) ? 0 : -1}
            onClick={() => { if (!on) { touched.current = true; props.onChange(c.value); } }}
            onKeyDown={e => {
              const d: number = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
              if (!d) { return; }
              e.preventDefault();
              const next: Element | undefined = e.currentTarget.parentElement ? e.currentTarget.parentElement.querySelectorAll('[role="radio"]')[(x + d + n) % n] : undefined;
              if (next) { (next as HTMLElement).focus(); }
            }}>
            <span className={m.tickBox}><svg viewBox="0 0 18 18" aria-hidden="true" focusable="false"><path d={MARK[c.value]} /></svg></span>
            {props.labelled && <span className={m.tickLabel} aria-hidden="true">{c.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
