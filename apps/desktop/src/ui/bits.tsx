import type { PlayerCard, PresenceState } from '@hardpvp/shared';
import { Check, Copy as CopyIcon } from 'lucide-react';
import { useEffect, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { live } from '../net/live.ts';
import { notify } from '../state.ts';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

/** The one thing to do on a screen. A plain button in the clothes of HeroUI's, the same as in the dashboard. */
export function Action({ size, brand, className = '', ...rest }: ButtonProps & { size?: 'big' | 'small'; brand?: boolean }) {
  return <button type="button" className={`button button--primary action ${size ?? ''} ${brand ? 'brand' : ''} ${className}`} {...rest} />;
}
export function Quiet({ danger, bare, className = '', ...rest }: ButtonProps & { danger?: boolean; bare?: boolean }) {
  return <button type="button" className={`button quiet ${danger ? 'button--danger' : ''} ${bare ? 'button--ghost' : ''} ${className}`} {...rest} />;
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

/** The whole Roblox avatar, standing on the lower edge of its box. `hidden` keeps who it is a secret. */
export function Body({ src, height, hidden, className = '' }: { src: string; height: string; hidden?: boolean; className?: string }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  return (
    <span className={`body ${className}`} style={{ '--tall': height } as CSSProperties} aria-hidden>
      {hidden || !src || broken ? (
        <svg viewBox="0 0 75 100">
          <path d="M28 0h19q5 0 5 5v14q0 4-4 4h9l16 3v32H60V46l-3 12v42H39V66h-3v34H18V58l-3-12v12H2V26l16-3h9q-4 0-4-4V5q0-5 5-5z" />
        </svg>
      ) : (
        <img src={src} alt="" draggable={false} onError={() => setBroken(true)} />
      )}
    </span>
  );
}

/** Who a player is, always in this order: Discord name, Roblox username, ID. */
export function PlayerName({ player: p, size, center, mark }: { player: PlayerCard; size?: 'big'; center?: boolean; mark?: ReactNode }) {
  return (
    <span className={`who ${size ?? ''} ${center ? 'center' : ''}`}>
      <strong>
        {/* A backend from before the names were split does not send this one. */}
        <bdi className="cut">{p.discordName || p.name}</bdi>
        {mark}
      </strong>
      <span>
        <span className="cut">@{p.name}</span> <b className="num">{playerNumber(p.number)}</b>
      </span>
    </span>
  );
}

/** The newer clipboard call only works in a window that has the focus, and on the overlay the game has it. */
function toClipboard(text: string): boolean {
  const fill = (event: ClipboardEvent) => {
    event.preventDefault();
    event.clipboardData?.setData('text/plain', text);
  };
  document.addEventListener('copy', fill, { once: true });
  const copied = document.execCommand('copy');
  document.removeEventListener('copy', fill);
  return copied;
}

/** A value that is copied when pressed. */
export function Copy({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 1_500);
    return () => clearTimeout(timer);
  }, [done]);
  const copy = () => {
    if (toClipboard(value)) setDone(true);
    else notify({ tone: 'bad', title: 'Windows did not let us copy that. Try again.' });
  };
  return (
    <button type="button" className="copy" onClick={copy} aria-label={`Copy ${label}`}>
      <span className="faint">{done ? 'Copied' : label}</span>
      <span className="num">{value}</span>
      {done ? <Check size="1.05rem" color="var(--ice)" /> : <CopyIcon size="1.05rem" />}
    </button>
  );
}

export const playerNumber = (n: number): string => `#${n}`;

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
        <PlayerName player={player} />
        {detail}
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
