import type { PlayerCard, PresenceState, StaffRole } from '@hardpvp/shared';
import { Check, Copy as CopyIcon } from 'lucide-react';
import { Fragment, useEffect, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { count, dateText, mark, pieces, t } from './texts.ts';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

/** The one thing to do on a screen. A plain button in the clothes of HeroUI's, the same as in the dashboard. */
export function Action({ size, brand, className = '', ...rest }: ButtonProps & { size?: 'big' | 'small'; brand?: boolean }) {
  return <button type="button" className={`button button--primary action ${size ?? ''} ${brand ? 'brand' : ''} ${className}`} {...rest} />;
}
export function Quiet({ danger, bare, className = '', ...rest }: ButtonProps & { danger?: boolean; bare?: boolean }) {
  return <button type="button" className={`button quiet ${danger ? 'button--danger' : ''} ${bare ? 'button--ghost' : ''} ${className}`} {...rest} />;
}

interface AvatarProps {
  src: string;
  name: string;
  size?: string;
  leaning?: boolean;
  /** The Profile Frame they wear, only given where Cosmetics may show. */
  frame?: string | undefined;
}
export function Avatar({ frame, ...picture }: AvatarProps) {
  if (!frame) return <Picture {...picture} />;
  const { size = '2.4rem', leaning } = picture;
  return (
    <span className={`avatar framed look-${frame} ${leaning ? 'leaning' : ''}`} style={{ '--size': size } as CSSProperties}>
      <Picture {...picture} size={`calc(${size} * .86)`} />
    </span>
  );
}
function Picture({ src, name, size = '2.4rem', leaning }: Omit<AvatarProps, 'frame'>) {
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

/** Who a player is, always in this order: Discord name, Roblox username, ID. `dressed` shows the Cosmetics on the name: never in a fight. */
export function PlayerName({ player: p, size, center, mark, dressed }: { player: PlayerCard; size?: 'big'; center?: boolean; mark?: ReactNode; dressed?: boolean }) {
  const look = dressed ? [p.look?.font, p.look?.color].filter(Boolean).map((id) => `look-${id}`) : [];
  return (
    <span className={`who ${size ?? ''} ${center ? 'center' : ''}`}>
      <strong>
        {p.clan && <bdi className="clan">[{p.clan}]</bdi>}
        {/* A backend from before the names were split does not send this one. */}
        <bdi className={['cut', ...look].join(' ')}>{p.discordName || p.name}</bdi>
        {dressed && p.look?.member && <i className={`member-badge ${p.look.member}`}>{p.look.member}</i>}
        {mark}
      </strong>
      <span>
        <bdi className="cut">@{p.name}</bdi> <b className="num">{playerNumber(p.number)}</b>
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
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), 1_500);
    return () => clearTimeout(timer);
  }, [result]);
  return (
    <button type="button" className="copy" onClick={() => setResult(toClipboard(value) ? 'copied' : 'failed')} aria-label={t('Copy {what}', { what: label })}>
      <span className="faint">{result === 'copied' ? t('Copied') : result === 'failed' ? t('Not copied, try again') : label}</span>
      <bdi className="num">{value}</bdi>
      {result === 'copied' ? <Check size="1.05rem" color="var(--ice)" /> : <CopyIcon size="1.05rem" />}
    </button>
  );
}

/** What somebody is on Discord, in the color of that role. Dark colors are lightened, because everything here is on black. */
export function StaffRoleName({ role }: { role: StaffRole }) {
  return (
    <strong className={role.name === null ? 'brand-text' : ''} style={role.color ? { color: `oklch(from ${role.color} max(l, 0.72) c h)` } : undefined}>
      <bdi>{role.name ?? t('Owner')}</bdi>
    </strong>
  );
}

export const playerNumber = (n: number): string => `#${n}`;

const PRESENCE: Record<PresenceState, [string, string]> = {
  offline: ['', mark('Offline')],
  app: ['on', mark('In the app')],
  ingame: ['on', mark('In the server')],
  queue: ['busy', mark('Searching for a match')],
  match: ['busy', mark('In a match')],
};
export function Presence({ state }: { state: PresenceState }) {
  const [tone, label] = PRESENCE[state];
  return (
    <span className="row soft" style={{ gap: '.45rem', fontSize: '.92rem' }}>
      <i className={`dot ${tone}`} />
      {t(label)}
    </span>
  );
}

export function Person({ player, detail, end, onOpen, dressed }: { player: PlayerCard; detail?: ReactNode; end?: ReactNode; onOpen?: () => void; dressed?: boolean }) {
  const who = (
    <>
      <Avatar src={player.avatarUrl} name={player.name} frame={dressed ? player.look?.frame : undefined} />
      <span className="grow">
        <PlayerName player={player} dressed={!!dressed} />
        {detail}
      </span>
    </>
  );
  return (
    <div className="person">
      {onOpen ? (
        <button type="button" className="row grow" onClick={onOpen} aria-label={t('Open {name}', { name: player.name })}>
          {who}
        </button>
      ) : (
        who
      )}
      {end}
    </div>
  );
}

export function Tabs<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string, number?])[]; onChange: (value: T) => void; label: string }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {options.map(([key, text, waiting]) => (
        <button type="button" role="tab" key={key} aria-selected={key === value} onClick={() => onChange(key)}>
          {text}
          {!!waiting && <span className="count-mark num">{waiting}</span>}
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

/** A text with something else in its placeholders: `<Rich text={mark('Press {key} to talk')} parts={{ key: … }} />`. */
export function Rich({ text, parts }: { text: string; parts: Record<string, ReactNode> }) {
  return pieces(text).map((piece, i) => <Fragment key={i}>{piece.startsWith('{') ? <bdi>{parts[piece.slice(1, -1)]}</bdi> : piece}</Fragment>);
}

/** The time, refreshed often enough for what is on screen. */
export function useTime(everyMs: number, read: () => number = Date.now): number {
  const [now, setNow] = useState(read);
  useEffect(() => {
    const timer = setInterval(() => setNow(read()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs, read]);
  return now;
}

export const clockText = (ms: number): string => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};
export function ago(at: number): string {
  const minutes = Math.floor((Date.now() - at) / 60_000);
  if (minutes < 1) return t('just now');
  if (minutes < 60) return t('{n} min ago', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('{n} h ago', { n: hours });
  const days = Math.floor(hours / 24);
  return days < 30 ? t('{n} d ago', { n: days }) : dateText(at, { day: 'numeric', month: 'short', year: 'numeric' });
}
export const ratio = (kills: number, deaths: number): string => (kills / Math.max(1, deaths)).toFixed(2);
/** "Gold II", or that there is no Rank yet. */
export const rankText = (rank: { level: string | null; label: string }): string => (rank.level ? rank.label : t('Not placed yet'));

/** Bars won or lost. */
export const barsText = (n: number): string => count(Math.abs(n), '{sign}{n} bar', '{sign}{n} bars', { sign: n > 0 ? '+' : n < 0 ? '-' : '' });
