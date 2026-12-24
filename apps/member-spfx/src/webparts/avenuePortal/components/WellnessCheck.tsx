import * as React from 'react';
import s from './Site.module.scss';
import { keepFocus } from './Sheet';
import { type Answer, EMPLOYEE_KEY, PERSON_KEY, TEAM_KEY } from '../../../avenue/checkin';
import type { IChecklistQuestion, IMyCheckIn } from '../../../avenue/contracts';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { parseQuestion, type IStructuredState } from '../../../avenue/checklistModel';
import { checkInSet } from '../../../avenue/checklistFlow';
import type { Photo } from './CheckInPhotos';
import SectionChecklist from './SectionChecklist';
import { RefIcon } from './RefUi';
import TickAnswer from './TickAnswer';
import { REMINDERS_KEY, SIGN_KEY } from '../../../avenue/checklistDoc';
import { checklistText, withClientName as full } from '../../../avenue/checklistText';
import { WaveLoader } from './Loaders';
import t from './ChecklistTable.module.scss';

export interface IWellnessCheckProps {
  source: AvenueReadSource;
  facilityId: string;
  timeZone: string;
  bookingId: string;
  /** Active Wellness questions from the list, in order (may be none: the faces are always asked). */
  questions: IChecklistQuestion[];
  /** The Entry rows (list or bundled): the critical Part 1 and 2 items follow the faces here (developer, 7 Dec 2026, the client's screenshots). Left out: no critical step. */
  entryRows?: IChecklistQuestion[];
  /** Session facts and records for the critical step, and the Entry send (one submission, after the Wellness items). */
  entry?: {
    facts: { label: string; value: string }[];
    fromData?: { permitNo?: string; fsms?: { name: string; certNo: string }[]; fsmError?: boolean; teamOn?: boolean };
    send: (st: IStructuredState, photos: Record<string, Photo[]>, questions: IChecklistQuestion[], names: string[]) => Promise<void>;
  };
  /** Names from the member's team roster (My Team, entered at onboarding): the choices for today, all ticked to start. */
  roster?: string[];
  /** The roster module is on (My Team exists): an empty roster says where to add people. */
  rosterOn?: boolean;
  /** The roster could not be read: say so; the member and Add New Employee still work. */
  rosterError?: boolean;
  /** The member's own name: the first person when the roster is empty. */
  leadName?: string;
  /** Employee Check-In (client 24 Dec 2026): one team member picks their name and does Reminders, questions, Wellness and sign. */
  employee?: boolean;
  /** Names already sent for this reservation (they cannot check in twice). */
  responded?: string[];
  /** Employee Check-In: leave without sending. */
  onCancel?: () => void;
  /** Employee Check-In: the names, as soon as they are sent (the page may be left without pressing Done). */
  onSent?: (sent: string[]) => void;
  /** Called after Complete Check-In with the names sent. */
  onDone: (sent: string[]) => void;
}

type Phase = 'welcome' | 'team' | 'questions' | 'wellness' | 'critical' | 'reminders' | 'sign' | 'done';
const STEPS: { phase: Phase; title: string }[] = [
  { phase: 'reminders', title: 'Reminders' }, { phase: 'team', title: 'Shift Check-In' }, { phase: 'questions', title: 'Check-In Questions' }, { phase: 'wellness', title: 'Wellness Check' },
  { phase: 'critical', title: 'Critical Items' }, { phase: 'sign', title: 'Sign Here' }
];

export type TeamStatus = 'Pending' | 'No Response' | 'View Response';

/** A sent person's answers, read-only (the member's own item). */
export function ResponsePanel(props: { name: string; rows?: { q: string; a: string; v?: string }[]; failed?: boolean; onClose: () => void }): React.ReactElement {
  return (
    <section className={t.block} aria-label={`Response, ${props.name}`}>
      <h4 className={t.secHead}><span className={t.secName}>{props.name}</span></h4>
      {!props.rows && !props.failed ? <p className={t.note} role="status"><WaveLoader />Loading…</p> : props.failed || !props.rows || props.rows.length === 0 ? <p className={t.note}>No response was found.</p> : (
        <table className={t.table}><tbody>{props.rows.map((r, i) => <tr key={i}><td className={t.q}>{full(r.q)}</td><td className={t.num}>{r.v || r.a}</td></tr>)}</tbody></table>
      )}
      <div className={t.actions}><button type="button" className={s.cwSkip} onClick={props.onClose}>Close</button></div>
    </section>
  );
}

/** Status of each team member's Wellness Check-In for one reservation, from the member's own sent items: a sent item is View Response. */
export function teamStatus(history: IMyCheckIn[], bookingId: string): { name: string; status: TeamStatus }[] {
  const out: Map<string, { name: string; status: TeamStatus }> = new Map();
  history.filter(h => h.kind === 'Wellness' && h.bookingId === bookingId).forEach(h => {
    const name: string = h.personName || 'Team member';
    out.set(name, { name, status: 'View Response' });
  });
  return Array.from(out.values());
}

/** "Checked-In Team": each person and their status: Pending, No Response, or a View Response button (read-only answers). Flat rows split by the hairline. */
export function CheckedInTeam(props: { rows: { name: string; status: TeamStatus }[]; onView?: (name: string) => void }): React.ReactElement | null {
  if (props.rows.length === 0) { return null; }
  return (
    <section className={t.team} aria-label="Checked-In Team">
      <h4 className={t.teamHead}>Checked-In Team</h4>
      <ul className={t.teamList}>{props.rows.map(r => (
        <li key={r.name}><span className={t.teamName}>{r.name}</span>
          {r.status === 'View Response' ? <button type="button" className={t.link} aria-label={`View Response, ${r.name}`} onClick={() => { if (props.onView) { props.onView(r.name); } }}>View Response</button> : <span className={t.teamStatus}>{r.status}</span>}
        </li>))}
      </ul>
    </section>
  );
}

/** Three faces (or two thumbs): 44px buttons with aria-pressed. The chosen one is full size and opacity, the others settle to .9 and .45, and one ring travels between them. */
function Faces(props: { label: string; options: { value: string; face: string }[]; value?: string; disabled?: boolean; onPick: (v: string) => void }): React.ReactElement {
  const at: number = props.options.findIndex(o => o.value === props.value);
  return (
    <span className={t.faces} role="group" aria-label={props.label} data-chosen={at >= 0 ? '1' : undefined} style={{ ['--i' as string]: Math.max(0, at) } as React.CSSProperties}>
      <span className={t.faceRing} aria-hidden="true" />
      {props.options.map(o => (
        <button key={o.value} type="button" className={t.face} aria-pressed={o.value === props.value} aria-label={o.value} title={o.value} disabled={props.disabled} onClick={() => props.onPick(o.value)}>
          <span aria-hidden="true">{o.face}</span>
        </button>
      ))}
    </span>
  );
}

// Check-In (client 5 Dec 2026, Part 2 §6.1; Reminders first for everyone, client 24 Dec 2026): Reminders (acknowledge each), Shift
// Check-In (team), the lead's own Check-In Questions and Wellness Check, the critical items, Sign Here, then Complete Check-In. Every
// other team member does their own Employee Check-In (client 24 Dec 2026): Reminders, Check-In Questions, Wellness Check, Sign Here.
export default function WellnessCheck(props: IWellnessCheckProps): React.ReactElement {
  const { source } = props;
  // The client's five Check-In Questions (7 Dec 2026), under stable ids; sent as the Wellness answers.
  // Everything below comes from the Entry rows of AvenueChecklistQuestions (checkInSet, with the bundled texts only as fallback).
  const tx = checklistText();
  const WELLNESS_FACES: string[] = tx.faceNames;
  const FACE_CHOICES = tx.faces;
  const set = React.useMemo(() => checkInSet(props.entryRows || []), [props.entryRows]);
  const qs: IChecklistQuestion[] = set.questions;
  const wq: IChecklistQuestion[] = props.questions;
  const entryAll: IChecklistQuestion[] = props.entry && props.entryRows ? set.sent : [];
  const entryShown: IChecklistQuestion[] = props.entry && props.entryRows ? set.shown : [];
  const REMINDER_LIST: string[] = set.reminders.map(r => r.text);
  const [phase, setPhase] = React.useState<Phase>('welcome');
  React.useEffect(() => { if (phase !== 'welcome') { keepFocus(); } }, [phase]);   // the pressed button may not be on the next step
  const [names, setNames] = React.useState<string[]>(props.employee ? [] : props.roster && props.roster.length ? props.roster : props.leadName ? [props.leadName] : []);
  const [leadPick, setLeadPick] = React.useState<string | undefined>();
  const [person, setPerson] = React.useState<string>('');
  const [draft, setDraft] = React.useState<string>('');
  // Developer, 8 Dec 2026: team members are chosen from the roster (plus the member), not typed; Add New Employee is the secondary path.
  const [extra, setExtra] = React.useState<string[]>([]);
  const [adding, setAdding] = React.useState<boolean>(false);
  const options: string[] = (props.leadName ? [props.leadName] : []).concat(props.roster || [], extra)
    .filter((n, i, all) => all.findIndex(x => x.toLowerCase() === n.toLowerCase()) === i);
  const roster: string[] = props.roster || [];
  const lead: string = leadPick || (props.leadName && roster.indexOf(props.leadName) >= 0 ? props.leadName : roster[0] || props.leadName || names[0] || '');
  // Who answers on this screen: the picked employee, or the lead.
  const people: string[] = props.employee ? [person] : [lead];
  const team: string[] = options.filter(n => names.indexOf(n) >= 0 || (names.length > 0 && n === lead));
  const has = (n: string): boolean => (props.responded || []).indexOf(n) >= 0;
  const ids: React.MutableRefObject<Record<string, string>> = React.useRef<Record<string, string>>({});
  const [answers, setAnswers] = React.useState<Record<number, Answer>[]>([]);
  const [faces, setFaces] = React.useState<Record<string, string>[]>([]);
  const [acks, setAcks] = React.useState<boolean[]>(REMINDER_LIST.map(() => false));
  const [ri, setRi] = React.useState<number>(0);
  // Health answers belong to one person: another name on this screen starts with nothing ticked (and an employee reads the reminders themselves).
  const answering: React.MutableRefObject<string> = React.useRef<string>(people[0]);
  React.useEffect(() => {
    if (answering.current === people[0]) { return; }
    answering.current = people[0];
    setAnswers([]); setFaces([]);
    if (props.employee) { setAcks(REMINDER_LIST.map(() => false)); setRi(0); }
  }, [people[0]]);
  const [draftEntry, setDraftEntry] = React.useState<{ st: IStructuredState; photos: Record<string, Photo[]> } | undefined>();
  const [signed, setSigned] = React.useState<string>(props.leadName || '');
  const [sent, setSent] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | undefined>();
  const [viewing, setViewing] = React.useState<{ name: string; rows?: { q: string; a: string; v?: string }[]; failed?: boolean } | undefined>();
  const view = (name: string): void => {
    setViewing({ name });
    Promise.resolve().then(() => source.listMyCheckIns()).then(all => {
      const mine: IMyCheckIn | undefined = all.filter(h => h.kind === 'Wellness' && h.bookingId === props.bookingId && h.personName === name)[0];
      setViewing({ name, rows: mine && mine.answers ? mine.answers : [], failed: !mine });
    }).catch(() => setViewing({ name, failed: true }));
  };
  const teamRows = (done: boolean): { name: string; status: TeamStatus }[] => team.map(n => ({ name: n, status: sent.indexOf(n) >= 0 || has(n) ? 'View Response' : done ? 'No Response' : 'Pending' }));
  const responsePanel: React.ReactElement | null = viewing ? <ResponsePanel {...viewing} onClose={() => setViewing(undefined)} /> : null;

  const add = (): void => {
    const n: string = draft.trim();
    if (n.length < 2 || n.length > 80) { setError('Enter a name of 2 to 80 characters.'); return; }
    if (options.some(x => x.toLowerCase() === n.toLowerCase())) { setError('That name is already on the list.'); return; }
    setExtra(extra.concat(n)); if (props.employee) { setPerson(n); setSigned(n); } else { setNames(names.concat(n)); } setDraft(''); setAdding(false); setError(undefined);
  };
  const go = (p: Phase): void => { setError(undefined); setPhase(p); };
  // A new step starts at its top: a long step (Critical Items) otherwise leaves the reader at the footer of the next, shorter one.
  const headRef = React.useRef<HTMLSpanElement>(null);
  const shown = React.useRef<Phase>(phase);
  React.useEffect(() => {
    if (shown.current === phase) { return; }
    shown.current = phase;
    const box: Element | null = headRef.current && headRef.current.closest('section');
    if (box && box.scrollIntoView) { box.scrollIntoView({ behavior: 'auto', block: 'start' }); }
  }, [phase]);
  const steps = STEPS.filter(x => (x.phase !== 'critical' || entryShown.length > 0) && !(props.employee && (x.phase === 'team' || x.phase === 'critical')));
  const stepAt: number = steps.map(x => x.phase).indexOf(phase);
  const next = (): void => go(steps[stepAt + 1].phase);
  const back = (): void => go(stepAt > 0 ? steps[stepAt - 1].phase : 'welcome');
  const head = (
    <>
      <span ref={headRef} className={t.count}>Step {stepAt + 1} of {steps.length}</span>
      <h4 className={t.part}>{steps[stepAt] ? steps[stepAt].title : ''}</h4>
    </>
  );
  const nav = (ok: boolean, label: string, onNext: () => void, why: string): React.ReactElement => (
    <div className={t.end}>
      {error && <p className={t.err} role="alert">{error}</p>}
      <div className={t.nav}>
        <button type="button" className={t.back} disabled={busy} onClick={back}>Back</button>
        <button type="button" className={t.send} disabled={!ok || busy} onClick={onNext}>{busy ? <><WaveLoader />Sending…</> : label}</button>
      </div>
      {!ok && <p className={t.note} role="status">{why}</p>}
    </div>
  );

  const addName: React.ReactElement = adding ? (
      <div className={s.wlAdd}>
        <label className={s.srOnly} htmlFor="wl-name">New employee name</label>
        <input id="wl-name" value={draft} maxLength={80} placeholder="Name" autoFocus onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button type="button" className={s.cwSkip} onClick={add}>Add</button>
      </div>
    ) : <div><button type="button" className={s.cwSkip} onClick={() => setAdding(true)}>Add New Employee</button></div>;

  if (phase === 'welcome' && props.employee) {
    return (
      <section className={t.wrap} aria-label="Employee Check-In">
        <h4 className={t.part} id="wl-who">Employee Check-In: Choose Your Name</h4>
        {props.rosterError && <p className={t.err} role="alert">We could not load your team.</p>}
        <fieldset className={t.declareFields} aria-labelledby="wl-who" data-person-pick="">
          {options.map(n => (
            <label key={n} className={t.toggle}>
              <input type="radio" name="wl-person" checked={person === n} disabled={has(n)} onChange={() => { setPerson(n); setSigned(n); }} />
              <span>{has(n) ? `${n}, already sent` : n}</span>
            </label>
          ))}
        </fieldset>
        {addName}
        <div className={t.end}>
          {error && <p className={t.err} role="alert">{error}</p>}
          <div className={t.nav}>
            <button type="button" className={t.back} onClick={props.onCancel}>Back</button>
            <button type="button" className={t.send} disabled={!person} onClick={() => go('reminders')}>Start</button>
          </div>
          {!person && <p className={t.note} role="status">Choose your name.</p>}
        </div>
      </section>
    );
  }

  if (phase === 'welcome') {
    return (
      <section className={t.wrap} aria-label="Check-In">
        <div className={t.welcomeTop}><h2 className={t.welcomeHead}>{full(tx.welcomeTitle)}</h2><p className={t.welcomeIntro}>{full(tx.welcomeText)}</p></div>
        <button type="button" className={`${t.send} ${t.welcomeGo}`} onClick={() => go('reminders')}>Check-In</button>
      </section>
    );
  }

  if (phase === 'done') {
    return (
      <section className={t.wrap} aria-live="polite" aria-label="Check-In complete">
        <h4 className={t.part}>Wellness Check-In Sent for {sent.length} {sent.length === 1 ? 'Person' : 'People'}</h4>
        <p className={t.note}>{sent.join(', ')}.</p>
        {!props.employee && <><CheckedInTeam rows={teamRows(true)} onView={view} />{responsePanel}</>}
        <div className={t.nav}><span /><button type="button" className={t.send} onClick={() => props.onDone(sent)}>{props.employee ? 'Done' : 'Complete Check-In'}</button></div>
      </section>
    );
  }

  if (phase === 'team') {
    return (
      <section className={t.wrap} aria-label="Shift Check-In">
        {head}
        <h5 className={t.secHead} id="wl-pick"><span className={t.secName}>Select Team Members</span></h5>
        {options.length > 0 && (
          <div className={t.grid}>
            <label className={t.cell} htmlFor="wl-lead"><span className={t.cellLabel}>Your Name (Lead):</span>
              <select id="wl-lead" value={lead} onChange={e => { setLeadPick(e.target.value); setSigned(e.target.value); }}>{options.map(n => <option key={n} value={n}>{n}</option>)}</select>
            </label>
          </div>
        )}
        {props.rosterError && <p className={t.err} role="alert">We could not load your team.</p>}
        {!props.rosterError && props.rosterOn && (props.roster || []).length === 0 && <p className={t.note}>No team members on file. Add them in My Team.</p>}
        {options.length > 0 && (
          <fieldset className={t.declareFields} aria-labelledby="wl-pick" data-team-pick="">
            {options.map(n => (
              <label key={n} className={t.toggle}>
                <input type="checkbox" checked={names.indexOf(n) >= 0} disabled={sent.indexOf(n) >= 0}
                  onChange={e => setNames(e.target.checked ? options.filter(o => o === n || names.indexOf(o) >= 0) : names.filter(x => x !== n))} />
                <span>{n}</span>
              </label>
            ))}
          </fieldset>
        )}
        {addName}
        <CheckedInTeam rows={teamRows(false)} onView={view} />
        {responsePanel}
        {nav(names.length > 0, 'Start Check-In Process', () => { if (props.leadName && signed === props.leadName) { setSigned(lead); } next(); }, 'Choose at least one team member.')}
      </section>
    );
  }

  // One table per step: a row per question, a column per person; each answer is a 44px control (YES / NO tick boxes, faces for Wellness).
  const locked = (n: string): boolean => busy || sent.indexOf(n) >= 0;
  const grid = (rows: { key: string; no: string; text: React.ReactNode; critical?: boolean }[], control: (k: number, n: string, key: string, label: string) => React.ReactElement, aria: string): React.ReactElement => (
    <table className={`${t.table} ${t.wellTable}`} aria-label={aria}>
      <thead><tr><th scope="col" className={t.cNum}>#</th><th scope="col">Question</th>{people.map(n => <th key={n} scope="col">{n}</th>)}</tr></thead>
      <tbody>
        {rows.map(r => (
          <tr key={r.key} className={t.wellRow}>
            <td className={t.num}>{r.no}</td>
            <td className={t.q} id={`wl-q-${r.key}`}>{r.critical && <span className={t.crit}><RefIcon name="triangle-alert" size={16} /><span className={t.sr}>Critical. </span></span>}{r.text}</td>
            {people.map((n, k) => <td key={n} className={t.ans} data-person={n}>{control(k, n, r.key, `${n}: ${typeof r.text === 'string' ? r.text : r.key}`)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
  const setAnswer = (k: number, key: string, v: string): void => setAnswers(prev => people.map((_n, i) => (i === k ? { ...(prev[i] || {}), [Number(key)]: v as Answer } : { ...(prev[i] || {}) })));
  const yn = (k: number, n: string, key: string, label: string): React.ReactElement => (
    <TickAnswer labelled label={label} value={answers[k] && answers[k][Number(key)]}
      onChange={a => { if (!locked(n)) { setAnswer(k, key, a); } }} choices={[{ value: 'Yes', label: 'YES' }, { value: 'No', label: 'NO' }]} />
  );

  if (phase === 'questions') {
    const parsed = qs.map(parseQuestion);
    const allDone: boolean = people.every((_n, k) => qs.every(x => answers[k] && answers[k][x.id] !== undefined));
    return (
      <section className={t.wrap} aria-label="Check-In Questions">
        {head}
        {grid(qs.map((x, i) => ({ key: String(x.id), no: String(i + 1), text: full(parsed[i].text) })), yn, 'Check-In Questions')}
        {nav(allDone, 'Next', next, 'Answer every question.')}
      </section>
    );
  }

  if (phase === 'wellness') {
    const parsedW = wq.map(parseQuestion);
    const allDone: boolean = people.every((_n, k) => WELLNESS_FACES.every(f => faces[k] && faces[k][f]) && wq.every(x => answers[k] && answers[k][x.id] !== undefined));
    return (
      <section className={t.wrap} aria-label="Wellness Check">
        {head}
        {grid(WELLNESS_FACES.map((f, i) => ({ key: f, no: String(i + 1), text: f })),
          (k, n, key, label) => <Faces label={label} options={FACE_CHOICES} value={faces[k] && faces[k][key]} disabled={locked(n)}
            onPick={v => setFaces(prev => people.map((_n, i) => (i === k ? { ...(prev[i] || {}), [key]: v } : { ...(prev[i] || {}) })))} />, 'Wellness Check')}
        {wq.length > 0 && grid(wq.map((x, i) => ({ key: String(x.id), no: String(WELLNESS_FACES.length + i + 1), text: full(parsedW[i].text), critical: parsedW[i].critical })),
          (k, n, key, label) => <Faces label={label} options={[{ value: 'Yes', face: '👍' }, { value: 'No', face: '👎' }]} value={answers[k] && answers[k][Number(key)]} disabled={locked(n)} onPick={v => setAnswer(k, key, v)} />, 'Wellness Questions')}
        {nav(allDone, 'Next', next, 'Choose an answer for every question.')}
      </section>
    );
  }

  if (phase === 'critical' && props.entry) {
    return (
      <section className={t.wrap} aria-label="Critical Items">
        {head}
        <SectionChecklist key="critical" kind="Entry" questions={entryShown} collect sending={false} canSend facts={props.entry.facts} fromData={props.entry.fromData}
          initial={draftEntry} onDraft={(st, photos) => setDraftEntry({ st, photos })} onBack={back}
          onSend={(st, photos) => { setDraftEntry({ st, photos }); next(); }} />
      </section>
    );
  }

  if (phase === 'reminders') {
    // One reminder per step, each with an Acknowledge button (client screenshots, 7 Dec 2026). Reminders 1 and 2 also answer critical items 32 and 36 (Yes).
    const text: string = REMINDER_LIST[ri];
    const ack = (): void => {
      setAcks(prev => prev.map((x, j) => (j === ri ? true : x)));
      if (ri + 1 < REMINDER_LIST.length) { setRi(ri + 1); } else { next(); }
    };
    return (
      <section className={t.wrap} aria-label="Reminders">
        {head}
        <span className={t.count} role="status">Reminder {ri + 1} of {REMINDER_LIST.length}</span>
        <div className={`${t.reminder} ${t.enterFwd}`} key={ri}>
          <p className={t.reminderText} id={`wl-r-${ri}`}>{full(text)}</p>
          <div className={t.nav}>
            <button type="button" className={t.back} onClick={() => { if (ri > 0) { setRi(ri - 1); } else { back(); } }}>Back</button>
            <button type="button" className={t.send} aria-describedby={`wl-r-${ri}`} onClick={ack}>{acks[ri] ? <><RefIcon name="check" size={16} />Acknowledged</> : 'Acknowledge'}</button>
          </div>
        </div>
      </section>
    );
  }

  // Sign Here, then Complete Check-In: one Wellness submission per person not yet sent, then the Entry (critical items) once.
  const sig: string = signed.trim();
  const sendAll = (): void => {
    if (busy) { return; }
    setBusy(true); setError(undefined);
    const todo: number[] = people.map((_n, k) => k).filter(k => sent.indexOf(people[k]) < 0);
    const done: string[] = sent.slice();
    const finish = (): void => {
      if (!props.entry || !draftEntry) { setSent(done); setBusy(false); setPhase('done'); if (props.onSent) { props.onSent(done); } return; }
      // Reminders 1 and 2 stand in for critical items 32 and 36: acknowledged = answered Yes in the submitted answers.
      const covered: Record<number, Answer> = {};
      set.covered.forEach(r => { if (acks[r.reminder]) { covered[r.id] = 'Yes'; } });
      props.entry.send({ ...draftEntry.st, answers: { ...draftEntry.st.answers, ...covered } }, draftEntry.photos, entryAll, done)
        .then(() => { setSent(done); setBusy(false); setPhase('done'); })
        .catch((e: Error) => { setSent(done.slice()); setBusy(false); setError(`${e.message} Your answers are kept; press Complete Check-In again.`); });
    };
    const step = (i: number): void => {
      if (i >= todo.length) { finish(); return; }
      const k: number = todo[i];
      const name: string = people[k];
      const session: Record<string, string> = { ...(faces[k] || {}), [REMINDERS_KEY]: 'Yes', [SIGN_KEY]: sig, [PERSON_KEY]: name,
        ...(props.employee ? { [EMPLOYEE_KEY]: 'Yes' } : { [TEAM_KEY]: team.join('; ') }) };
      // Retry: the same submission id, and nothing is sent again if the first attempt did reach the list.
      const again: boolean = !!ids.current[name];
      const id: string = ids.current[name] || (ids.current[name] = newSubmissionId('well'));
      Promise.resolve(again ? source.listMyCheckIns().then(all => all.some(h => h.submissionId === id), () => false) : false)
        .then(landed => (landed ? undefined : source.submitCheckIn({ facilityId: props.facilityId, bookingId: props.bookingId, kind: 'Wellness', answers: answers[k] || {}, personName: name, session }, qs.concat(wq), id)))
        .then(() => { done.push(name); step(i + 1); })
        .catch((e: Error) => { setSent(done.slice()); setBusy(false); setError(`${e.message} Your answers are kept; press Complete Check-In again.`); });
    };
    step(0);
  };
  return (
    <section className={t.wrap} aria-label="Sign Here">
      {head}
      <p className={t.note}>{full(set.signText)}</p>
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
