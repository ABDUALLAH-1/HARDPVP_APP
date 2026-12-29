import { cosmetic, rules, type Ladder, type MatchSummary, type PlayerProfile } from '@hardpvp/shared';
import {
  Ask,
  Avatar,
  Body,
  Copy,
  Empty,
  PlayerName,
  Presence,
  Quiet,
  TextBox,
  ago,
  barsText,
  clockText,
  count,
  facts,
  listText,
  mark,
  rankText,
  ratio,
  t,
  useLoad,
} from '@hardpvp/ui';
import { ArrowLeft, Ban, Check, Flag, Pencil, Star, UserPlus, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { live } from '../net/live.ts';
import { attempt, dress, go, openMatch, openProfile, useApp } from '../state.ts';
import { ChallengeButton } from '../ui/Challenges.tsx';
import { RateStaff } from '../ui/RateStaff.tsx';
import { ReportPlayer } from '../ui/ReportPlayer.tsx';
import { PanelPicture } from '../ui/art.tsx';
import { Cover } from '../ui/look.tsx';
import { RankBars, RankIcon, nextRankText } from '../ui/ranks.tsx';
import { MatchPage } from './Match.tsx';
import { Dressing, dressed } from './Looks.tsx';
import { Badges, Missions } from './Missions.tsx';
import { OwnWarnings } from './Record.tsx';
import { Trends } from './Trends.tsx';

const LADDER_NAME: Record<Ladder, string> = { solo: '1v1', team: mark('2v2 and 3v3') };
const ROLE: Partial<Record<PlayerProfile['role'], string>> = {
  owner: mark('Owner'),
  admin: mark('Admin'),
  moderator: mark('Moderator'),
  helper: mark('Helper'),
};

export function Profile() {
  const matchId = useApp((s) => s.matchId);
  return matchId ? <MatchPage id={matchId} /> : <PlayerPage />;
}

function PlayerPage() {
  const { me, profileId, dressing } = useApp();
  const id = profileId ?? me?.id ?? '';
  const mine = id === me?.id;
  const profile = useLoad(id, () => api.get<{ profile: PlayerProfile }>(`/v1/players/${id}`), 15_000);
  const history = useLoad(id, () => api.get<{ matches: MatchSummary[] }>(`/v1/players/${id}/matches`));
  const p = profile.data?.profile;

  if (!p) {
    return (
      <div className="padded">
        <Empty title={profile.error ? t('This profile did not load') : t('Loading profile')}>
          {profile.error && <span>{profile.error}</span>}
          {profile.error && <Quiet onClick={profile.reload}>{t('Try again')}</Quiet>}
        </Empty>
      </div>
    );
  }
  const { stats } = p;
  const wardrobe = mine && me?.card ? me.wardrobe : undefined;
  if (dressing && wardrobe) {
    const items = dressing.trying ? (rules.bundles.find((b) => b.id === dressing.trying)?.items ?? [dressing.trying]).flatMap((one) => cosmetic(one) ?? []) : [];
    return (
      <div className="profile">
        <div className="figure">
          <span className="pane">
            <PanelPicture id={dressed(me!.card!, wardrobe, items).panel} />
          </span>
          <Body src={p.bodyUrl} height="var(--figure)" />
        </div>
        <div className="scroll">
          <Dressing me={me!} card={me!.card!} wardrobe={wardrobe} trying={dressing.trying} />
        </div>
      </div>
    );
  }
  const figures: [string, string | number][] = [
    [t('Wins'), stats.wins],
    [t('Losses'), stats.losses],
    [t('Kills'), stats.kills],
    [t('Deaths'), stats.deaths],
    [t('K/D'), ratio(stats.kills, stats.deaths)],
    [t('Best streak'), stats.bestStreak],
  ];

  return (
    <div className="profile">
      <div className="figure">
        <span className="pane">
          <PanelPicture id={p.panel ?? null} />
        </span>
        <Body src={p.bodyUrl} height="var(--figure)" />
      </div>
      <div className="scroll stack" style={{ gap: '1.5rem' }}>
        {!mine && (
          <Quiet bare style={{ justifySelf: 'start' }} onClick={() => go('friends')}>
            <ArrowLeft className="turns" size="1.1rem" /> {t('Back')}
          </Quiet>
        )}
        <Cover banner={p.banner ?? null}>
          <header className="identity">
            <Avatar src={p.avatarUrl} name={p.name} size="5rem" frame={p.look?.frame} />
            <div className="grow">
              <PlayerName player={p} size="big" dressed />
              <div className="row" style={{ gap: '1.1rem', margin: '.4rem 0 .1rem' }}>
                <Presence state={p.presence} />
                {ROLE[p.role] && <strong className="brand-text">{t(ROLE[p.role]!)}</strong>}
                <span className="faint">{t('Joined {when}', { when: ago(p.joinedAt) })}</span>
              </div>
            </div>
            {mine ? wardrobe && <Quiet onClick={() => dress()}>{t('Customize')}</Quiet> : <Actions profile={p} onChange={profile.reload} />}
          </header>
        </Cover>
        <Bio text={p.bio} editable={mine} onSaved={profile.reload} />

        {p.bannedUntil !== null && <p className="alarm">{t('This player is banned from HARDPVP.')}</p>}
        {p.badges?.length > 0 && <Badges earned={p.badges} />}
        {mine && <OwnWarnings />}
        {mine && <Missions />}

        <div className="ladders">
          {(['solo', 'team'] as const).map((key) => {
            const l = p.ladders[key];
            return (
              <section className="ladder" key={key}>
                <RankIcon rank={l.rank} size="5rem" />
                <div className="stack" style={{ gap: '.4rem' }}>
                  <span className="row between">
                    <strong style={{ fontSize: '1.3rem', lineHeight: 1.1, whiteSpace: 'nowrap' }}>{rankText(l.rank)}</strong>
                    <span className="soft cut">{t(LADDER_NAME[key])}</span>
                  </span>
                  <RankBars rank={l.rank} />
                  <span className="row between num" style={{ lineHeight: 1.3, whiteSpace: 'nowrap' }}>
                    <span className="soft">{nextRankText(l.rank)}</span>
                    {l.place && <span className="faint">{t('Place {n}', { n: l.place })}</span>}
                  </span>
                  {l.place && l.best.label !== l.rank.label && l.rank.level !== 'hardinet' && (
                    <span className="faint" style={{ lineHeight: 1.3 }}>
                      {t('Best {rank}', { rank: l.best.label })}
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
              {mine ? t('Only you and staff see your Discord account') : t('Only staff and this player see their Discord account')}
            </p>
            <div className="copies">
              <Copy label={t('ID')} value={String(p.number)} />
              {p.discord.username && <Copy label={t('Discord username')} value={p.discord.username} />}
              <Copy label={t('Discord ID')} value={p.discord.id} />
            </div>
          </section>
        )}

        <Trends playerId={p.id} mine={mine} />

        <section>
          <h2 style={{ marginBottom: '.4rem' }}>{t('Matches')}</h2>
          {history.data?.matches.length === 0 && <p className="soft">{mine ? t('Your matches will show here after your first one.') : t('No matches yet.')}</p>}
          <div className="list">{history.data?.matches.map((m) => <MatchLine key={m.id} match={m} />)}</div>
        </section>
        {stats.streetKills + stats.streetDeaths > 0 && (
          <p className="faint num">
            {t('Outside matches: {kills} kills, {deaths} deaths. These never move a rank.', { kills: stats.streetKills, deaths: stats.streetDeaths })}
          </p>
        )}
      </div>
    </div>
  );
}

function MatchLine({ match: m }: { match: MatchSummary }) {
  const result = m.won === null ? t('Cancelled') : m.won ? t('Won') : t('Lost');
  return (
    <div className="row num match-line">
      <button type="button" className={m.won ? 'brand-text' : 'soft'} style={{ width: '4.6rem', textAlign: 'start', fontWeight: 700 }} aria-label={t('Open the match against {names}', { names: listText(m.opponents.map((o) => o.name)) })} onClick={() => openMatch(m.id)}>
        {result}
      </button>
      <span className="score" style={{ width: '3rem', fontSize: '1.25rem' }}>
        <bdi>
          {m.score[0]}:{m.score[1]}
        </bdi>
      </span>
      <span className="row grow" style={{ gap: '.4rem' }}>
        <span className="soft">{t('vs')}</span>
        {m.opponents.map((o) => (
          <button type="button" className="cut" key={o.id} onClick={() => openProfile(o.id)} style={{ fontWeight: 600 }}>
            <bdi>{o.name}</bdi>
          </button>
        ))}
      </span>
      <span style={{ width: '9rem', lineHeight: 1.25 }}>
        <span className="soft cut" style={{ display: 'block' }}>
          {m.friendly ? t('{mode} between friends', { mode: m.mode }) : m.ranked ? t('{mode} ranked', { mode: m.mode }) : t('{mode} unranked', { mode: m.mode })}
        </span>
        <span className="faint cut" style={{ display: 'block' }}>
          {facts(m.arenaName, clockText(m.durationMs))}
        </span>
      </span>
      <span className="soft" style={{ width: '3.2rem' }} aria-label={facts(count(m.kills, '{n} kill', '{n} kills'), count(m.deaths, '{n} death', '{n} deaths'))}>
        <bdi>
          {m.kills} / {m.deaths}
        </bdi>
      </span>
      <span style={{ width: '5.4rem', textAlign: 'end', lineHeight: 1.25 }}>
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
      if (await attempt(api.patch('/v1/me', { bio: draft }), t('Saved'))) {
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
        <TextBox className="grow" maxLength={160} autoFocus value={draft} name={t('About you')} onChange={setDraft} />
        <Quiet type="submit">
          <Check size="1.1rem" /> {t('Save')}
        </Quiet>
      </form>
    );
  }
  if (!editable) return (
      <p className="soft">
        <bdi>{text}</bdi>
      </p>
    );
  return (
    <button type="button" className="soft row" style={{ gap: '.45rem' }} onClick={() => setDraft(text)}>
      {text ? <bdi>{text}</bdi> : t('Write something about you')} <Pencil size="1rem" />
    </button>
  );
}

function Actions({ profile: p, onChange }: { profile: PlayerProfile; onChange: () => void }) {
  const [reporting, setReporting] = useState(false);
  const [rating, setRating] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const block = (on: boolean) => live.ask({ t: 'player.block', playerId: p.id, on });
  const ask = (work: Promise<void>, done?: string) => void attempt(work, done).then(onChange);
  return (
    <div className="stack" style={{ gap: '.45rem' }}>
      {p.relation === 'none' && (
        <Quiet onClick={() => ask(live.ask({ t: 'friend.add', playerId: p.id }), t('Friend request sent'))}>
          <UserPlus size="1.1rem" /> {t('Add friend')}
        </Quiet>
      )}
      {p.relation === 'received' && (
        <Quiet onClick={() => ask(live.ask({ t: 'friend.accept', playerId: p.id }), t('You and {name} are friends', { name: p.name }))}>
          <UserPlus size="1.1rem" /> {t('Accept request')}
        </Quiet>
      )}
      {p.relation !== 'blocked' && <ChallengeButton player={p} presence={p.presence} />}
      {p.presence !== 'offline' && p.relation !== 'blocked' && (
        <Quiet onClick={() => ask(live.ask({ t: 'party.invite', playerId: p.id }), t('Invited {name}', { name: p.name }))}>
          <UsersRound size="1.1rem" /> {t('Invite to party')}
        </Quiet>
      )}
      {(p.relation === 'friends' || p.relation === 'sent') && (
        <Quiet danger={p.relation === 'friends'} onClick={() => ask(live.ask({ t: 'friend.remove', playerId: p.id }))}>
          {p.relation === 'friends' ? t('Remove friend') : t('Take back request')}
        </Quiet>
      )}
      <Quiet bare onClick={() => setReporting(true)}>
        <Flag size="1.1rem" /> {t('Report')}
      </Quiet>
      {p.role !== 'player' && (
        <Quiet bare onClick={() => setRating(true)}>
          <Star size="1.1rem" /> {t('Rate')}
        </Quiet>
      )}
      {p.relation === 'blocked' ? (
        <Quiet onClick={() => ask(block(false), t('{name} is not blocked any more', { name: p.name }))}>{t('Unblock')}</Quiet>
      ) : (
        <Quiet bare onClick={() => setBlocking(true)}>
          <Ban size="1.1rem" /> {t('Block')}
        </Quiet>
      )}
      {blocking && (
        <Ask
          title={t('Block {name}?', { name: p.name })}
          button={t('Block')}
          danger
          onSend={() => attempt(block(true), t('{name} is blocked', { name: p.name })).then((ok) => (onChange(), ok))}
          onClose={() => setBlocking(false)}
        >
          <p className="soft">{t('You will not see their challenges, party invites or friend requests, and you will not hear them. They are not told. You can still meet them in a match.')}</p>
        </Ask>
      )}
      {rating && <RateStaff player={p} onClose={() => setRating(false)} />}
      {reporting && <ReportPlayer players={[p]} matchId={null} picture={!!p.banner && 'url' in p.banner} onClose={() => setReporting(false)} />}
    </div>
  );
}
