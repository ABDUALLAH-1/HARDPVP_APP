import { OWN_BANNER, allCosmetics, type Cosmetic, type AdminAction, type AdminInput } from '@hardpvp/shared';
import type { BanRecord, MatchSummary, PlayerFile, Punishment, ServerLogRow, StaffNote, StarEntry, Warning } from '@hardpvp/shared';
import { ArrowLeft } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Avatar, Copy, Empty, PlayerName, Presence, Quiet, StaffRoleName, ago, barsText, clockText, rankText, ratio } from '../bits.tsx';
import { LongText } from '../controls.tsx';
import { COSMETIC_PART } from '../cosmetics.ts';
import { StarRow, bigNumber } from '../stars.tsx';
import { dateText, facts, listText, mark, t } from '../texts.ts';
import { BannerPicture, ChangeNumber, CorrectStats, GiveCosmetic, GiveStars, Reason, SetRank, Warn } from './dialogs.tsx';
import { useStaff, useView } from './host.ts';
import { modeText } from './Live.tsx';
import { LogRow } from './Logs.tsx';
import { PunishmentRow, TakeBack, TeamBan } from './Punish.tsx';
import { InServer } from './Players.tsx';
import { AppealRow, ReportRow } from './Reports.tsx';
import { EvidenceLinks } from './Why.tsx';

/** Everything staff know about one player. */
export function PlayerFilePage({ playerId, onBack }: { playerId: string; onBack: () => void }) {
  const { data: file, error, reload } = useView('file', { playerId }, 10_000);
  return (
    <div className="stack" style={{ gap: '1.8rem' }}>
      <div>
        <Quiet onClick={onBack}>
          <ArrowLeft size="1.05rem" className="turns" /> {t('Back')}
        </Quiet>
      </div>
      {file ? <File file={file} reload={reload} /> : <Empty title={error ?? t('Loading')} />}
    </div>
  );
}

function File({ file, reload }: { file: PlayerFile; reload: () => void }) {
  const { data, can, act, host, openFile } = useStaff();
  const { profile: p, ban, points, limit } = file;
  const [asking, setAsking] = useState<'warn' | 'ban' | 'kick' | 'rank' | 'stats' | 'number' | 'stars' | 'cosmetics' | 'banner' | 'teamBan' | 'unban' | null>(null);
  const [undoing, setUndoing] = useState<Warning | null>(null);
  const close = () => {
    setAsking(null);
    reload();
  };
  const run = <A extends AdminAction>(action: A, input: AdminInput<A>, done: string) => () => void act(action, input, done).then(reload);
  const here = data.players.find((row) => row.playerId === p.id);
  const playerId = p.id;
  return (
    <>
      <header className="entry" style={{ gap: '1.2rem', padding: 0 }}>
        <Avatar src={p.avatarUrl} name={p.name} size="4.4rem" leaning />
        <span className="grow stack" style={{ gap: '.35rem' }}>
          <PlayerName player={p} size="big" />
          <span className="row wrap" style={{ gap: '.4rem 1.1rem' }}>
            <Presence state={p.presence} />
            {p.staffRole && <StaffRoleName role={p.staffRole} />}
            {p.presence === 'offline' && <span className="soft">{t('Last here {when}', { when: ago(file.lastSeenAt) })}</span>}
            <span className="soft">{t('Joined {date}', { date: dateText(p.joinedAt, { dateStyle: 'medium' }) })}</span>
          </span>
        </span>
        <span className="copies">
          <Copy label={t('ID')} value={String(p.number)} />
          {file.robloxId && <Copy label={t('Roblox ID')} value={file.robloxId} />}
          {p.discord?.username && <Copy label={t('Discord username')} value={p.discord.username} />}
          {p.discord && <Copy label={t('Discord ID')} value={p.discord.id} />}
        </span>
      </header>

      <div className="stack">
        {ban && (
          <p className="alarm">
            {ban.until
              ? t('Banned until {date} by {name}: {reason}', { date: dateText(ban.until), name: ban.by, reason: ban.reason })
              : t('Banned for good by {name}: {reason}', { name: ban.by, reason: ban.reason })}
          </p>
        )}
        {file.cooldownUntil && <p className="soft">{t('Cannot search for {time} because they left a match.', { time: clockText(file.cooldownUntil - Date.now()) })}</p>}
        <p className={points > 0 ? '' : 'soft'}>{t('{points} of {limit} warning points', { points, limit })}</p>
        <span className="deeds-row">
          {can('warn') && <Quiet onClick={() => setAsking('warn')}>{t('Warn')}</Quiet>}
          {can('ban') && !ban && (
            <Quiet danger onClick={() => setAsking('ban')}>
              {t('Ban')}
            </Quiet>
          )}
          {can('unban') && ban && <Quiet onClick={() => setAsking('unban')}>{t('Lift ban')}</Quiet>}
          {can('teamBan') && file.robloxId && <Quiet onClick={() => setAsking('teamBan')}>{t('Team Ban')}</Quiet>}
          {can('clearPenalty') && file.cooldownUntil && (
            <Quiet onClick={run('clearPenalty', { playerId }, t('Search delay removed'))}>{t('Clear search delay')}</Quiet>
          )}
          {can('setRank') && <Quiet onClick={() => setAsking('rank')}>{t('Set rank')}</Quiet>}
          {can('adjustStats') && <Quiet onClick={() => setAsking('stats')}>{t('Correct kills and deaths')}</Quiet>}
          {can('changeNumber') && <Quiet onClick={() => setAsking('number')}>{t('Change ID')}</Quiet>}
          {can('giveStars') && <Quiet onClick={() => setAsking('stars')}>{t('Hard Stars')}</Quiet>}
          {can('giveCosmetics') && <Quiet onClick={() => setAsking('cosmetics')}>{t('Store items')}</Quiet>}
          {can('removeBanner') && <Quiet onClick={() => setAsking('banner')}>{t('Profile banner picture')}</Quiet>}
          {can('unlinkRoblox') && file.robloxId && <Quiet onClick={run('unlinkRoblox', { playerId }, t('Roblox unlinked'))}>{t('Unlink Roblox')}</Quiet>}
          {host.openProfile && <Quiet onClick={() => host.openProfile!(playerId)}>{t('Open profile')}</Quiet>}
          {here && <InServer player={here} onKick={() => setAsking('kick')} />}
        </span>
      </div>

      <dl className="figures num" style={{ margin: 0, gridTemplateColumns: 'repeat(auto-fit, minmax(7rem, auto))' }}>
        {(
          [
            ['1v1', rankText(p.ladders.solo.rank)],
            [t('2v2 and 3v3'), rankText(p.ladders.team.rank)],
            ...(file.skill.solo ? [[t('Skill in 1v1'), Math.round(file.skill.solo.rating)] as const] : []),
            ...(file.skill.team ? [[t('Skill in teams'), Math.round(file.skill.team.rating)] as const] : []),
            [t('Wins'), p.stats.wins],
            [t('Losses'), p.stats.losses],
            [t('K/D'), ratio(p.stats.kills, p.stats.deaths)],
            [t('Kills and deaths'), `${p.stats.kills} / ${p.stats.deaths}`],
            [t('Street kills and deaths'), `${p.stats.streetKills} / ${p.stats.streetDeaths}`],
            [t('Hard Stars'), bigNumber(file.stars.balance)],
          ] as const
        ).map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <div className="staff">
        <Section title={t('Warnings')} empty={t('No warnings.')} rows={file.warnings}>
          {(w: Warning) => (
            <Entry key={w.id} at={w.at} by={w.by.name} faded={w.state !== 'counts'}>
              <p><bdi>{w.reason}</bdi></p>
              <p className="soft">
                {t('Points: {points}', { points: w.points })}
                {w.state !== 'counts' && `. ${t(WARNING_STATE[w.state])}`}
              </p>
              {w.removedWhy && <p className="soft"><bdi>{w.removedWhy}</bdi></p>}
              <EvidenceLinks links={w.evidence} />
              {w.state === 'counts' && can('removeWarning') && (
                <button type="button" className="link" onClick={() => setUndoing(w)}>
                  {t('Take back')}
                </button>
              )}
            </Entry>
          )}
        </Section>
        <Notes file={file} reload={reload} />
        <Section title={t('Bans')} empty={t('Never banned.')} rows={file.bans}>
          {(b: BanRecord) => (
            <Entry key={b.id} at={b.at} by={b.by} faded={!!b.lifted}>
              <p><bdi>{b.reason}</bdi></p>
              <p className="soft">
                {b.until ? t('Until {date}', { date: dateText(b.until) }) : t('For good')}
                {b.lifted && `. ${t('Lifted by {name}', { name: b.lifted.by })}${b.lifted.reason ? `: ${b.lifted.reason}` : ''}`}
              </p>
              <EvidenceLinks links={b.evidence} />
            </Entry>
          )}
        </Section>
        <Section title={t('Kicks and Team Bans')} empty={t('Nothing yet.')} rows={file.punishments}>
          {(one: Punishment) => <PunishmentRow key={one.id} punishment={one} reload={reload} />}
        </Section>
        <Section title={t('Matches')} empty={t('No matches yet.')} rows={file.matches.slice(0, 20)}>
          {(m: MatchSummary) => (
            <div className="row between" key={m.id} style={{ padding: '.45rem 0' }}>
              <span className="grow">
                <strong className={m.won === null ? 'soft' : ''}>{m.won === null ? t('Cancelled') : m.won ? t('Won') : t('Lost')}</strong>{' '}
                <bdi className="num">
                  {m.score[0]}:{m.score[1]}
                </bdi>{' '}
                {t('against {names}', { names: listText(m.opponents.map((o) => o.name)) })}
                <span className="soft num" style={{ display: 'block', fontSize: '.92rem' }}>
                  {facts(modeText(m), m.arenaName, `${m.kills}/${m.deaths}`, m.bars !== null && barsText(m.bars))}
                </span>
              </span>
              <span className="faint">{ago(m.endedAt)}</span>
            </div>
          )}
        </Section>
        <Section title={t('Hard Stars')} empty={t('Nothing yet.')} rows={file.stars.history}>
          {(entry: StarEntry) => <StarRow key={entry.id} entry={entry} />}
        </Section>
        <Section
          title={t('Store items')}
          empty={t('Nothing yet.')}
          rows={allCosmetics().filter((c) => file.cosmetics.owned.includes(c.id))}
          end={
            <>
              {file.cosmetics.stopped && <p className="alarm">{t('Staff stopped their uploads.')}</p>}
              {file.cosmetics.picture && (
                <img
                  src={file.cosmetics.picture.url}
                  alt={t('Their profile banner picture')}
                  style={{ maxWidth: '100%', maxHeight: '9rem', justifySelf: 'start', opacity: file.cosmetics.wearing.banner === OWN_BANNER ? 1 : 0.5 }}
                />
              )}
            </>
          }
        >
          {(c: Cosmetic) => (
            <div className="row between" key={c.id} style={{ padding: '.35rem 0' }}>
              <strong>{c.name}</strong>
              <span className="soft">{facts(t(COSMETIC_PART[c.part]), Object.values(file.cosmetics.wearing).includes(c.id) && t('Wearing it'))}</span>
            </div>
          )}
        </Section>
        <Section title={t('Reports')} empty={t('No reports.')} rows={file.reports}>
          {(r: PlayerFile['reports'][number]) => <ReportRow key={r.id} report={r} reload={reload} onOpen={openFile} />}
        </Section>
        {can('appeals') && (
          <Section title={t('Appeals')} empty={t('No appeals.')} rows={file.appeals}>
            {(a: PlayerFile['appeals'][number]) => <AppealRow key={a.id} appeal={a} reload={reload} onOpen={openFile} />}
          </Section>
        )}
        {can('log') && (
          <Section title={t('In the game')} empty={t('Nothing in the log.')} rows={file.log.slice(0, 40)}>
            {(row: ServerLogRow) => <LogRow key={row.id} row={row} />}
          </Section>
        )}
      </div>

      {asking === 'warn' && <Warn playerId={playerId} name={p.name} points={points} onClose={close} />}
      {asking === 'ban' && <Reason kind="ban" id={playerId} name={p.name} onClose={close} />}
      {asking === 'teamBan' && <TeamBan playerId={playerId} name={p.name} onClose={close} />}
      {asking === 'unban' && <TakeBack title={t('Lift the ban of {name}?', { name: p.name })} onSend={(reason) => act('unban', { playerId, reason }, t('Ban lifted'))} onClose={close} />}
      {undoing && (
        <TakeBack
          title={t('Take back this warning?')}
          onSend={(reason) => act('removeWarning', { id: undoing.id, reason }, t('Warning taken back'))}
          onClose={() => {
            setUndoing(null);
            reload();
          }}
        />
      )}
      {asking === 'kick' && here && <Reason kind="kick" id={here.robloxId} name={p.name} onClose={close} />}
      {asking === 'stats' && <CorrectStats profile={p} onClose={close} />}
      {asking === 'number' && <ChangeNumber profile={p} onClose={close} />}
      {asking === 'stars' && <GiveStars playerId={playerId} name={p.name} balance={file.stars.balance} onClose={close} />}
      {asking === 'cosmetics' && <GiveCosmetic playerId={playerId} name={p.name} owned={file.cosmetics.owned} onClose={close} />}
      {asking === 'banner' && <BannerPicture playerId={playerId} name={p.name} cosmetics={file.cosmetics} onClose={close} />}
      {asking === 'rank' && <SetRank playerId={playerId} name={p.name} onClose={close} />}
    </>
  );
}

const WARNING_STATE: Record<Exclude<Warning['state'], 'counts'>, string> = {
  expired: mark('Too old to count'),
  removed: mark('Taken back'),
  paid: mark('Already led to a ban'),
};

function Section<T>({ title, empty, rows, children, end }: { title: string; empty: string; rows: readonly T[]; children: (row: T) => ReactNode; end?: ReactNode }) {
  return (
    <section className="stack" style={{ gap: '.4rem' }}>
      <h2>{title}</h2>
      {end}
      {rows.length === 0 && <p className="soft">{empty}</p>}
      <div className="list" style={{ maxHeight: '22rem', overflowY: 'auto' }}>
        {rows.map(children)}
      </div>
    </section>
  );
}

function Entry({ at, by, faded, children }: { at: number; by: string; faded?: boolean; children: ReactNode }) {
  return (
    <div className="entry" style={faded ? { opacity: 0.6 } : undefined}>
      <div className="grow">{children}</div>
      <span className="faint" style={{ textAlign: 'end' }}>
        <bdi>{by}</bdi>
        <br />
        {ago(at)}
      </span>
    </div>
  );
}

function Notes({ file, reload }: { file: PlayerFile; reload: () => void }) {
  const { act, can } = useStaff();
  const [text, setText] = useState('');
  const form = can('addNote') && (
    <form
      className="stack"
      style={{ justifyItems: 'start' }}
      onSubmit={(e) => {
        e.preventDefault();
        void act('addNote', { playerId: file.profile.id, text }, t('Note saved')).then((ok) => {
          if (ok) setText('');
          reload();
        });
      }}
    >
      <LongText name={t('New note')} hint={t('Only staff can read notes.')} rows={2} style={{ width: '100%' }} value={text} maxLength={500} onChange={setText} />
      <Quiet type="submit" disabled={text.trim().length < 2}>
        {t('Add note')}
      </Quiet>
    </form>
  );
  return (
    <Section title={t('Notes')} empty={t('No notes.')} rows={file.notes} end={form}>
      {(n: StaffNote) => (
        <Entry key={n.id} at={n.at} by={n.by.name}>
          <p style={{ whiteSpace: 'pre-wrap' }}><bdi>{n.text}</bdi></p>
          <button type="button" className="link" onClick={() => void act('deleteNote', { id: n.id }, t('Note deleted')).then(reload)}>
            {t('Delete')}
          </button>
        </Entry>
      )}
    </Section>
  );
}
