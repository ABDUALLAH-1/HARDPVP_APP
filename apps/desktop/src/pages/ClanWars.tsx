import {
  CLAN_WAR_AHEAD_DAYS,
  CLAN_WAR_LENGTHS,
  MODES,
  otherTeam,
  rules,
  teamSize,
  type ClanCard,
  type ClanView,
  type ClanWarView,
  type Mode,
} from '@hardpvp/shared';
import { Ask, Avatar, Choice, Presence, Quiet, TextBox, count, dateText, facts, inputTime, listText, t } from '@hardpvp/ui';
import { useState } from 'react';
import { useNow } from '../ui/clock.ts';
import type { Take } from './Clans.tsx';

const HOUR = 3_600_000;

/** The wars of the own Clan. Everybody in it sees them, and its leader decides. */
export function ClanWars({ wars, clan, take }: { wars: ClanWarView[]; clan: ClanView; take: Take }) {
  if (wars.length === 0) return null;
  return (
    <div>
      <h2>{t('Clan wars')}</h2>
      <div className="list">
        {wars.map((war) => (
          <War key={war.id} war={war} clan={clan} take={take} />
        ))}
      </div>
    </div>
  );
}

function War({ war, clan, take }: { war: ClanWarView; clan: ClanView; take: Take }) {
  const now = useNow(1_000);
  const [choosing, setChoosing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const own = war.sides[war.yourSide];
  const other = war.sides[otherTeam(war.yourSide)];
  const score = `${war.score[war.yourSide]}:${war.score[otherTeam(war.yourSide)]}`;
  const started = now >= war.startsAt;
  const running = war.state === 'agreed' && started;
  const between = running && !war.matchId;
  const send = (step: 'warAccept' | 'warOff', done: string) => take(step, { warId: war.id }, done);

  const text = {
    asked: war.yourSide === 1 ? t('They want a clan war. Your leader decides.') : t('Waiting for their leader to answer.'),
    agreed: !started
      ? t('Starts {date}.', { date: dateText(war.startsAt) })
      : war.matchId
        ? t('A match of this war is being played.')
        : own.ready && other.ready
          ? t('Both clans are ready. The match starts as soon as a map is free.')
          : own.ready
            ? t('Your clan is ready. Waiting for the other one.')
            : other.ready
              ? t('They are ready. Your leader has to choose who plays.')
              : t('Both leaders choose who plays the next match.'),
    done:
      war.winner === null
        ? t('Nobody won this war.')
        : war.winner !== war.yourSide
          ? t('They won this war.')
          : war.points > 0
            ? count(war.points, 'Your clan won this war and got {n} point.', 'Your clan won this war and got {n} points.')
            : t('Your clan won this war. It gave no points.'),
    off: t('This war did not happen.'),
  }[war.state];

  return (
    <div className="entry war">
      <div className="grow">
        <strong>
          <bdi>
            [{other.clan.tag}] {other.clan.name}
          </bdi>
        </strong>
        <p className="soft num">
          {facts(war.mode, count(war.matches, '{n} match', '{n} matches'), war.state === 'asked' && dateText(war.startsAt), running && t('until {date}', { date: dateText(war.endsAt) }))}
        </p>
        <p>{text}</p>
        {own.lineup.length > 0 && <p className="soft">{t('Your clan sends {names}', { names: listText(own.lineup.map((p) => p.name)) })}</p>}
        {other.lineup.length > 0 && <p className="soft">{t('They send {names}', { names: listText(other.lineup.map((p) => p.name)) })}</p>}
        {war.youLead && (
          <div className="row wrap" style={{ gap: '.5rem', marginTop: '.5rem' }}>
            {war.state === 'asked' && war.yourSide === 1 && (
              <>
                <Quiet onClick={() => void send('warAccept', t('The clan war is on'))}>{t('Accept')}</Quiet>
                <Quiet bare onClick={() => void send('warOff', t('Clan war declined'))}>
                  {t('Decline')}
                </Quiet>
              </>
            )}
            {war.state === 'asked' && war.yourSide === 0 && (
              <Quiet bare onClick={() => void send('warOff', t('Challenge taken back'))}>
                {t('Take back')}
              </Quiet>
            )}
            {war.state === 'agreed' && !started && (
              <Quiet bare onClick={() => setLeaving(true)}>
                {t('Call off')}
              </Quiet>
            )}
            {between && !(own.ready && other.ready) && <Quiet onClick={() => setChoosing(true)}>{own.ready ? t('Change players') : t('Choose players')}</Quiet>}
          </div>
        )}
      </div>
      {(running || war.state === 'done') && (
        <span className="score num">
          <bdi>{score}</bdi>
        </span>
      )}
      {choosing && <Lineup war={war} clan={clan} take={take} onClose={() => setChoosing(false)} />}
      {leaving && (
        <Ask title={t('Call off this clan war?')} button={t('Call off')} danger onSend={() => send('warOff', t('Clan war called off'))} onClose={() => setLeaving(false)}>
          <p className="soft">{t('Everybody in both clans is told.')}</p>
        </Ask>
      )}
    </div>
  );
}

function Lineup({ war, clan, take, onClose }: { war: ClanWarView; clan: ClanView; take: Take; onClose: () => void }) {
  const size = teamSize(war.mode);
  const [ids, setIds] = useState<string[]>(war.sides[war.yourSide].lineup.map((p) => p.id));
  const toggle = (id: string) => setIds((old) => (old.includes(id) ? old.filter((o) => o !== id) : size === 1 ? [id] : old.length < size ? [...old, id] : old));
  return (
    <Ask
      title={t('Who plays the next match?')}
      button={t('Ready')}
      ready={ids.length === size}
      onSend={() => take('warTeam', { warId: war.id, playerIds: ids }, t('Your players are chosen'))}
      onClose={onClose}
    >
      <p className="soft">{count(size, 'Choose {n} player. They have to be in the server with the app open.', 'Choose {n} players. They have to be in the server with the app open.')}</p>
      <div className="list lineup">
        {clan.players.map((p) => (
          <button type="button" className="row" key={p.id} aria-pressed={ids.includes(p.id)} onClick={() => toggle(p.id)}>
            <Avatar src={p.avatarUrl} name={p.name} />
            <span className="grow">
              <strong>
                <bdi>{p.name}</bdi>
              </strong>
              <span className="soft" style={{ display: 'block' }}>
                <Presence state={p.presence} />
              </span>
            </span>
            {ids.includes(p.id) && <span className="tag">{t('Plays')}</span>}
          </button>
        ))}
      </div>
    </Ask>
  );
}

/** Challenges another Clan. Times are those of this computer. */
export function AskForWar({ clan, take, onClose }: { clan: ClanCard; take: Take; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('1v1');
  const [matches, setMatches] = useState<'3' | '5'>('3');
  const [at, setAt] = useState(() => inputTime(Math.ceil((Date.now() + 24 * HOUR) / HOUR) * HOUR));
  const startsAt = new Date(at).getTime();
  return (
    <Ask
      title={t('Clan war against {name}', { name: clan.name })}
      button={t('Send challenge')}
      ready={Number.isFinite(startsAt)}
      onSend={() => take('war', { clanId: clan.id, mode, matches: Number(matches) as 3 | 5, startsAt }, t('Challenge sent to {name}', { name: clan.name }))}
      onClose={onClose}
    >
      <p className="soft">
        {count(rules.clanWarWin, 'The clan that wins more matches gets {n} clan point. No rank changes.', 'The clan that wins more matches gets {n} clan points. No rank changes.')}{' '}
        {count(rules.clanWarAgainDays, 'The same two clans can fight for points again after {n} day.', 'The same two clans can fight for points again after {n} days.')}
      </p>
      <div className="fields">
        <Choice label={t('Mode')} value={mode} onChange={setMode} options={MODES.map((value) => ({ value, label: value }))} />
        <Choice
          label={t('Matches')}
          value={matches}
          onChange={setMatches}
          options={CLAN_WAR_LENGTHS.map((n) => ({ value: String(n) as '3' | '5', label: t('Best of {n}', { n }) }))}
        />
      </div>
      <TextBox
        label={t('Start')}
        hint={count(rules.clanWarHours, 'In the time of your computer, at most {days} days ahead. The war has to be over {n} hour later.', 'In the time of your computer, at most {days} days ahead. The war has to be over {n} hours later.', { days: CLAN_WAR_AHEAD_DAYS })}
        type="datetime-local"
        value={at}
        onChange={setAt}
      />
    </Ask>
  );
}
