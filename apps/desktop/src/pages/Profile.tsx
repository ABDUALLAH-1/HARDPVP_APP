import type { Ladder, MatchSummary, PlayerProfile } from '@hardpvp/shared';
import { TextInput } from '@mantine/core';
import { IconArrowLeft, IconCheck, IconPencil, IconUserPlus, IconUsersPlus } from '@tabler/icons-react';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { live } from '../net/live.ts';
import { attempt, go, openProfile, useApp } from '../state.ts';
import { Avatar, Body, Copy, Empty, PlayerName, Presence, Quiet, ago, clockText, ratio, barsText } from '../ui/bits.tsx';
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
      <div className="padded">
        <Empty title={profile.error ? 'This profile did not load' : 'Loading profile'}>
          {profile.error && <span>{profile.error}</span>}
          {profile.error && <Quiet onClick={profile.reload}>Try again</Quiet>}
        </Empty>
      </div>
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
    <div className="profile">
      <div className="figure">
        <span className="pane" />
        <Body src={p.bodyUrl} height="var(--figure)" />
      </div>
      <div className="scroll stack" style={{ gap: '1.5rem' }}>
        {!mine && (
          <Quiet bare style={{ justifySelf: 'start' }} onClick={() => go('friends')}>
            <IconArrowLeft size="1.1rem" /> Back
          </Quiet>
        )}
        <header className="identity">
          <Avatar src={p.avatarUrl} name={p.name} size="var(--face)" />
          <div className="grow">
            <PlayerName player={p} size="big" />
            <div className="row" style={{ gap: '1.1rem', margin: '.4rem 0 .1rem' }}>
              <Presence state={p.presence} />
              {ROLE[p.role] && <strong className="brand-text">{ROLE[p.role]}</strong>}
              <span className="faint">Joined {ago(p.joinedAt)}</span>
            </div>
          </div>
          {!mine && <Actions profile={p} onChange={profile.reload} />}
        </header>
        <Bio text={p.bio} editable={mine} onSaved={profile.reload} />

        {p.bannedUntil !== null && <p className="alarm">This player is banned from HARDPVP.</p>}

        <div className="ladders">
          {(['solo', 'team'] as const).map((key) => {
            const l = p.ladders[key];
            return (
              <section className="ladder" key={key}>
                <RankIcon rank={l.rank} size="var(--badge)" />
                <div className="stack" style={{ gap: '.4rem' }}>
                  <span className="row between">
                    <strong style={{ fontSize: '1.15rem', lineHeight: 1.1, whiteSpace: 'nowrap' }}>{l.rank.label}</strong>
                    <span className="soft cut">{LADDER_NAME[key]}</span>
                  </span>
                  <RankBars rank={l.rank} />
                  <span className="row between num" style={{ lineHeight: 1.3, flexWrap: 'wrap', gap: '0 .75rem' }}>
                    <span className="soft">{nextRankText(l.rank)}</span>
                    {l.place && <span className="faint">Place {l.place}</span>}
                  </span>
                  {l.place && l.best.label !== l.rank.label && l.rank.level !== 'hardinet' && (
                    <span className="faint" style={{ lineHeight: 1.3 }}>
                      Best {l.best.label}
                    </span>
                  )}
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

        {p.discord && (
          <section>
            <p className="faint" style={{ marginBottom: '.4rem' }}>
              {mine ? 'Only you and staff see your Discord account' : 'Only staff and this player see their Discord account'}
            </p>
            <div className="copies">
              <Copy label="ID" value={String(p.number)} />
              {p.discord.username && <Copy label="Discord username" value={p.discord.username} />}
              <Copy label="Discord ID" value={p.discord.id} />
            </div>
          </section>
        )}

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
    </div>
  );
}

function MatchLine({ match: m }: { match: MatchSummary }) {
  const result = m.won === null ? 'Cancelled' : m.won ? 'Won' : 'Lost';
  return (
    <div className="row num" style={{ padding: '.55rem .4rem', gap: '1rem' }}>
      <strong className={m.won ? 'brand-text' : 'soft'} style={{ width: '4.6rem' }}>
        {result}
      </strong>
      <span className="score" style={{ width: '3rem', fontSize: '1.25rem' }}>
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
      <span className="where" style={{ width: '9rem', lineHeight: 1.25 }}>
        <span className="soft cut" style={{ display: 'block' }}>
          {m.mode} {m.ranked ? 'ranked' : 'unranked'}
        </span>
        <span className="faint cut" style={{ display: 'block' }}>
          {m.arenaName}, {clockText(m.durationMs)}
        </span>
      </span>
      <span className="soft" style={{ width: '3.2rem' }} aria-label={`${m.kills} kills, ${m.deaths} deaths`}>
        {m.kills} / {m.deaths}
      </span>
      <span style={{ width: '5.4rem', textAlign: 'right', lineHeight: 1.25 }}>
        <strong style={{ display: 'block' }}>{m.bars === null ? '' : barsText(m.bars)}</strong>
        <span className="faint">{ago(m.endedAt)}</span>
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
