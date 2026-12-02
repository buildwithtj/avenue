import * as React from 'react';
import l from './Loaders.module.scss';

// 1.17.13 design system loaders. Wave = small waits (a button that is sending, a polling note); Skeleton = a section or page
// that is loading, shaped roughly like what will appear. Both are drawn in Loaders.module.scss.

/** Five bars rising in turn. With a label it announces itself (role=status); without one (inside a button next to its own text) it is decoration. */
export function WaveLoader(props: { label?: string; className?: string }): React.ReactElement {
  const a11y = props.label ? { role: 'status', 'aria-label': props.label } : { 'aria-hidden': true as const };
  return <span className={`${l.wave} ${props.className || ''}`} data-testid="wave" {...a11y}><i /><i /><i /><i /><i /></span>;
}

export type SkeletonShape = 'block' | 'rows' | 'stats' | 'tiles';

/** A loading placeholder whose blocks fade in and out. The wrapper carries the status and aria-busy; the blocks are hidden from screen readers. */
export function Skeleton(props: { label: string; shape?: SkeletonShape; height?: number; count?: number; dark?: boolean }): React.ReactElement {
  const shape: SkeletonShape = props.shape || 'block';
  const n: number = props.count || (shape === 'stats' ? 3 : shape === 'tiles' ? 3 : shape === 'rows' ? 3 : 1);
  const tone: string = props.dark ? l.skDark : '';
  const blocks: React.ReactElement[] = [];
  for (let i = 0; i < n; i++) {
    blocks.push(shape === 'rows'
      ? <span key={i} className={l.skRow} aria-hidden="true"><i className={`${l.sk} ${l.skDot} ${tone}`} /><span><i className={`${l.sk} ${l.skLine} ${tone}`} /><i className={`${l.sk} ${l.skLineShort} ${tone}`} /></span></span>
      : <i key={i} className={`${l.sk} ${tone}`} aria-hidden="true" style={shape === 'block' && props.height ? { height: props.height } : undefined} />);
  }
  return <div className={`${l.skWrap} ${l[shape]}`} role="status" aria-busy="true" aria-label={props.label}>{blocks}</div>;
}
