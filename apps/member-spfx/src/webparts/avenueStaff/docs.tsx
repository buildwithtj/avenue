// Opening a stored file, and the verify and reject questions: the same on Members, Onboarding and Compliance.
import * as React from 'react';
import { useAction, useStaff } from './context';
import { Btn } from './ui';
import * as A from '../../staff/actions';
import type { ILists, ListName, IAvenueMemberDocuments } from '../../staff/schema.generated';

const openUrl = (url: string): void => { window.open(url, '_blank', 'noopener,noreferrer'); };
export const openWeb = (url: string | null | undefined): void => { if (url && /^https:\/\//i.test(url)) { openUrl(url); } };
/** A file in one of the libraries. The library is read when the button is pressed, so no screen waits for it. */
export function OpenFile<K extends ListName>({ list, match, label }: { list: K; match(r: ILists[K]): boolean; label?: string }): JSX.Element {
  const { store } = useStaff(); const { busy, run } = useAction();
  const open = async (): Promise<void> => {
    const row = (await store.fresh(list)).filter(match)[0]; const f = row && await store.file(list, row.Id);
    if (!f) { throw new Error('No file is stored for this.'); }
    openUrl(`${window.location.origin}${encodeURI(f.url).replace(/#/g, '%23')}`);
  };
  return <Btn busy={busy === 'o'} onClick={() => { run('o', open).catch(() => undefined); }}>{label || 'Open File'}</Btn>;
}
export function DocActs({ d, undo, reject }: { d: IAvenueMemberDocuments; undo?: boolean; reject?: boolean }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction();
  const no = (): void => { s.ask({ title: `Reject this ${d.DocType || 'document'}?`, text: 'The member sees your reason.', yes: 'Reject', bad: true, note: 'Reason', required: true }).then(n => (n === undefined ? false : run('r', () => A.rejectDocument(s, d.Id, n), 'Rejected with your reason.'))).catch(() => undefined); };
  return <>{d.SourceSubmissionId && <OpenFile list="AvenueDocumentFiles" match={f => f.SourceSubmissionId === d.SourceSubmissionId} />}
    {s.can('ManageDocuments') && <>{!d.Verified ? <Btn kind="ink" busy={busy === 'v'} onClick={() => { run('v', () => A.verifyDocument(s, d.Id, true), 'Verified.').catch(() => undefined); }}>Verify</Btn>
      : undo && <Btn busy={busy === 'v'} onClick={() => { run('v', () => A.verifyDocument(s, d.Id, false), 'Marked not verified.').catch(() => undefined); }}>Unverify</Btn>}
      {reject && !d.RejectedAt && <Btn kind="bad" busy={busy === 'r'} onClick={no}>Reject</Btn>}</>}</>;
}
