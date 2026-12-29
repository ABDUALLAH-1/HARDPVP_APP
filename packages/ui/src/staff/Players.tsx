import type { AdminPlayerRow, Role, StaffFilter, StaffPlayer, StaffPlayers } from '@hardpvp/shared';
import { useState } from 'react';
import { Empty, Person, Quiet, Tabs, ago, clockText } from '../bits.tsx';
import { mark, t } from '../texts.ts';
import { useStaff, useView } from './host.ts';
import { Bolos, PunishMany } from './Punish.tsx';

export const ROLE_NAME: Record<Role, string> = {
  player: mark('Player'),
  helper: mark('Helper'),
  moderator: mark('Moderator'),
  admin: mark('Admin'),
  owner: mark('Owner'),
};

const FILTERS: [StaffFilter, string][] = [
  ['all', mark('All')],
  ['match', mark('In a match')],
  ['server', mark('In the server')],
  ['app', mark('App open')],
  ['noApp', mark('Without the app')],
  ['staff', mark('Staff')],
  ['banned', mark('Has a ban')],
];

export function Players() {
  const [filter, setFilter] = useState<StaffFilter>('all');
  const [pages, setPages] = useState(1);
  const { can } = useStaff();
  /** Whom to punish together. null while nobody is picking. */
  const [picked, setPicked] = useState<Picked[] | null>(null);
  const [asking, setAsking] = useState(false);
  const pick = picked && {
    ids: picked.map((p) => p.id),
    toggle: ({ id, name }: Picked) => setPicked(picked.some((p) => p.id === id) ? picked.filter((p) => p.id !== id) : picked.length < 5 ? [...picked, { id, name }] : picked),
  };
  return (
    <div className="stack">
      {can('bolo') && <Bolos />}
      {can('punishMany') && (
        <div className="row wrap">
          <Quiet onClick={() => setPicked(picked ? null : [])}>{picked ? t('Cancel') : t('Punish several players')}</Quiet>
          {picked && (
            <Quiet danger disabled={picked.length === 0} onClick={() => setAsking(true)}>
              {t('Go on with {n} of 5', { n: picked.length })}
            </Quiet>
          )}
        </div>
      )}
      {asking && picked && (
        <PunishMany
          players={picked}
          onClose={() => {
            setAsking(false);
            setPicked(null);
          }}
        />
      )}
      <Tabs
        label={t('Which players')}
        value={filter}
        options={FILTERS.map(([id, label]) => [id, t(label)] as const)}
        onChange={(next) => {
          setFilter(next);
          setPages(1);
        }}
      />
      <div className="list">
        {Array.from({ length: pages }, (_, page) => (
          <PlayerPage key={`${filter} ${page}`} filter={filter} skip={page * PAGE} pick={pick} onMore={page === pages - 1 ? () => setPages(pages + 1) : undefined} />
        ))}
      </div>
    </div>
  );
}
type Picked = Pick<StaffPlayer, 'id' | 'name'>;
type Picker = { ids: string[]; toggle: (player: Picked) => void } | null;
/** How many players the backend sends at once. */
const PAGE = 40;

function PlayerPage({ filter, skip, pick, onMore }: { filter: StaffFilter; skip: number; pick: Picker; onMore?: () => void }) {
  const { data, error } = useView<StaffPlayers>('players', { filter, skip: String(skip) }, 10_000);
  if (error && !data) return <p className="alarm">{error}</p>;
  if (!data) return <p className="soft">{t('Loading')}</p>;
  if (skip === 0 && data.players.length === 0) return <Empty title={t('Nobody here right now')} />;
  return (
    <div className="list">
      {data.players.map((p) => (
        <Row key={p.id} player={p} pick={pick} />
      ))}
      {data.more && onMore && (
        <div style={{ padding: '.8rem 0' }}>
          <Quiet onClick={onMore}>{t('Show more')}</Quiet>
        </div>
      )}
    </div>
  );
}

/** Whoever fits a search, wherever they are. Somebody in the server who never linked an account is found by name too. */
export function Found({ query }: { query: string }) {
  const { data: panel } = useStaff();
  const { data, error } = useView<StaffPlayers>('players', { q: query }, 10_000);
  const wanted = query.toLowerCase();
  const strangers = panel.players.filter((p) => !p.playerId && (p.robloxId === query || p.robloxName.toLowerCase().includes(wanted)));
  if (error && !data) return <p className="alarm">{error}</p>;
  if (!data) return <p className="soft">{t('Loading')}</p>;
  if (data.players.length + strangers.length === 0) return <p className="soft">{t('No player matches "{query}".', { query })}</p>;
  return (
    <div className="list">
      {data.players.map((p) => (
        <Row key={p.id} player={p} />
      ))}
      {strangers.map((p) => (
        <div className="person" key={p.robloxId}>
          <span className="grow">
            <strong>
              <bdi>{p.robloxName}</bdi>
            </strong>
            <span className="soft" style={{ display: 'block' }}>
              {t('In the server, without an account')}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

function Row({ player: p, pick = null }: { player: StaffPlayer; pick?: Picker }) {
  const { openFile } = useStaff();
  return (
    <Person
      player={p}
      onOpen={() => (pick ? pick.toggle(p) : openFile(p.id))}
      end={
        pick ? (pick.ids.includes(p.id) ? <strong className="alarm">{t('Picked')}</strong> : <span className="faint">{t('Pick')}</span>) :
        <span className="stack" style={{ gap: '.1rem', textAlign: 'end' }}>
          <span className={p.banned ? 'alarm' : p.presence !== 'offline' || p.inServer ? '' : 'soft'}>{p.banned ? t('Has a ban') : whereText(p)}</span>
          {p.role !== 'player' && <span className="faint">{t(ROLE_NAME[p.role])}</span>}
        </span>
      }
    />
  );
}
function whereText(p: StaffPlayer): string {
  if (p.presence === 'match') return t('In a match');
  if (p.presence === 'queue') return t('Searching for a match');
  if (p.inServer) return p.presence === 'offline' ? t('In the server, without the app') : t('In the server');
  return p.presence === 'offline' ? t('Last here {when}', { when: ago(p.lastSeenAt) }) : t('App open');
}

export function appState(p: AdminPlayerRow): string {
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
