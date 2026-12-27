import {
  MISSION_COUNTS,
  NUMBERS,
  defaultSettings,
  type MissionRule,
  type NumberSetting,
  type Settings,
  type TeleportCheckResult,
} from '@hardpvp/shared';
import { X } from 'lucide-react';
import { useState } from 'react';
import { Action, Quiet } from '../bits.tsx';
import { Choice, NumberBox, TextBox, Toggle } from '../controls.tsx';
import { count, mark, t } from '../texts.ts';
import { useStaff, useView } from './host.ts';

type NumberKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];
/** Numbers that are no whole ones, or have no entry in `NUMBERS`. */
const LIMITS: Partial<Record<NumberKey, [number, number]>> = {
  voiceEnterDistance: [10, 2000],
  voiceLeaveDistance: [10, 4000],
  voiceFullDistance: [1, 1000],
  settleSeconds: [0, 10],
  positionLagMs: [1000, 30_000],
  mapSize: [100, 100_000],
};
const limitsOf = (key: NumberKey): [number, number] => {
  const [, min, max] = NUMBERS[key as NumberSetting] ?? [0, 0, 0];
  return LIMITS[key] ?? [min, max];
};
type Group = [title: string, numbers: [NumberKey, string, string][], note?: string];
const GROUPS: Group[] = [
  [
    mark('Matches'),
    [
      ['roundsToWin', mark('Rounds to win'), mark('3 means best of 5.')],
      ['maxMatches', mark('Matches at once'), mark('Every match shares one command line.')],
      ['acceptSeconds', mark('Seconds to accept'), ''],
      ['voteSeconds', mark('Seconds to pick a map'), ''],
      ['countdownSeconds', mark('Countdown before a round'), ''],
      ['returnSeconds', mark('Seconds to come back after leaving'), ''],
      ['outsideSeconds', mark('Seconds outside the map before a round is lost'), ''],
      ['resultSeconds', mark('Seconds the result stays on screen'), ''],
      ['stallMinutes', mark('Minutes without a kill before staff are told'), ''],
      ['arrangedSeconds', mark('Seconds a match between friends waits for a free map'), ''],
    ],
  ],
  [
    mark('Finding a match'),
    [
      ['searchGap', mark('Bars two sides can be apart'), mark('At the start of a search.')],
      ['searchGrowth', mark('Bars added every 10 seconds'), mark('The longer they wait, the wider the search.')],
      ['searchAnyoneSeconds', mark('Seconds until anyone will do'), ''],
      ['declineSeconds', mark('Seconds to wait after not accepting'), ''],
      ['leaveMinutes1', mark('Minutes to wait after leaving once'), ''],
      ['leaveMinutes2', mark('Minutes to wait after leaving twice'), ''],
      ['leaveMinutes3', mark('Minutes to wait after leaving more often'), ''],
      ['leaveForgetHours', mark('Hours until leaving is forgotten'), ''],
    ],
  ],
  [
    mark('Ranks'),
    [
      ['placementMatches', mark('Placement matches'), mark('Raising it takes the rank of players who have played fewer.')],
      ['placementWin', mark('Bars for a placement win'), ''],
      ['placementLoss', mark('Bars lost for a placement loss'), ''],
      ['startBars', mark('Bars a new player starts with'), ''],
      ['streakFrom', mark('Wins in a row before the bonus'), ''],
      ['streakBonus', mark('Extra bars for wins in a row'), mark('0 turns it off.')],
      ['upsetBonus', mark('Extra bars for beating a higher level'), mark('0 turns it off.')],
      ['hardinetSlots', mark('Places in HARDINET'), ''],
      ['boardKills', mark('Kills needed for the K/D leaderboard'), ''],
    ],
  ],
  [
    mark('Bars in each tier'),
    [
      ['barsBronze', 'Bronze', ''],
      ['barsSilver', 'Silver', ''],
      ['barsGold', 'Gold', ''],
      ['barsPlatinum', 'Platinum', ''],
      ['barsDiamond', 'Diamond', ''],
      ['barsMaster', 'Master', ''],
    ],
    mark('Changing these moves players to another rank at once, because their bars stay the same.'),
  ],
  [
    mark('Badges'),
    [
      ['badgeWins1', mark('Wins for the first wins badge'), ''],
      ['badgeWins2', mark('Wins for the second wins badge'), ''],
      ['badgeKills1', mark('Kills for the first kills badge'), ''],
      ['badgeKills2', mark('Kills for the second kills badge'), ''],
      ['badgeStreak1', mark('Wins in a row for the first streak badge'), ''],
      ['badgeStreak2', mark('Wins in a row for the second streak badge'), ''],
      ['badgeWeeks', mark('Finished weeks for the missions badge'), ''],
    ],
  ],
  [
    mark('Friends and clans'),
    [
      ['friendLimit', mark('Friends a player can have'), ''],
      ['challengeSeconds', mark('Seconds a challenge stays open'), ''],
      ['inviteSeconds', mark('Seconds a party invite stays open'), ''],
      ['awaySeconds', mark('Seconds offline before leaving the party'), ''],
      ['clanSize', mark('Players in a clan'), ''],
      ['clanWin', mark('Clan points for a ranked win'), ''],
      ['clanWinOverClan', mark('Clan points for beating another clan'), ''],
    ],
  ],
  [
    mark('Voice'),
    [
      ['voiceEnterDistance', mark('Voice starts at'), mark('Distance in the game.')],
      ['voiceLeaveDistance', mark('Voice ends at'), mark('Farther than where it starts.')],
      ['voiceFullDistance', mark('Full volume within'), ''],
    ],
  ],
  [
    mark('The game server'),
    [
      ['requireAppSeconds', mark('Seconds before a kick without the app'), ''],
      ['appWarnSeconds', mark('Seconds before a message about the app'), ''],
      ['chatPerMinute', mark('Chat commands a player can use in a minute'), ''],
      ['callMinutes', mark('Minutes a call for a moderator stays'), ''],
      ['settleSeconds', mark('Seconds for a teleport to land'), ''],
      ['positionLagMs', mark('Delay of positions in milliseconds'), mark('The setup check measures it.')],
      ['mapSize', mark('Width of the map'), mark('The setup check measures it.')],
    ],
  ],
  [
    mark('Warnings and reports'),
    [
      ['warningLimit', mark('Warning points before a ban'), mark('Each warning is worth 1 to 5 points.')],
      ['warningBanHours', mark('Hours of that ban'), ''],
      ['warningDays', mark('Days a warning counts'), ''],
      ['reportsPerDay', mark('Reports a player can send in a day'), ''],
    ],
  ],
  [
    mark('What looks suspicious'),
    [
      ['tradeMatches', mark('Matches between the same two players'), mark('This many before giving wins away is suspected.')],
      ['tradePercent', mark('Percent of them without a fight'), ''],
      ['burstKills1', mark('Kills in a short burst'), ''],
      ['burstSeconds1', mark('Seconds of the short burst'), ''],
      ['burstKills2', mark('Kills in a long burst'), ''],
      ['burstSeconds2', mark('Seconds of the long burst'), ''],
    ],
  ],
];
const MISSION: Record<MissionRule['counts'], string> = {
  matches: mark('Matches played'),
  rounds: mark('Rounds won'),
  kills: mark('Kills in matches'),
  wins: mark('Matches won'),
  rankedWins: mark('Ranked matches won'),
  teamWins: mark('Matches won with a team'),
};
const normal = defaultSettings();

export function Rules() {
  const { data, act } = useStaff();
  const [draft, setDraft] = useState<Partial<Settings>>({});
  const [find, setFind] = useState('');
  const value = { ...data.settings, ...draft };
  const change = (part: Partial<Settings>) => setDraft((d) => ({ ...d, ...part }));
  const dirty = Object.keys(draft).length > 0;
  const wanted = find.trim().toLowerCase();
  const fits = (...texts: string[]) => texts.some((text) => text.toLowerCase().includes(wanted));
  /** Switches work at once, so matchmaking can be closed without looking for a button. */
  const now = (part: Partial<Settings>) => void act('settings', part);
  return (
    <div className="stack" style={{ gap: '1.8rem' }}>
      <div className="fields">
        <Toggle label={t('Players can search for matches')} on={value.queueOpen} onChange={(queueOpen) => now({ queueOpen })} />
        <Toggle label={t('Ranked matches')} on={value.rankedOpen} onChange={(rankedOpen) => now({ rankedOpen })} />
        <Toggle label={t('Challenges between players')} on={value.challengesOpen} onChange={(challengesOpen) => now({ challengesOpen })} />
        <Toggle label={t('Players can make new clans')} on={value.clansOpen} onChange={(clansOpen) => now({ clansOpen })} />
        <Toggle label={t('A loss in Bronze costs nothing')} on={value.bronzeSafe} onChange={(bronzeSafe) => now({ bronzeSafe })} />
        <Toggle
          label={t('Kick players without the app')}
          hint={t('Turn this on once your players have the app. Staff are never kicked.')}
          on={value.requireApp}
          onChange={(requireApp) => now({ requireApp })}
        />
      </div>
      <TextBox label={t('Find a rule')} value={find} onChange={setFind} />
      {GROUPS.map(([title, numbers, note]) => {
        const shown = numbers.filter(([, label]) => fits(t(title), t(label)));
        if (shown.length === 0) return null;
        const changed = numbers.filter(([key]) => value[key] !== normal[key]);
        return (
          <section className="stack" key={title}>
            <div className="row between wrap">
              <h2>{t(title)}</h2>
              {changed.length > 0 && (
                <Quiet onClick={() => change(Object.fromEntries(changed.map(([key]) => [key, normal[key]])))}>{t('Back to the normal values')}</Quiet>
              )}
            </div>
            {note && <p className="soft">{t(note)}</p>}
            <div className="fields">
              {shown.map(([key, label, hint]) => {
                const [min, max] = limitsOf(key);
                return <NumberBox key={key} label={t(label)} hint={hint && t(hint)} min={min} max={max} value={value[key]} onChange={(v) => change({ [key]: v })} />;
              })}
            </div>
          </section>
        );
      })}
      {fits(t('Weekly missions')) && <MissionRules value={value.missions} onChange={(missions) => change({ missions })} />}
      {fits(t('Links'), t('Join link'), t('Discord invite')) && (
        <section className="stack">
          <h2>{t('Links')}</h2>
          <div className="fields">
            <TextBox
              label={t('Join link')}
              hint={t('Leave empty to use the join code of the server.')}
              dir="ltr"
              placeholder="https://"
              value={value.joinUrl}
              onChange={(joinUrl) => change({ joinUrl })}
            />
            <TextBox
              label={t('Discord invite')}
              hint={t('Leave empty to use the one the server was set up with.')}
              dir="ltr"
              placeholder="https://"
              value={value.discordUrl}
              onChange={(discordUrl) => change({ discordUrl })}
            />
          </div>
        </section>
      )}
      {dirty && (
        <div className="row savebar">
          <Action onClick={() => void act('settings', draft, t('Rules saved')).then((ok) => ok && setDraft({}))}>{t('Save rules')}</Action>
          <Quiet onClick={() => setDraft({})}>{t('Undo changes')}</Quiet>
        </div>
      )}
    </div>
  );
}

function MissionRules({ value, onChange }: { value: Settings['missions']; onChange: (value: Settings['missions']) => void }) {
  const lists = [t('Easy missions'), t('Medium missions'), t('Hard missions')];
  const options = MISSION_COUNTS.map((counts) => ({ value: counts, label: t(MISSION[counts]) }));
  const put = (at: number, list: MissionRule[]) => onChange(value.map((old, i) => (i === at ? list : old)) as Settings['missions']);
  return (
    <section className="stack">
      <h2>{t('Weekly missions')}</h2>
      <p className="soft">{t('Every week has one mission from each list. A change counts for this week too.')}</p>
      <div className="fields" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 26rem), 1fr))' }}>
        {value.map((list, at) => (
          <div className="stack" key={at}>
            <h3>{lists[at]}</h3>
            {list.map((mission, i) => {
              const edit = (part: Partial<MissionRule>) => put(at, list.map((m, n) => (n === i ? { ...m, ...part } : m)));
              return (
                <div className="row" key={i}>
                  <Choice name={t('What counts')} options={options} value={mission.counts} onChange={(counts) => edit({ counts })} style={{ flex: 1, minWidth: 0 }} />
                  <NumberBox name={t('How many')} min={1} max={1000} value={mission.goal} onChange={(goal) => edit({ goal })} style={{ width: '9rem', flex: 'none' }} />
                  {list.length > 1 && (
                    <Quiet bare danger aria-label={t('Delete')} onClick={() => put(at, list.filter((_, n) => n !== i))}>
                      <X size="1rem" aria-hidden />
                    </Quiet>
                  )}
                </div>
              );
            })}
            {list.length < 20 && <Quiet onClick={() => put(at, [...list, { counts: 'wins', goal: 5 }])}>{t('Add a mission')}</Quiet>}
          </div>
        ))}
      </div>
    </section>
  );
}

export function SetupCheck() {
  const { data, host } = useStaff();
  const [first, setFirst] = useState<string | null>(host.robloxId);
  const [second, setSecond] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const last = useView<{ lastCheck: TeleportCheckResult | null }>('arenas');
  const [result, setResult] = useState<TeleportCheckResult | null>(null);
  const shown = result ?? last.data?.lastCheck ?? null;
  const people = data.players.map((p) => ({ value: p.robloxId, label: p.robloxName }));
  const { settings, status } = data;
  const online = status.state === 'online';
  const steps: [boolean, string][] = [
    [online, online ? t('The game server is connected') : t('The game server is not connected, or nobody is in it')],
    [shown?.coordinates === 'works', t('Teleporting to a position works')],
    [
      settings.multiTarget !== null,
      settings.multiTarget === null
        ? t('Not known yet if one command can move two players')
        : settings.multiTarget
          ? t('One command can move several players')
          : t('Players are moved one at a time, so 2v2 and 3v3 rounds start more slowly'),
    ],
    [settings.hub !== null, t('The hub has a position')],
  ];
  const run = async () => {
    setBusy(true);
    try {
      setResult(await host.run<TeleportCheckResult>('teleportCheck', { robloxIds: [first, second].filter(Boolean) }));
    } catch (failure) {
      host.notify('bad', (failure as Error).message);
    }
    setBusy(false);
  };
  return (
    <div className="stack" style={{ gap: '1.6rem', maxWidth: '46rem' }}>
      <div className="list">
        {steps.map(([done, text], i) => (
          <div className="row" key={i} style={{ padding: '.5rem 0' }}>
            <i className={`dot ${done ? 'on' : ''}`} />
            <span className={done ? '' : 'soft'}>{text}</span>
          </div>
        ))}
      </div>
      <section className="stack">
        <h2>{t('Teleport check')}</h2>
        <p className="soft">
          {t('Moves two players around for about half a minute to learn how your server handles teleports. Do it once, with both players standing far apart and no match running.')}
        </p>
        <div className="row wrap" style={{ alignItems: 'end' }}>
          <Choice label={t('First player')} options={people} value={first} onChange={setFirst} />
          <Choice label={t('Second player')} options={people.filter((p) => p.value !== first)} value={second} onChange={setSecond} />
          <Action disabled={busy || !first || !second} onClick={() => void run()}>
            {busy ? t('Checking') : t('Run the check')}
          </Action>
        </div>
        {shown && <CheckResult result={shown} />}
      </section>
    </div>
  );
}

function CheckResult({ result: { coordinates, offBy, lagMs, multiTarget, notes } }: { result: TeleportCheckResult }) {
  const seconds = Math.round((lagMs ?? 0) / 1000);
  return (
    <div>
      <p>{coordinates === 'works' ? t('Teleports land where they should.') : t('Teleports did not work.')}</p>
      {offBy !== null && <p>{t('Off by {distance} units.', { distance: offBy })}</p>}
      {lagMs !== null && <p>{count(seconds, 'ER:LC shows a new position after about {n} second.', 'ER:LC shows a new position after about {n} seconds.')}</p>}
      {multiTarget === 'works' && <p>{t('Group teleports work.')}</p>}
      {multiTarget === 'failed' && <p>{t('Group teleports do not work, so players are moved one by one.')}</p>}
      {notes.map((note) => (
        <p className="soft" key={note}>
          {note}
        </p>
      ))}
    </div>
  );
}
