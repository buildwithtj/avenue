import * as React from 'react';
import s from './Site.module.scss';
import rv from './Reservation.module.scss';
import { RefIcon } from './RefUi';
import { Sheet } from './Sheet';
import { STORAGE_NOTICE, STORAGE_NOTICE_TITLE } from '../../../avenue/copy';
import { RESERVATION_GUIDELINES } from '../../../avenue/guidelines';

/** Reservation Guidelines and Unauthorized Storage, accepted before every reservation is sent (client, 24 Dec 2026).
 * `storage`: a storage request on its own shows the storage requirements instead of the reservation guidelines. */
export function GuidelinesSheet(props: { storage?: boolean; side: 'auto' | 'center'; disabled: boolean; onClose: () => void; onAgree: () => void }): React.ReactElement {
  return (
    <Sheet title={props.storage ? STORAGE_NOTICE_TITLE : 'Reservation Guidelines'} side={props.side} onClose={props.onClose}
      footer={<div className={s.row}>
        <button type="button" className={s.btn} onClick={props.onClose}>Go Back</button>
        <button type="button" className={`${s.btn} ${s.btnCitrus}`} disabled={props.disabled} onClick={props.onAgree}>I Agree</button>
      </div>}>
      {STORAGE_NOTICE.filter(b => b.heading === 'Unauthorized Storage').map(b => (
        <section key={b.heading} className={rv.unauth} data-testid="unauthorized-storage">
          <h3><RefIcon name="triangle-alert" size={20} />{b.heading}</h3>
          {b.lines.map((l, i) => <p key={i}>{l}</p>)}
        </section>
      ))}
      <div className={s.mbdGl}>
        {props.storage ? STORAGE_NOTICE.filter(b => b.heading !== 'Unauthorized Storage').map(b => (
          <section key={b.heading}>
            <h4>{b.heading}</h4>
            {b.lines.map((l, i) => <p key={i}>{l}</p>)}
            {b.bullets && <ul>{b.bullets.map((l, i) => <li key={i}>{l}</li>)}</ul>}
            {(b.after || []).map((l, i) => <p key={i}>{l}</p>)}
          </section>
        )) : RESERVATION_GUIDELINES.map(g => (
          <section key={g.heading}>
            <h4><RefIcon name={g.icon} size={16} />{g.heading}</h4>
            {g.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
          </section>
        ))}
      </div>
    </Sheet>
  );
}
