import type { AdminPlayerRow, PlayerCard, Role } from '@hardpvp/shared';
import { useState } from 'react';
import { Avatar, Person, Quiet, clockText } from '../bits.tsx';
import { TextBox } from '../controls.tsx';
import { facts, mark, t } from '../texts.ts';
import { useSettled } from '../useSettled.ts';
import { LinkByHand, Reason } from './dialogs.tsx';
import { useStaff, useView } from './host.ts';

export const ROLE_NAME: Record<Role, string> = {
  player: mark('Player'),
  helper: mark('Helper'),
  moderator: mark('Moderator'),
  admin: mark('Admin'),
  owner: mark('Owner'),
};

export function Players() {
  const { data, openFile } = useStaff();
  const [text, setText] = useState('');
  const query = useSettled(text.trim(), 250);
  const [asking, setAsking] = useState<{ kind: 'kick' | 'link'; player: AdminPlayerRow } | null>(null);
  const close = () => setAsking(null);
  return (
    <div className="stack" style={{ gap: '1.8rem' }}>
      <section className="stack">
        <h2>{t('Find a player')}</h2>
        <TextBox placeholder={t('Name, ID, Discord username or Discord ID')} name={t('Find a player')} value={text} onChange={setText} style={{ maxWidth: '24rem' }} />
        {query && <Found query={query} />}
      </section>
      <section>
        <h2>{t('In the server')}</h2>
        {data.players.length === 0 && <p className="soft">{t('Nobody is in the server.')}</p>}
        <div className="list">
          {data.players.map((p) => (
            <div className="entry" key={p.robloxId} style={{ alignItems: 'center' }}>
              <button type="button" className="row grow" disabled={!p.playerId} onClick={() => openFile(p.playerId!)}>
                <Avatar src={p.avatarUrl} name={p.robloxName} size="2rem" />
                <span style={{ textAlign: 'start' }}>
                  <strong>{p.robloxName}</strong> {p.role !== 'player' && <span className="faint">{t(ROLE_NAME[p.role])}</span>}
                  <span className="soft" style={{ display: 'block', fontSize: '.92rem' }}>
                    <span className={p.hasApp ? '' : 'alarm'}>{appState(p)}</span> {facts(p.location?.label)}
                  </span>
                </span>
              </button>
              <InServer player={p} onKick={() => setAsking({ kind: 'kick', player: p })} onLink={() => setAsking({ kind: 'link', player: p })} />
            </div>
          ))}
        </div>
      </section>
      {asking?.kind === 'link' && <LinkByHand robloxId={asking.player.robloxId} name={asking.player.robloxName} onClose={close} />}
      {asking?.kind === 'kick' && <Reason kind="kick" id={asking.player.robloxId} name={asking.player.robloxName} onClose={close} />}
    </div>
  );
}

function Found({ query }: { query: string }) {
  const { openFile } = useStaff();
  const { data, error } = useView<{ players: PlayerCard[] }>('players', { q: query });
  if (error) return <p className="alarm">{error}</p>;
  if (data?.players.length === 0) return <p className="soft">{t('No player matches "{query}".', { query })}</p>;
  return (
    <div className="list">
      {data?.players.map((p) => (
        <Person key={p.id} player={p} onOpen={() => openFile(p.id)} end={<Quiet onClick={() => openFile(p.id)}>{t('Open file')}</Quiet>} />
      ))}
    </div>
  );
}

function appState(p: AdminPlayerRow): string {
  if (p.hasApp) return p.inMatch ? t('In a match') : t('App open');
  return p.kickAt ? t('No app, kick in {time}', { time: clockText(p.kickAt - Date.now()) }) : t('No app');
}

/** What staff can do to someone who is in the Game Server right now. */
export function InServer({ player: p, onKick, onLink }: { player: AdminPlayerRow; onKick: () => void; onLink?: () => void }) {
  const { data, can, act, host } = useStaff();
  const { robloxId } = p;
  const goTo = can('teleport') && data.players.some((other) => other.robloxId === host.robloxId) && host.robloxId !== robloxId;
  const move = (who: string | null, to: unknown) => void act('teleport', { robloxId: who, to }, t('Teleport is waiting in line'));
  return (
    <span className="deeds-row">
      {onLink && can('linkRoblox') && !p.playerId && <Quiet onClick={onLink}>{t('Link')}</Quiet>}
      {can('heal') && <Quiet onClick={() => void act('heal', { robloxId }, t('Refresh is waiting in line'))}>{t('Refresh')}</Quiet>}
      {can('teleport') && data.settings.hub && !p.inMatch && <Quiet onClick={() => move(robloxId, { kind: 'hub' })}>{t('To the hub')}</Quiet>}
      {goTo && <Quiet onClick={() => move(host.robloxId, { kind: 'player', robloxId })}>{t('Go to them')}</Quiet>}
      {can('kick') && (
        <Quiet danger onClick={onKick}>
          {t('Kick')}
        </Quiet>
      )}
    </span>
  );
}
