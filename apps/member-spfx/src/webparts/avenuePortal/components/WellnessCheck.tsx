import * as React from 'react';
import s from './Site.module.scss';
import type { Answer } from '../../../avenue/checkin';
import type { IChecklistQuestion } from '../../../avenue/contracts';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { WaveLoader } from './Loaders';
import t from './ChecklistTable.module.scss';

export interface IWellnessCheckProps {
  source: AvenueReadSource;
  facilityId: string;
  timeZone: string;
  bookingId: string;
  /** Active Wellness questions, in order. */
  questions: IChecklistQuestion[];
  /** Names from the member's team roster; the lead can still add or remove people for today. */
  roster?: string[];
  onDone: () => void;
}

type Phase = 'names' | 'cards' | 'sending' | 'done';

// Team wellness (CHK-02, Q-M6 default): the lead adds each team member and answers that person's wellness questions on
// their own phone; each person is sent as a separate Wellness submission. Answers are private to the member and Flavors.
export default function WellnessCheck(props: IWellnessCheckProps): React.ReactElement {
  const { source, questions } = props;
  const [phase, setPhase] = React.useState<Phase>('names');
  const [names, setNames] = React.useState<string[]>(props.roster || []);
  const [draft, setDraft] = React.useState<string>('');
  const [answers, setAnswers] = React.useState<Record<number, Answer>[]>([]);
  const [sent, setSent] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | undefined>();
  const [at, setAt] = React.useState<Date | undefined>();

  if (questions.length === 0) {
    return <p className={s.wlQuiet}>Flavors has not added wellness questions yet. Nothing to do here for now.</p>;
  }

  const total: number = names.length * questions.length;

  const add = (): void => {
    const n: string = draft.trim();
    if (n.length < 2 || n.length > 80) { setError('Enter a name of 2 to 80 characters.'); return; }
    if (names.some(x => x.toLowerCase() === n.toLowerCase())) { setError('That name is already on the list.'); return; }
    setNames(names.concat(n)); setDraft(''); setError(undefined);
  };

  const sendAll = (all: Record<number, Answer>[]): void => {
    setPhase('sending'); setError(undefined);
    const todo: number[] = names.map((_n, k) => k).filter(k => sent.indexOf(names[k]) < 0);
    const done: string[] = sent.slice();
    const next = (i: number): void => {
      if (i >= todo.length) { setSent(done); setAt(new Date()); setPhase('done'); return; }
      const k: number = todo[i];
      source.submitCheckIn({ facilityId: props.facilityId, bookingId: props.bookingId, kind: 'Wellness', answers: all[k], personName: names[k] }, questions, newSubmissionId('well'))
        .then(() => { done.push(names[k]); next(i + 1); })
        .catch((e: Error) => { setSent(done.slice()); setError(`${e.message} ${done.length} of ${names.length} sent; press Send again for the rest.`); setPhase('cards'); });
    };
    next(0);
  };

  if (phase === 'done') {
    return (
      <section className={s.wlDone} aria-live="polite" aria-label="Wellness recorded">
        <svg viewBox="0 0 52 52" width="64" height="64" aria-hidden="true"><circle cx="26" cy="26" r="24" /><path d="M15 27l7 7 15-16" /></svg>
        <h3>Wellness sent for {sent.length} {sent.length === 1 ? 'person' : 'people'}</h3>
        <p>Recorded at {new Intl.DateTimeFormat('en-US', { timeZone: props.timeZone, hour: 'numeric', minute: '2-digit' }).format(at || new Date())}: {sent.join(', ')}.</p>
        <button type="button" className={s.cwYes} onClick={props.onDone}>Done</button>
      </section>
    );
  }

  if (phase === 'names') {
    return (
      <section className={s.wl} aria-label="Team wellness">
        <h3>Who is working today?</h3>
        <p className={s.cwHelp}>Add each team member, then answer {questions.length} short question{questions.length === 1 ? '' : 's'} for each person.</p>
        <div className={s.wlAdd}>
          <label className={s.srOnly} htmlFor="wl-name">Team member name</label>
          <input id="wl-name" value={draft} maxLength={80} placeholder="Name" onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <button type="button" className={s.cwSkip} onClick={add}>Add</button>
        </div>
        {names.length > 0 && (
          <ul className={s.wlNames}>
            {names.map(n => <li key={n}><span>{n}</span><button type="button" aria-label={`Remove ${n}`} onClick={() => setNames(names.filter(x => x !== n))}>✕</button></li>)}
          </ul>
        )}
        {error && <p className={s.cwErr} role="alert">{error}</p>}
        <div className={s.cwActions}><button type="button" className={s.cwYes} disabled={names.length === 0} onClick={() => { setAnswers(prev => names.map((_n, k) => prev[k] || {})); setPhase('cards'); }}>Start wellness check</button></div>
      </section>
    );
  }

  // Table like the paper checklists (developer, 3 Dec): one row per question, one YES / NO column per person, all on one page.
  const allDone: boolean = names.every((_n, k) => questions.every(x => answers[k] && answers[k][x.id] !== undefined));
  const answeredCount: number = names.reduce((n, _x, k) => n + questions.filter(x => answers[k] && answers[k][x.id] !== undefined).length, 0);
  const setOne = (k: number, id: number, a: Answer): void => setAnswers(prev => names.map((_n, i) => (i === k ? { ...(prev[i] || {}), [id]: a } : { ...(prev[i] || {}) })));
  return (
    <section className={t.wrap} aria-label="Team wellness">
      <div className={t.bar}><span className={t.count} role="status">{answeredCount} of {total} answered</span><span className={t.meter} aria-hidden="true"><i style={{ transform: `scaleX(${total ? answeredCount / total : 0})` }} /></span></div>
      <table className={`${t.table} ${t.wellTable}`}>
        <thead><tr><th scope="col" className={t.cNum}>#</th><th scope="col">Question</th>{names.map(n => <th key={n} scope="col">{n}</th>)}</tr></thead>
        <tbody>
          {questions.map((x, qi) => (
            <tr key={x.id} className={t.wellRow}>
              <td className={t.num}>{qi + 1}</td>
              <td className={t.q} id={`wl-q-${x.id}`}>{x.text}</td>
              {names.map((n, k) => (
                <td key={n} className={t.ans} data-person={n}>
                  <span className={t.opts} role="radiogroup" aria-label={`${n}: ${x.text}`}>
                    {(['Yes', 'No'] as Answer[]).map(a => (
                      <label key={a} className={`${t.opt} ${a === 'No' ? t.optNo : t.optYes}`}>
                        <input type="radio" name={`wl-${k}-${x.id}`} disabled={phase === 'sending' || sent.indexOf(n) >= 0} checked={!!answers[k] && answers[k][x.id] === a} onChange={() => setOne(k, x.id, a)} />
                        <span>{a.toUpperCase()}</span>
                      </label>
                    ))}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {error && <p className={t.err} role="alert">{error}</p>}
      <div className={t.actions}>
        <button type="button" className={s.cwSkip} disabled={phase === 'sending'} onClick={() => setPhase('names')}>Change names</button>
        <button type="button" className={t.send} disabled={phase === 'sending' || !allDone} onClick={() => sendAll(answers)}>{phase === 'sending' ? <><WaveLoader />Sending…</> : error ? 'Send again' : `Send for ${names.length} ${names.length === 1 ? 'person' : 'people'}`}</button>
      </div>
      {!allDone && <p className={t.note}>Answer every question for every person to send.</p>}
    </section>
  );
}
