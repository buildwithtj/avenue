import * as React from 'react';
import m from './Media.module.scss';

/** Named photo slots (Media.module.scss): thumb 96x72 (64x48 phone), small 64x48, mini 36x28, icon 36x36, card full width 4:3, fill = a sized .stack cell, logo = full width at the client logo's ratio, mark = square F, no backdrop. */
export type MediaSize = 'thumb' | 'small' | 'mini' | 'icon' | 'card' | 'fill' | 'logo' | 'mark';

export interface IMediaProps {
  src?: string;
  /** Empty (default) = decorative, hidden from screen readers. */
  alt?: string;
  size: MediaSize;
  /** Shown inside the same box when there is no picture or it fails to load (e.g. the equipment drawing). */
  fallback?: React.ReactNode;
  /** First-paint pictures load eagerly; everything else lazily. */
  eager?: boolean;
  /** Greyed (e.g. a full equipment category). */
  dim?: boolean;
  /** 'dark' when white text sits on the slot: the placeholder (loading or failed) is dark teal, not light grey. */
  tone?: 'light' | 'dark';
  className?: string;
}

/**
 * THE way the portal renders a photo (1.17.17). The slot reserves its box before the picture arrives (no layout shift, no
 * overflow), crops with object-fit: cover, fades a placeholder while loading, and keeps the box with `fallback` if it fails.
 * Never positioned absolutely; a photo with text over it sits in a `mediaStack` parent (one shared grid cell).
 */
export function Media(props: IMediaProps): React.ReactElement {
  const { src, size } = props;
  const [state, setState] = React.useState<'loading' | 'ok' | 'failed'>(src ? 'loading' : 'failed');
  const img: React.RefObject<HTMLImageElement> = React.useRef<HTMLImageElement>(null);
  // One layout effect, in this order: reset only when the source really changes, then read a picture that is already decoded
  // (cached, or eager on first paint: its load event can fire before React listens). 1.17.17 reset in a later useEffect and so
  // overwrote 'ok' with 'loading' for an already-loaded picture, leaving the Home hero invisible (opacity 0) on staging.
  const shown: React.MutableRefObject<string | undefined> = React.useRef<string | undefined>(src);
  React.useLayoutEffect(() => {
    if (shown.current !== src) { shown.current = src; setState(src ? 'loading' : 'failed'); }
    const el: HTMLImageElement | null = img.current;
    if (el && el.complete && el.naturalWidth > 0) { setState('ok'); }
  }, [src]);
  const decorative: boolean = !props.alt;
  return (
    <span className={`${m.media} ${props.className || ''}`} data-m={size} data-state={state} data-dim={props.dim ? '1' : undefined} data-tone={props.tone === 'dark' ? 'dark' : undefined} aria-hidden={decorative && state === 'failed' && !props.fallback ? true : undefined}>
      {src && state !== 'failed' && (
        <img ref={img} className={m.img} src={src} alt={props.alt || ''} aria-hidden={decorative ? true : undefined} loading={props.eager ? 'eager' : 'lazy'} decoding="async"
          onLoad={() => setState('ok')} onError={() => setState('failed')} />
      )}
      {state === 'failed' && props.fallback}
    </span>
  );
}

/** Parent class for a photo card: the photo (size="fill") and the text over it share one grid cell. */
export const mediaStack: string = m.stack;
