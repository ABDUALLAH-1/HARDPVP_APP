import { LEVELS, LEVEL_LABEL, type AdminPlayerRow, type PlayerCard, type PlayerProfile } from '@hardpvp/shared';
import { Modal, Select, TextInput } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { useState, type ReactNode } from 'react';
import { api } from '../net/api.ts';
import { openProfile } from '../state.ts';
import { Avatar, Copy, Person, Quiet, clockText } from '../ui/bits.tsx';
import { useLoad } from '../ui/useLoad.ts';
import type { StaffProps } from './Staff.tsx';

export function Players(props: StaffProps) {
  const { data, can, act } = props;
  const [text, setText] = useState('');
  const [query] = useDebouncedValue(text.trim(), 250);
  const [asking, setAsking] = useState<{ kind: 'kick' | 'ban' | 'link' | 'rank'; id: string; name: string } | null>(null);
  const found = useLoad(query, async () =>
    query ? (await api.get<{ players: PlayerCard[] }>(`/v1/players?q=${encodeURIComponent(query)}`)).players : [],
  );

  return (
    <div className="stack" style={{ gap: '1.8rem' }}>
      <section className="stack">
        <h2>Find a player</h2>
        <TextInput placeholder="Name, ID, Discord username or Discord ID" aria-label="Find a player" value={text} onChange={(e) => setText(e.currentTarget.value)} style={{ maxWidth: '24rem' }} />
        <div className="list">
          {found.data?.map((p) => {
            const here = data.players.find((row) => row.playerId === p.id);
            return (
              <div key={p.id} style={{ paddingBottom: '.7rem' }}>
                <Person player={p} onOpen={() => openProfile(p.id)} />
                {can('moderator') && (
                  <Account
                    id={p.id}
                    {...props}
                    onBan={() => setAsking({ kind: 'ban', id: p.id, name: p.name })}
                    onRank={() => setAsking({ kind: 'rank', id: p.id, name: p.name })}
                  >
                    {here && <GameActions player={here} {...props} onKick={() => setAsking({ kind: 'kick', id: here.robloxId, name: p.name })} />}
                  </Account>
                )}
              </div>
            );
          })}
          {query && found.data?.length === 0 && <p className="soft">No player matches "{query}".</p>}
        </div>
      </section>
      <section>
        <h2>In the server</h2>
        {data.players.length === 0 && <p className="soft">Nobody is in the server.</p>}
        <table className="data">
          <tbody>
            {data.players.map((p) => (
              <Row key={p.robloxId} player={p} {...props} onKick={() => setAsking({ kind: 'kick', id: p.robloxId, name: p.robloxName })} onLink={() => setAsking({ kind: 'link', id: p.robloxId, name: p.robloxName })} />
            ))}
          </tbody>
        </table>
      </section>
      {asking?.kind === 'link' && <LinkByHand robloxId={asking.id} name={asking.name} onClose={() => setAsking(null)} act={act} />}
      {asking?.kind === 'rank' && <SetRank playerId={asking.id} name={asking.name} onClose={() => setAsking(null)} act={act} />}
      {(asking?.kind === 'kick' || asking?.kind === 'ban') && <Reason {...asking} kind={asking.kind} onClose={() => setAsking(null)} act={act} />}
    </div>
  );
}

function Row({ player: p, data, can, act, onKick, onLink }: { player: AdminPlayerRow; onKick: () => void; onLink: () => void } & StaffProps) {
  const staff = { helper: 'Helper', moderator: 'Moderator', admin: 'Admin', owner: 'Owner', player: '' }[p.role];
  return (
    <tr>
      <td>
        <button type="button" className="row" disabled={!p.playerId} onClick={() => openProfile(p.playerId!)}>
          <Avatar src={p.avatarUrl} name={p.robloxName} size="2rem" />
          <span>
            <strong>{p.robloxName}</strong> <span className="faint">{staff}</span>
          </span>
        </button>
      </td>
      <td className={p.hasApp ? 'soft' : 'alarm'}>
        {p.hasApp ? (p.inMatch ? 'In a match' : 'App open') : p.kickAt ? `No app, kick in ${clockText(p.kickAt - Date.now())}` : 'No app'}
      </td>
      <td className="soft">{p.location?.label}</td>
      <td className="right">
        {can('moderator') && (
          <span className="row" style={{ gap: '.35rem', justifyContent: 'end' }}>
            {can('admin') && !p.playerId && <Quiet onClick={onLink}>Link</Quiet>}
            <GameActions player={p} data={data} act={act} onKick={onKick} />
          </span>
        )}
      </td>
    </tr>
  );
}

/** What staff can do to someone who is in the Game Server right now. */
function GameActions({ player: p, data, act, onKick }: { player: AdminPlayerRow; onKick: () => void } & Pick<StaffProps, 'data' | 'act'>) {
  const id = p.robloxId;
  return (
    <>
      <Quiet onClick={() => void act('heal', { robloxId: id }, 'Heal is waiting in line')}>Heal</Quiet>
      {data.settings.hub && !p.inMatch && (
        <Quiet onClick={() => void act('teleport', { robloxId: id, to: { kind: 'hub' } }, 'Teleport is waiting in line')}>To the hub</Quiet>
      )}
      <Quiet danger onClick={onKick}>
        Kick
      </Quiet>
    </>
  );
}

function Account({ id, can, act, onBan, onRank, children }: { id: string; onBan: () => void; onRank: () => void; children?: ReactNode } & StaffProps) {
  const { data, reload } = useLoad(id, () => api.get<{ profile: PlayerProfile }>(`/v1/players/${id}`));
  const profile = data?.profile;
  const banned = profile?.bannedUntil != null;
  return (
    <span className="row" style={{ gap: '.35rem', flexWrap: 'wrap', paddingLeft: '3.6rem' }}>
      {profile?.discord && (
        <span className="copies" style={{ width: '100%', marginBottom: '.2rem' }}>
          <Copy label="ID" value={String(profile.number)} />
          {profile.discord.username && <Copy label="Discord username" value={profile.discord.username} />}
          <Copy label="Discord ID" value={profile.discord.id} />
        </span>
      )}
      {children}
      <Quiet onClick={() => void act('clearPenalty', { playerId: id }, 'Search delay removed')}>Clear search delay</Quiet>
      {can('admin') &&
        (banned ? (
          <Quiet onClick={() => void act('unban', { playerId: id }, 'Ban lifted').then(reload)}>Lift ban</Quiet>
        ) : (
          <Quiet danger onClick={onBan}>
            Ban
          </Quiet>
        ))}
      {can('owner') && <Quiet onClick={onRank}>Set rank</Quiet>}
      {can('owner') && <Quiet onClick={() => void act('unlinkRoblox', { playerId: id }, 'Roblox unlinked').then(reload)}>Unlink Roblox</Quiet>}
    </span>
  );
}

/** For when the code does not reach a player and staff know who they are. */
function LinkByHand({ robloxId, name, onClose, act }: { robloxId: string; name: string; onClose: () => void } & Pick<StaffProps, 'act'>) {
  const [number, setNumber] = useState('');
  const value = Number(number.replace(/^#/, ''));
  return (
    <Modal opened onClose={onClose} title={`Link ${name}`}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void act('linkRoblox', { robloxId, number: value }, `${name} is linked`).then((ok) => ok && onClose());
        }}
      >
        <TextInput
          label="Their HARDPVP ID"
          description="Shown in their app while they are not linked yet. Only do this if you are sure it is them."
          placeholder="#507"
          value={number}
          autoFocus
          onChange={(e) => setNumber(e.currentTarget.value)}
        />
        <Quiet type="submit" disabled={!Number.isInteger(value) || value < 1}>
          Link
        </Quiet>
      </form>
    </Modal>
  );
}

const RANKS = LEVELS.flatMap((level) =>
  level === 'hardinet' ? [] : [1, 2, 3].map((tier) => ({ value: `${level} ${tier}`, label: `${LEVEL_LABEL[level]} ${'I'.repeat(tier)}` })),
);
/** To put a wrong result right. HARDINET is missing because only the leaderboard hands it out. */
function SetRank({ playerId, name, onClose, act }: { playerId: string; name: string; onClose: () => void } & Pick<StaffProps, 'act'>) {
  const [ladder, setLadder] = useState('solo');
  const [rank, setRank] = useState<string | null>(null);
  return (
    <Modal opened onClose={onClose} title={`Set the rank of ${name}`}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const [level, tier] = rank!.split(' ');
          void act('setRank', { playerId, ladder, level, tier: Number(tier) }, `${name} has a new rank`).then((ok) => ok && onClose());
        }}
      >
        <Select label="Ladder" value={ladder} onChange={(v) => setLadder(v!)} data={[{ value: 'solo', label: '1v1' }, { value: 'team', label: '2v2 and 3v3' }]} />
        <Select label="New rank" description="They start it with no bars filled." placeholder="Pick a rank" value={rank} onChange={setRank} data={RANKS} searchable />
        <Quiet type="submit" disabled={!rank}>
          Set rank
        </Quiet>
      </form>
    </Modal>
  );
}

function Reason({ kind, id, name, onClose, act }: { kind: 'kick' | 'ban'; id: string; name: string; onClose: () => void } & Pick<StaffProps, 'act'>) {
  const [reason, setReason] = useState('');
  const [hours, setHours] = useState('24');
  const send = async () => {
    const ok =
      kind === 'kick'
        ? await act('kick', { robloxId: id, reason }, 'Kick is waiting in line')
        : await act('ban', { playerId: id, reason, hours: hours === 'forever' ? null : Number(hours) }, `${name} is banned`);
    if (ok) onClose();
  };
  return (
    <Modal opened onClose={onClose} title={kind === 'kick' ? `Kick ${name}` : `Ban ${name}`}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <TextInput label="Reason" description="The player sees this." value={reason} maxLength={120} autoFocus onChange={(e) => setReason(e.currentTarget.value)} />
        {kind === 'ban' && (
          <Select
            label="For how long"
            value={hours}
            onChange={(v) => setHours(v!)}
            data={[
              { value: '1', label: '1 hour' },
              { value: '24', label: '1 day' },
              { value: '168', label: '1 week' },
              { value: '720', label: '30 days' },
              { value: 'forever', label: 'For good' },
            ]}
          />
        )}
        <Quiet danger type="submit" disabled={reason.trim().length < 2}>
          {kind === 'kick' ? 'Kick' : 'Ban'}
        </Quiet>
      </form>
    </Modal>
  );
}
