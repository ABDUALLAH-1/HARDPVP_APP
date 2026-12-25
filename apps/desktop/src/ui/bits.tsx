import type { PlayerCard, PresenceState } from '@hardpvp/shared';
import { useEffect, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { live } from '../net/live.ts';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

/** The one thing to do on a screen. */
export function Action({ size, brand, className = '', ...rest }: ButtonProps & { size?: 'big' | 'small'; brand?: boolean }) {
  return <button type="button" className={`action shear ${size ?? ''} ${brand ? 'brand' : ''} ${className}`} {...rest} />;
}
export function Quiet({ danger, bare, className = '', ...rest }: ButtonProps & { danger?: boolean; bare?: boolean }) {
  return <button type="button" className={`quiet ${danger ? 'danger' : ''} ${bare ? 'bare' : ''} ${className}`} {...rest} />;
}

export function Avatar({ src, name, size = '2.4rem', leaning }: { src: string; name: string; size?: string; leaning?: boolean }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  const className = `avatar ${leaning ? 'leaning' : ''}`;
  const style = { '--size': size } as CSSProperties;
  if (!src || broken) {
    return (
      <span className={className} style={{ ...style, fontSize: `calc(${size} * .42)` }} aria-hidden>
        {name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return <img className={className} style={style} src={src} alt="" draggable={false} onError={() => setBroken(true)} />;
}

export const playerNumber = (n: number): string => `#${String(n).padStart(4, '0')}`;

const PRESENCE: Record<PresenceState, [string, string]> = {
  offline: ['', 'Offline'],
  app: ['on', 'In the app'],
  ingame: ['on', 'In the server'],
  queue: ['busy', 'Searching for a match'],
  match: ['busy', 'In a match'],
};
export function Presence({ state }: { state: PresenceState }) {
  const [tone, label] = PRESENCE[state];
  return (
    <span className="row soft" style={{ gap: '.45rem', fontSize: '.92rem' }}>
      <i className={`dot ${tone}`} />
      {label}
    </span>
  );
}

export function Person({ player, detail, end, onOpen }: { player: PlayerCard; detail?: ReactNode; end?: ReactNode; onOpen?: () => void }) {
  const who = (
    <>
      <Avatar src={player.avatarUrl} name={player.name} />
      <span className="grow">
        <strong className="cut" style={{ display: 'block', lineHeight: 1.25 }}>
          {player.name}
        </strong>
        {detail ?? <span className="faint num">{playerNumber(player.number)}</span>}
      </span>
    </>
  );
  return (
    <div className="person">
      {onOpen ? (
        <button type="button" className="row grow" onClick={onOpen} aria-label={`Open ${player.name}'s profile`}>
          {who}
        </button>
      ) : (
        who
      )}
      {end}
    </div>
  );
}

export function Tabs<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void; label: string }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {options.map(([key, text]) => (
        <button type="button" role="tab" key={key} aria-selected={key === value} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children}
    </div>
  );
}

/** Server time, refreshed often enough for what is on screen. */
export function useNow(everyMs = 250): number {
  const [now, setNow] = useState(() => live.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(live.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

export const clockText = (ms: number): string => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};
export function ago(at: number): string {
  const minutes = Math.floor((Date.now() - at) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days < 30 ? `${days} d ago` : new Date(at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' });
}
export const ratio = (kills: number, deaths: number): string => (kills / Math.max(1, deaths)).toFixed(2);
export const barsText = (n: number): string => `${n > 0 ? '+' : ''}${n} ${Math.abs(n) === 1 ? 'bar' : 'bars'}`;
