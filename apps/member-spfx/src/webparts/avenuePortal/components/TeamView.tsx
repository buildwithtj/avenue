import * as React from 'react';
import { keepFocus } from './Sheet';
import s from './Site.module.scss';
import type { ITeamMember } from '../../../avenue/contracts';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { validateTeamName } from '../../../avenue/team';
import { toast } from './feedback';
import { ModuleCard } from './RefUi';
import { Empty, useLoad, LoadError } from './ui';
import { Skeleton } from './Loaders';

export interface ITeamViewProps { source: AvenueReadSource; onChanged?: () => void }

// The member's own team roster. It only prefills names in the wellness check; it grants no access to anything.
export default function TeamView(props: ITeamViewProps): React.ReactElement {
  const { source } = props;
  const data = useLoad<ITeamMember[]>(() => source.listMyTeam(), [source]);
  const team: ITeamMember[] = data.data || [];
  const [name, setName] = React.useState<string>('');
  const [role, setRole] = React.useState<'Lead' | 'Member'>('Member');
  // Part 2 B4: FSM (yes/no) and FSM Certificate Number, saved as IsFSM and CertNumber; Check-In offers these people as FSM On Duty.
  const [fsm, setFsm] = React.useState<boolean>(false);
  const [cert, setCert] = React.useState<string>('');
  const [editing, setEditing] = React.useState<{ id: number; fsm: boolean; cert: string } | undefined>();
  const [busy, setBusy] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | undefined>();

  const run = (p: Promise<void>, done: string): void => {
    setBusy(true); setError(undefined);
    p.then(() => { toast(done); setBusy(false); data.reload(); keepFocus(); if (props.onChanged) { props.onChanged(); } }).catch((e: Error) => { setError(e.message); setBusy(false); });
  };
  const add = (e: React.FormEvent): void => {
    e.preventDefault();
    const errors: string[] = validateTeamName(name, team).concat(fsm && !cert.trim() ? ['Enter the FSM Certificate Number.'] : []);
    if (errors.length > 0) { setError(errors.join(' ')); return; }
    run(source.addTeamMember(name, role, newSubmissionId('team'), team, fsm ? { certNumber: cert } : undefined).then(() => { setName(''); setFsm(false); setCert(''); }), 'Added to your team.');
  };
  const saveFsm = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!editing) { return; }
    if (editing.fsm && !editing.cert.trim()) { setError('Enter the FSM Certificate Number.'); return; }
    run(source.setTeamMemberFsm(editing.id, editing.fsm, editing.cert).then(() => setEditing(undefined)), 'FSM details saved.');
  };

  const active: ITeamMember[] = team.filter(m => m.active);
  const gone: ITeamMember[] = team.filter(m => !m.active);
  return (
    <section className={s.nm} aria-label="My Team">
      <ModuleCard title="My Team">
      <form className={s.wlAdd} onSubmit={add}>
        <label className={s.srOnly} htmlFor="team-name">Name</label>
        <input id="team-name" value={name} maxLength={80} placeholder="Name" onChange={e => setName(e.target.value)} />
        <label className={s.srOnly} htmlFor="team-role">Role</label>
        <select id="team-role" value={role} onChange={e => setRole(e.target.value as 'Lead' | 'Member')}><option value="Member">Team member</option><option value="Lead">Lead</option></select>
        <label className={s.tmFsm} htmlFor="team-fsm"><input id="team-fsm" type="checkbox" checked={fsm} onChange={e => setFsm(e.target.checked)} /> FSM</label>
        {fsm && <><label className={s.srOnly} htmlFor="team-cert">FSM Certificate Number</label>
          <input id="team-cert" value={cert} maxLength={100} placeholder="FSM Certificate Number" autoComplete="off" onChange={e => setCert(e.target.value)} /></>}
        <button type="submit" className={s.cwYes} disabled={busy}>Add</button>
      </form>
      {error && <p className={s.cwErr} role="alert">{error}</p>}
      <LoadError error={data.error} what="your team" onRetry={data.reload} />
      {!data.data && !data.error && <Skeleton label="Loading your team" shape="rows" />}
      {data.data && active.length === 0 && <Empty>No one on your team yet. Add the people you work with.</Empty>}
      <ul className={`${s.nmList} ${s.tmList}`}>
        {active.map(m => (
          <li key={m.id} className={`${s.nmItem} ${s.tmItem}`}>
            <strong>{m.personName}</strong><small>{m.role === 'Lead' ? 'Lead' : 'Team member'}{m.isFSM ? `, FSM${m.certNumber ? `, FSM Certificate Number ${m.certNumber}` : ''}` : ''}</small>
            {editing && editing.id === m.id ? (
              <form className={s.wlAdd} onSubmit={saveFsm} aria-label={`FSM details for ${m.personName}`}>
                <label className={s.tmFsm} htmlFor={`fsm-${m.id}`}><input id={`fsm-${m.id}`} type="checkbox" checked={editing.fsm} onChange={e => setEditing({ ...editing, fsm: e.target.checked })} /> FSM</label>
                {editing.fsm && <><label className={s.srOnly} htmlFor={`cert-${m.id}`}>FSM Certificate Number</label>
                  <input id={`cert-${m.id}`} value={editing.cert} maxLength={100} placeholder="FSM Certificate Number" autoComplete="off" onChange={e => setEditing({ ...editing, cert: e.target.value })} /></>}
                <button type="submit" className={s.cwYes} disabled={busy}>Save</button>
                <button type="button" className={s.cwSkip} disabled={busy} onClick={() => setEditing(undefined)}>Cancel</button>
              </form>
            ) : <button type="button" className={s.cwSkip} disabled={busy} aria-label={`FSM details for ${m.personName}`} onClick={() => setEditing({ id: m.id, fsm: !!m.isFSM, cert: m.certNumber || '' })}>FSM Details</button>}
            <button type="button" className={s.cwSkip} disabled={busy} aria-label={`Remove ${m.personName}`} onClick={() => run(source.setTeamMemberActive(m.id, false), 'Removed from your team.')}>Remove</button>
          </li>
        ))}
      </ul>
      {gone.length > 0 && (
        <details className={s.pdDetails}>
          <summary>Removed ({gone.length})</summary>
          <ul className={`${s.nmList} ${s.tmList}`}>
            {gone.map(m => (
              <li key={m.id} className={`${s.nmItem} ${s.tmItem}`}><strong>{m.personName}</strong>
                <button type="button" className={s.cwSkip} disabled={busy} aria-label={`Bring back ${m.personName}`} onClick={() => run(validateTeamName(m.personName, team).length ? Promise.reject(new Error('That person is already on your team.')) : source.setTeamMemberActive(m.id, true), 'Back on your team.')}>Bring Back</button>
              </li>
            ))}
          </ul>
        </details>
      )}
      </ModuleCard>
    </section>
  );
}
