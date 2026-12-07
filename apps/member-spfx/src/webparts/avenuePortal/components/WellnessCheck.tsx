import * as React from 'react';
import s from './Site.module.scss';
import type { Answer } from '../../../avenue/checkin';
import type { IChecklistQuestion, IMyCheckIn } from '../../../avenue/contracts';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { parseQuestion } from '../../../avenue/checklistModel';
import { recordState } from '../../../avenue/checklist';
import { FACE_CHOICES, REMINDERS, REMINDERS_KEY, SIGN_KEY, SIGN_TEXT, WELCOME_TEXT, WELCOME_TITLE, WELLNESS_FACES, itemNumber } from '../../../avenue/checklistDoc';
import { WaveLoader } from './Loaders';
import t from './ChecklistTable.module.scss';

export interface IWellnessCheckProps {
  source: AvenueReadSource;
  facilityId: string;
  timeZone: string;
  bookingId: string;
  /** Active Wellness questions from the list, in order (may be none: the faces are always asked). */
  questions: IChecklistQuestion[];
  /** The Check-In Questions: section 1B of the Entry checklist, asked for each person here and not again in the Entry table. */
  checkInQuestions?: IChecklistQuestion[];
  /** Names from the member's team roster; the lead can still add or remove people for today. */
  roster?: string[];
  /** The member's own name: the first person when the roster is empty. */
  leadName?: string;
  /** Called after Complete Check-In with the names sent. */
  onDone: (sent: string[]) => void;
}

type Phase = 'welcome' | 'team' | 'questions' | 'wellness' | 'reminders' | 'sign' | 'done';
const STEPS: { phase: Phase; title: string }[] = [
  { phase: 'team', title: 'Shift Check-In' }, { phase: 'questions', title: 'Check-In Questions' }, { phase: 'wellness', title: 'Wellness Check' },
  { phase: 'reminders', title: 'Reminders' }, { phase: 'sign', title: 'Sign Here' }
];

/** Status of each team member's Wellness Check-In for one reservation, from the member's own sent items. */
export function teamStatus(history: IMyCheckIn[], bookingId: string): { name: string; status: string; tone: 'ok' | 'wait' | 'bad' }[] {
  const out: Map<string, { name: string; status: string; tone: 'ok' | 'wait' | 'bad' }> = new Map();
  history.filter(h => h.kind === 'Wellness' && h.bookingId === bookingId).forEach(h => {
    const r = recordState(h).state;
    const name: string = h.personName || 'Team member';
    out.set(name, { name, status: r === 'recorded' ? 'Recorded' : r === 'not-recorded' ? 'Not Recorded' : 'Sent', tone: r === 'recorded' ? 'ok' : r === 'not-recorded' ? 'bad' : 'wait' });
  });
  return Array.from(out.values());
}

/** "Checked-In Team": each person and their status. */
export function CheckedInTeam(props: { rows: { name: string; status: string }[] }): React.ReactElement | null {
  if (props.rows.length === 0) { return null; }
  return (
    <section className={t.block} aria-label="Checked-In Team">
      <h4 className={t.secHead}><span className={t.secName}>Checked-In Team</span></h4>
      <table className={t.table}>
        <tbody>{props.rows.map(r => <tr key={r.name}><td className={t.q}>{r.name}</td><td className={t.num} style={{ width: 120 }}>{r.status}</td></tr>)}</tbody>
      </table>
    </section>
  );
}

// Check-In, first part (client 5 Dec 2026, Part 2 §6.1, in the old Avenue screens' order): Shift Check-In (team), Check-In Questions
// (1B, per person), Wellness Check (three faces each), Reminders (acknowledge each), Sign Here, then Complete Check-In. The lead
// answers for each person on one phone (Q-M6 default); each person is sent as a separate Wellness submission. The Entry checklist follows.
export default function WellnessCheck(props: IWellnessCheckProps): React.ReactElement {
  const { source } = props;
  const qs: IChecklistQuestion[] = React.useMemo(
    () => (props.checkInQuestions || []).map((q): IChecklistQuestion => ({ ...q, kind: 'Wellness' })),
    [props.checkInQuestions]);
  const wq: IChecklistQuestion[] = props.questions;
  const [phase, setPhase] = React.useState<Phase>('welcome');
  const [names, setNames] = React.useState<string[]>(props.roster && props.roster.length ? props.roster : props.leadName ? [props.leadName] : []);
  const [draft, setDraft] = React.useState<string>('');
  const [answers, setAnswers] = React.useState<Record<number, Answer>[]>([]);
  const [faces, setFaces] = React.useState<Record<string, string>[]>([]);
  const [acks, setAcks] = React.useState<boolean[]>(REMINDERS.map(() => false));
  const [signed, setSigned] = React.useState<string>(props.leadName || '');
  const [sent, setSent] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | undefined>();

  const add = (): void => {
    const n: string = draft.trim();
    if (n.length < 2 || n.length > 80) { setError('Enter a name of 2 to 80 characters.'); return; }
    if (names.some(x => x.toLowerCase() === n.toLowerCase())) { setError('That name is already on the list.'); return; }
    setNames(names.concat(n)); setDraft(''); setError(undefined);
  };
  const go = (p: Phase): void => { setError(undefined); setPhase(p); };
  const steps = STEPS.filter(x => x.phase !== 'questions' || qs.length > 0);
  const stepAt: number = steps.map(x => x.phase).indexOf(phase);
  const next = (): void => go(steps[stepAt + 1].phase);
  const back = (): void => go(stepAt > 0 ? steps[stepAt - 1].phase : 'welcome');
  const head = (
    <>
      <span className={t.count}>Step {stepAt + 1} of {steps.length}</span>
      <h4 className={t.part}>{steps[stepAt] ? steps[stepAt].title : ''}</h4>
    </>
  );
  const nav = (ok: boolean, label: string, onNext: () => void, why: string): React.ReactElement => (
    <div className={t.end}>
      {error && <p className={t.err} role="alert">{error}</p>}
      <div className={t.actions}>
        <button type="button" className={s.cwSkip} disabled={busy} onClick={back}>Back</button>
        <button type="button" className={t.send} disabled={!ok || busy} onClick={onNext}>{busy ? <><WaveLoader />Sending…</> : label}</button>
      </div>
      {!ok && <p className={t.note}>{why}</p>}
    </div>
  );

  if (phase === 'welcome') {
    return (
      <section className={t.wrap} aria-label="Check-In">
        <h4 className={t.part}>{WELCOME_TITLE}</h4>
        <p className={t.note}>{WELCOME_TEXT}</p>
        <div className={t.actions}><button type="button" className={t.send} onClick={() => go('team')}>Check-In</button></div>
      </section>
    );
  }

  if (phase === 'done') {
    return (
      <section className={t.wrap} aria-live="polite" aria-label="Check-In complete">
        <h4 className={t.part}>Wellness Check-In Sent for {sent.length} {sent.length === 1 ? 'Person' : 'People'}</h4>
        <p className={t.note}>{sent.join(', ')}. Next, complete the Entry Checklist.</p>
        <div className={t.actions}><button type="button" className={t.send} onClick={() => props.onDone(sent)}>Continue to Entry Checklist</button></div>
      </section>
    );
  }

  if (phase === 'team') {
    return (
      <section className={t.wrap} aria-label="Shift Check-In">
        {head}
        <h5 className={t.secHead}><span className={t.secName}>Select Team Members</span></h5>
        <div className={s.wlAdd}>
          <label className={s.srOnly} htmlFor="wl-name">Team member name</label>
          <input id="wl-name" value={draft} maxLength={80} placeholder="Name" onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <button type="button" className={s.cwSkip} onClick={add}>Add New Employee</button>
        </div>
        {names.length > 0 && (
          <ul className={s.wlNames}>
            {names.map(n => <li key={n}><span>{n}</span><button type="button" aria-label={`Remove ${n}`} onClick={() => setNames(names.filter(x => x !== n))}>✕</button></li>)}
          </ul>
        )}
        <CheckedInTeam rows={names.map(n => ({ name: n, status: sent.indexOf(n) >= 0 ? 'Sent' : 'Pending' }))} />
        {nav(names.length > 0, 'Start Check-In Process', () => { setAnswers(prev => names.map((_n, k) => prev[k] || {})); setFaces(prev => names.map((_n, k) => prev[k] || {})); next(); }, 'Add at least one team member.')}
      </section>
    );
  }

  // One table per step, like the paper checklists (developer, 3 Dec): a row per question, a column per person.
  const grid = (rows: { key: string; no: string; text: React.ReactNode; critical?: boolean }[], options: { value: string; label: React.ReactNode; tone: string }[],
    get: (k: number, key: string) => string | undefined, set: (k: number, key: string, v: string) => void, aria: string): React.ReactElement => (
    <table className={`${t.table} ${t.wellTable}`} aria-label={aria}>
      <thead><tr><th scope="col" className={t.cNum}>#</th><th scope="col">Question</th>{names.map(n => <th key={n} scope="col">{n}</th>)}</tr></thead>
      <tbody>
        {rows.map(r => (
          <tr key={r.key} className={t.wellRow}>
            <td className={t.num}>{r.no}</td>
            <td className={t.q} id={`wl-q-${r.key}`}>{r.critical && <span className={t.crit}>● CRITICAL</span>}{r.text}</td>
            {names.map((n, k) => (
              <td key={n} className={t.ans} data-person={n}>
                <span className={t.opts} role="radiogroup" aria-label={`${n}: ${typeof r.text === 'string' ? r.text : r.key}`}>
                  {options.map(o => (
                    <label key={o.value} className={`${t.opt} ${o.tone}`}>
                      <input type="radio" name={`wl-${k}-${r.key}`} disabled={busy || sent.indexOf(n) >= 0} checked={get(k, r.key) === o.value} onChange={() => set(k, r.key, o.value)} />
                      {o.label}
                    </label>
                  ))}
                </span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );

  if (phase === 'questions') {
    const parsed = qs.map(parseQuestion);
    const allDone: boolean = names.every((_n, k) => qs.every(x => answers[k] && answers[k][x.id] !== undefined));
    const critNo: number = names.reduce((n, _x, k) => n + parsed.filter(p => p.critical && answers[k] && answers[k][p.id] === 'No').length, 0);
    return (
      <section className={t.wrap} aria-label="Check-In Questions">
        {head}
        {grid(qs.map((x, i) => ({ key: String(x.id), no: itemNumber(x.order) || String(i + 1), text: parsed[i].text, critical: parsed[i].critical })),
          [{ value: 'Yes', label: <span>YES</span>, tone: t.optYes }, { value: 'No', label: <span>NO</span>, tone: t.optNo }],
          (k, key) => answers[k] && answers[k][Number(key)], (k, key, v) => setAnswers(prev => names.map((_n, i) => (i === k ? { ...(prev[i] || {}), [Number(key)]: v as Answer } : { ...(prev[i] || {}) }))),
          'Check-In Questions')}
        {critNo > 0 && <p className={t.alert} role="alert"><strong>{critNo} critical item{critNo === 1 ? '' : 's'} answered NO: tell Flavors staff now. If a critical item cannot be corrected, do not proceed.</strong></p>}
        {nav(allDone, 'Next', next, 'Answer every question for every person.')}
      </section>
    );
  }

  if (phase === 'wellness') {
    // Emoji options only (4 Dec meeting): the face is the answer, no box and no text.
    const emoji = (face: string, value: string): React.ReactNode => <><span className={t.emoji} aria-hidden="true" title={value}>{face}</span><span className={t.sr}>{value}</span></>;
    const parsedW = wq.map(parseQuestion);
    const allDone: boolean = names.every((_n, k) => WELLNESS_FACES.every(f => faces[k] && faces[k][f]) && wq.every(x => answers[k] && answers[k][x.id] !== undefined));
    return (
      <section className={t.wrap} aria-label="Wellness Check">
        {head}
        {grid(WELLNESS_FACES.map((f, i) => ({ key: f, no: String(i + 1), text: f })),
          FACE_CHOICES.map(c => ({ value: c.value, label: emoji(c.face, c.value), tone: t.optFace })),
          (k, key) => faces[k] && faces[k][key], (k, key, v) => setFaces(prev => names.map((_n, i) => (i === k ? { ...(prev[i] || {}), [key]: v } : { ...(prev[i] || {}) }))),
          'Wellness Check')}
        {wq.length > 0 && grid(wq.map((x, i) => ({ key: String(x.id), no: String(WELLNESS_FACES.length + i + 1), text: parsedW[i].text, critical: parsedW[i].critical })),
          [{ value: 'Yes', label: emoji('👍', 'Yes'), tone: t.optFace }, { value: 'No', label: emoji('👎', 'No'), tone: t.optFace }],
          (k, key) => answers[k] && answers[k][Number(key)], (k, key, v) => setAnswers(prev => names.map((_n, i) => (i === k ? { ...(prev[i] || {}), [Number(key)]: v as Answer } : { ...(prev[i] || {}) }))),
          'Wellness Questions')}
        {nav(allDone, 'Next', next, 'Choose an answer for every person.')}
      </section>
    );
  }

  if (phase === 'reminders') {
    return (
      <section className={t.wrap} aria-label="Reminders">
        {head}
        <table className={t.table}>
          <colgroup><col className={t.cNum} /><col /><col className={t.cNotes} /></colgroup>
          <thead><tr><th scope="col">#</th><th scope="col">Reminder</th><th scope="col">Acknowledge</th></tr></thead>
          <tbody>
            {REMINDERS.map((r, i) => (
              <tr key={r} className={t.row}>
                <td className={t.num}>{i + 1}</td>
                <td className={t.q} id={`wl-r-${i}`}>{r}</td>
                <td className={t.ans}>
                  <label className={`${t.opt} ${t.optYes}`}>
                    <input type="checkbox" aria-labelledby={`wl-r-${i}`} checked={acks[i]} onChange={e => { const on: boolean = e.target.checked; setAcks(prev => prev.map((x, j) => (j === i ? on : x))); }} />
                    <span>Acknowledge</span>
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {nav(acks.every(Boolean), 'Next', next, 'Acknowledge every reminder.')}
      </section>
    );
  }

  // Sign Here, then Complete Check-In: one Wellness submission per person not yet sent.
  const sig: string = signed.trim();
  const sendAll = (): void => {
    if (busy) { return; }
    setBusy(true); setError(undefined);
    const todo: number[] = names.map((_n, k) => k).filter(k => sent.indexOf(names[k]) < 0);
    const done: string[] = sent.slice();
    const step = (i: number): void => {
      if (i >= todo.length) { setSent(done); setBusy(false); setPhase('done'); return; }
      const k: number = todo[i];
      const session: Record<string, string> = { ...(faces[k] || {}), [REMINDERS_KEY]: 'Yes', [SIGN_KEY]: sig };
      source.submitCheckIn({ facilityId: props.facilityId, bookingId: props.bookingId, kind: 'Wellness', answers: answers[k] || {}, personName: names[k], session }, qs.concat(wq), newSubmissionId('well'))
        .then(() => { done.push(names[k]); step(i + 1); })
        .catch((e: Error) => { setSent(done.slice()); setBusy(false); setError(`${e.message} ${done.length} of ${names.length} sent; press Complete Check-In again for the rest.`); });
    };
    step(0);
  };
  return (
    <section className={t.wrap} aria-label="Sign Here">
      {head}
      <p className={t.note}>{SIGN_TEXT}</p>
      <div className={t.grid}>
        <label className={t.cell} htmlFor="wl-sign">
          <span className={t.cellLabel}>Sign Here (type your full name):</span>
          <input id="wl-sign" type="text" value={signed} maxLength={80} aria-invalid={sig.length > 0 && sig.length < 2} onChange={e => setSigned(e.target.value)} />
        </label>
      </div>
      {nav(sig.length >= 2, 'Complete Check-In', sendAll, 'Type your full name to sign.')}
    </section>
  );
}
