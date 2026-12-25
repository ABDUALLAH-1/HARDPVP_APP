import type { Ladder, MatchSummary, PlayerProfile } from '@hardpvp/shared';
import { TextInput } from '@mantine/core';
import { IconArrowLeft, IconCheck, IconPencil, IconUserPlus, IconUsersPlus } from '@tabler/icons-react';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { live } from '../net/live.ts';
import { attempt, go, openProfile, useApp } from '../state.ts';
import { Avatar, Empty, Presence, Quiet, ago, clockText, playerNumber, ratio, barsText } from '../ui/bits.tsx';
import { RankBars, RankIcon, nextRankText } from '../ui/brand.tsx';
import { useLoad } from '../ui/useLoad.ts';

const LADDER_NAME: Record<Ladder, string> = { solo: '1v1', team: '2v2 and 3v3' };
const ROLE: Partial<Record<PlayerProfile['role'], string>> = {
  owner: 'Owner',
  admin: 'Admin',
  moderator: 'Moderator',
  helper: 'Helper',
};

export function Profile() {
  const { me, profileId } = useApp();
  const id = profileId ?? me?.id ?? '';
  const mine = id === me?.id;
  const profile = useLoad(id, () => api.get<{ profile: PlayerProfile }>(`/v1/players/${id}`), 15_000);
  const history = useLoad(id, () => api.get<{ matches: MatchSummary[] }>(`/v1/players/${id}/matches`));
  const p = profile.data?.profile;

  if (!p) {
    return (
      <Empty title={profile.error ? 'This profile did not load' : 'Loading profile'}>
        {profile.error && <span>{profile.error}</span>}
        {profile.error && <Quiet onClick={profile.reload}>Try again</Quiet>}
      </Empty>
    );
  }
  const { stats } = p;
  const figures: [string, string | number][] = [
    ['Wins', stats.wins],
    ['Losses', stats.losses],
    ['Kills', stats.kills],
    ['Deaths', stats.deaths],
    ['K/D', ratio(stats.kills, stats.deaths)],
    ['Best streak', stats.bestStreak],
  ];

  return (
    <div className="scroll stack" style={{ height: '100%', gap: '1.5rem' }}>
      {!mine && (
        <Quiet bare style={{ justifySelf: 'start' }} onClick={() => go('friends')}>
          <IconArrowLeft size="1.1rem" /> Back
        </Quiet>
      )}
      <header className="identity">
        <Avatar src={p.avatarUrl} name={p.name} size="6.4rem" leaning />
        <div>
          <h1>
            {p.name} <span className="faint num" style={{ fontWeight: 500, fontSize: '1.15rem' }}>{playerNumber(p.number)}</span>
          </h1>
          <div className="row" style={{ gap: '1.1rem', margin: '.2rem 0 .3rem' }}>
            <Presence state={p.presence} />
            {ROLE[p.role] && <strong className="brand-text">{ROLE[p.role]}</strong>}
            <span className="faint">Joined {ago(p.joinedAt)}</span>
          </div>
          <Bio text={p.bio} editable={mine} onSaved={profile.reload} />
        </div>
        {!mine && <Actions profile={p} onChange={profile.reload} />}
      </header>

      {p.bannedUntil !== null && <p className="alarm">This player is banned from HARDPVP.</p>}

      <div className="ladders">
        {(['solo', 'team'] as const).map((key) => {
          const l = p.ladders[key];
          return (
            <section className="ladder" key={key}>
              <RankIcon rank={l.rank} size="7rem" />
              <div className="stack" style={{ gap: '.4rem' }}>
                <span className="row between">
                  <strong style={{ fontSize: '1.45rem', lineHeight: 1.1 }}>{l.rank.label}</strong>
                  <span className="soft">{LADDER_NAME[key]}</span>
                </span>
                <RankBars rank={l.rank} />
                <span className="row between num" style={{ lineHeight: 1.3 }}>
                  <span className="soft">{nextRankText(l.rank)}</span>
                  {l.place && (
                    <span className="faint">
                      {l.best.label !== l.rank.label && l.rank.level !== 'hardinet' ? `Best ${l.best.label}, place` : 'Place'} {l.place}
                    </span>
                  )}
                </span>
              </div>
            </section>
          );
        })}
      </div>

      <dl className="figures num" style={{ margin: 0 }}>
        {figures.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <section>
        <h2 style={{ marginBottom: '.4rem' }}>Matches</h2>
        {history.data?.matches.length === 0 && <p className="soft">{mine ? 'Your matches will show here after your first one.' : 'No matches yet.'}</p>}
        <div className="list">{history.data?.matches.map((m) => <MatchLine key={m.id} match={m} />)}</div>
      </section>
      {stats.streetKills + stats.streetDeaths > 0 && (
        <p className="faint num">
          Outside matches: {stats.streetKills} kills, {stats.streetDeaths} deaths. These never move a rank.
        </p>
      )}
    </div>
  );
}

function MatchLine({ match: m }: { match: MatchSummary }) {
  const result = m.won === null ? 'Cancelled' : m.won ? 'Won' : 'Lost';
  return (
    <div className="row num" style={{ padding: '.6rem .4rem', gap: '1.2rem' }}>
      <strong className={m.won ? 'brand-text' : 'soft'} style={{ width: '5rem' }}>
        {result}
      </strong>
      <span className="score" style={{ width: '3.6rem', fontSize: '1.25rem' }}>
        {m.score[0]}:{m.score[1]}
      </span>
      <span className="row grow" style={{ gap: '.4rem' }}>
        <span className="soft">vs</span>
        {m.opponents.map((o) => (
          <button type="button" className="cut" key={o.id} onClick={() => openProfile(o.id)} style={{ fontWeight: 600 }}>
            {o.name}
          </button>
        ))}
      </span>
      <span className="soft" style={{ width: '9.5rem' }}>
        {m.mode} {m.ranked ? 'ranked' : 'unranked'}
      </span>
      <span className="soft cut" style={{ width: '8rem' }}>
        {m.arenaName}
      </span>
      <span className="soft" style={{ width: '4.4rem' }}>
        {m.kills} / {m.deaths}
      </span>
      <span className="soft" style={{ width: '3rem' }}>
        {clockText(m.durationMs)}
      </span>
      <strong style={{ width: '4rem', textAlign: 'right' }}>{m.bars === null ? '' : barsText(m.bars)}</strong>
      <span className="faint" style={{ width: '6rem', textAlign: 'right' }}>
        {ago(m.endedAt)}
      </span>
    </div>
  );
}

function Bio({ text, editable, onSaved }: { text: string; editable: boolean; onSaved: () => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft !== null) {
    const save = async () => {
      if (await attempt(api.patch('/v1/me', { bio: draft }), 'Saved')) {
        setDraft(null);
        onSaved();
      }
    };
    return (
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <TextInput className="grow" size="sm" maxLength={160} autoFocus value={draft} aria-label="About you" onChange={(e) => setDraft(e.currentTarget.value)} />
        <Quiet type="submit">
          <IconCheck size="1.1rem" /> Save
        </Quiet>
      </form>
    );
  }
  if (!editable) return <p className="soft">{text}</p>;
  return (
    <button type="button" className="soft row" style={{ gap: '.45rem' }} onClick={() => setDraft(text)}>
      {text || 'Write something about you'} <IconPencil size="1rem" />
    </button>
  );
}

function Actions({ profile: p, onChange }: { profile: PlayerProfile; onChange: () => void }) {
  const ask = (work: Promise<void>, done?: string) => void attempt(work, done).then(onChange);
  return (
    <div className="stack" style={{ gap: '.45rem' }}>
      {p.relation === 'none' && (
        <Quiet onClick={() => ask(live.ask({ t: 'friend.add', playerId: p.id }), 'Friend request sent')}>
          <IconUserPlus size="1.1rem" /> Add friend
        </Quiet>
      )}
      {p.relation === 'received' && (
        <Quiet onClick={() => ask(live.ask({ t: 'friend.accept', playerId: p.id }), `You and ${p.name} are friends`)}>
          <IconUserPlus size="1.1rem" /> Accept request
        </Quiet>
      )}
      {p.presence !== 'offline' && (
        <Quiet onClick={() => ask(live.ask({ t: 'party.invite', playerId: p.id }), `Invited ${p.name}`)}>
          <IconUsersPlus size="1.1rem" /> Invite to party
        </Quiet>
      )}
      {(p.relation === 'friends' || p.relation === 'sent') && (
        <Quiet danger={p.relation === 'friends'} onClick={() => ask(live.ask({ t: 'friend.remove', playerId: p.id }))}>
          {p.relation === 'friends' ? 'Remove friend' : 'Take back request'}
        </Quiet>
      )}
    </div>
  );
}
