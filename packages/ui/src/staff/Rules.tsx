import { MISSION_COUNTS, type MissionRule, type Program, type SettingChanges, type Settings } from '@hardpvp/shared';
import { X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Quiet } from '../bits.tsx';
import { Choice, NumberBox, TextBox, Toggle } from '../controls.tsx';
import { mark, t } from '../texts.ts';
import { useStaff, useView } from './host.ts';
import { NumberGroup, SaveBar, changesIn, type Group } from './numbers.tsx';

const GAME: Group[] = [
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
      ['privateRounds', mark('Most rounds to win in a private match'), ''],
      ['privateSize', mark('Players in a private match'), mark('With those who only watch.')],
      ['pauseMinutes', mark('Minutes a host can pause a private match'), ''],
    ],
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
      ['bestWeekMatches', mark('Ranked matches for the Player of the Week'), ''],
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
      ['clanWarWin', mark('Clan points for a won clan war'), ''],
      ['clanWarAgainDays', mark('Days before the same two clans fight for points again'), ''],
      ['clanWarHours', mark('Hours to finish a clan war'), ''],
      ['clanWarsOpen', mark('Clan wars a clan can have open'), ''],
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
    ],
  ],
];
const ANTI_CHEAT: Group[] = [
  [
    mark('Impossible moves'),
    [
      ['moveTimes', mark('Impossible moves before a ban'), mark('Teleporting or flying, each time to another place.')],
      ['moveMinutes', mark('Minutes those moves count'), ''],
      ['moveSpeed', mark('Speed that is impossible'), mark('Distance in the game per second.')],
      ['moveDistance', mark('Shortest impossible move'), mark('Distance in the game.')],
    ],
  ],
  [
    mark('Suspicious kills'),
    [
      ['burstKills1', mark('Kills in a short burst'), ''],
      ['burstSeconds1', mark('Seconds of the short burst'), ''],
      ['burstKills2', mark('Kills in a long burst'), ''],
      ['burstSeconds2', mark('Seconds of the long burst'), ''],
      ['runKills', mark('Kills in a row without dying'), mark('Outside matches. It only opens a report.')],
      ['runMinutes', mark('Minutes those kills count'), ''],
      ['farKills', mark('Kills from too far away'), mark('Outside matches, within 10 minutes. It only opens a report.')],
      ['farDistance', mark('How far is too far'), mark('Distance in the game.')],
    ],
    mark('These never ban. They only open a report.'),
  ],
  [
    mark('Playing without the app'),
    [
      ['requireAppSeconds', mark('Seconds before a kick without the app'), ''],
      ['appWarnSeconds', mark('Seconds before a message about the app'), ''],
    ],
  ],
];
const MATCHMAKING: Group[] = [
  [
    mark('Finding a match'),
    [
      ['skillGap', mark('Skill two sides can be apart'), mark('At the start of a search. New players have 1500, and 200 more wins about 3 of 4 matches.')],
      ['skillGrowth', mark('Skill added every second'), mark('The longer they wait, the wider the search.')],
      ['searchAnyoneSeconds', mark('Seconds until anyone will do'), ''],
      ['repeatCost', mark('Skill a repeat costs'), mark('For somebody met in the last three matches. 0 turns it off.')],
      ['repeatCostOlder', mark('Skill an older repeat costs'), mark('For somebody met in the five matches before those.')],
      ['partyCost', mark('Skill a party counts extra'), mark('Against players who search alone, because friends play better together.')],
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
      ['rankMiddle', mark('Bars an average player belongs at'), ''],
      ['rankSpread', mark('Bars for 200 more skill'), mark('Higher spreads players over more ranks.')],
      ['climbFrom', mark('Bars below their skill before a win gives 2'), ''],
      ['shieldFrom', mark('Bars below their skill before a loss is free'), ''],
      ['dropFrom', mark('Bars above their skill before a loss costs 2'), ''],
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
];
const MISSION: Record<MissionRule['counts'], string> = {
  matches: mark('Matches played'),
  rounds: mark('Rounds won'),
  kills: mark('Kills in matches'),
  wins: mark('Matches won'),
  rankedWins: mark('Ranked matches won'),
  teamWins: mark('Matches won with a team'),
};

type Rest = (rules: { value: Settings; change: (part: Partial<Settings>) => void; fits: (...texts: string[]) => boolean }) => ReactNode;

/** Numbers that wait for the button. Switches work at once, so matchmaking can be closed without looking for one. */
export function Rules({ groups, switches, rest }: { groups: Group[]; switches: (value: Settings, now: (part: Partial<Settings>) => void) => ReactNode; rest?: Rest }) {
  const { data, act } = useStaff();
  const last = useView<{ changes: SettingChanges }>('settingChanges');
  const [draft, setDraft] = useState<Partial<Settings>>({});
  const [find, setFind] = useState('');
  const value = { ...data.settings, ...draft };
  /** A value put back to what it was is no change. */
  const change = (part: Partial<Settings>) =>
    setDraft((old) => Object.fromEntries(Object.entries({ ...old, ...part }).filter(([key, v]) => JSON.stringify(v) !== JSON.stringify(data.settings[key as keyof Settings]))));
  const wanted = find.trim().toLowerCase();
  const fits = (...texts: string[]) => texts.some((text) => text.toLowerCase().includes(wanted));
  const now = (part: Partial<Settings>) => void act('settings', part).then(last.reload);
  return (
    <div className="stack" style={{ gap: '1.8rem' }}>
      <div className="fields">{switches(value, now)}</div>
      <TextBox label={t('Find a setting')} value={find} onChange={setFind} style={{ maxWidth: '24rem' }} />
      {groups.map((group) => (
        <NumberGroup key={group[0]} group={group} value={value} onChange={change} fits={fits} changes={last.data?.changes} />
      ))}
      {rest?.({ value, change, fits })}
      {Object.keys(draft).length > 0 && (
        <SaveBar
          label={t('Save settings')}
          changes={changesIn(groups, data.settings, draft)}
          onSave={() =>
            void act('settings', draft, t('Settings saved')).then((ok) => {
              if (ok) setDraft({});
              last.reload();
            })
          }
          onUndo={() => setDraft({})}
        />
      )}
    </div>
  );
}

export const MatchRules = () => (
  <Rules
    groups={MATCHMAKING}
    switches={(value, now) => (
      <>
        <Toggle label={t('Players can search for matches')} on={value.queueOpen} onChange={(queueOpen) => now({ queueOpen })} />
        <Toggle label={t('Ranked matches')} on={value.rankedOpen} onChange={(rankedOpen) => now({ rankedOpen })} />
        <Toggle label={t('A loss in Bronze costs nothing')} on={value.bronzeSafe} onChange={(bronzeSafe) => now({ bronzeSafe })} />
      </>
    )}
  />
);

export const GameRules = () => (
  <Rules
    groups={GAME}
    switches={(value, now) => (
      <>
        <Toggle label={t('Challenges between players')} on={value.challengesOpen} onChange={(challengesOpen) => now({ challengesOpen })} />
        <Toggle label={t('Private matches')} on={value.privateOpen} onChange={(privateOpen) => now({ privateOpen })} />
        <Toggle label={t('Players can make new clans')} on={value.clansOpen} onChange={(clansOpen) => now({ clansOpen })} />
      </>
    )}
    rest={({ value, change, fits }) => (
      <>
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
      </>
    )}
  />
);

/** Everything against cheats and auto clickers. The app never tells players about it: only the terms and the privacy policy do. */
export const AntiCheatRules = () => (
  <Rules
    groups={ANTI_CHEAT}
    switches={(value, now) => (
      <>
        <Toggle
          label={t('Kick players without the app')}
          hint={t('Turn this on once your players have the app. Staff are never kicked.')}
          on={value.requireApp}
          onChange={(requireApp) => now({ requireApp })}
        />
        <Toggle
          label={t('Ban cheaters by itself')}
          hint={t('Announce the new terms and privacy policy on Discord first. Players accept them before their next match. Every ban opens a report.')}
          on={value.antiCheat}
          onChange={(antiCheat) => now({ antiCheat })}
        />
        <Toggle
          label={t('Ban for clicks no hand can make')}
          hint={t('Needs the switch above. Leave this off until the first reports turned out to be right. Without it you only get a report.')}
          on={value.clickBan}
          onChange={(clickBan) => now({ clickBan })}
        />
      </>
    )}
    rest={({ value, change, fits }) =>
      fits(t('Forbidden programs'), ...value.programs.map((p) => p.name)) && <Programs value={value.programs} onChange={(programs) => change({ programs })} />
    }
  />
);

function Programs({ value, onChange }: { value: Program[]; onChange: (value: Program[]) => void }) {
  const edit = (at: number, part: Partial<Program>) => onChange(value.map((p, i) => (i === at ? { ...p, ...part } : p)));
  return (
    <section className="stack">
      <h2>{t('Forbidden programs')}</h2>
      <p className="soft">{t('File names with a comma between them. Part of a name is enough. A SHA-256 from a report finds that exact file under any name.')}</p>
      {value.map((p, at) => (
        <div className="row wrap" key={at}>
          <TextBox name={t('Name of the program')} value={p.name} maxLength={40} onChange={(name) => edit(at, { name })} style={{ width: '12rem' }} />
          <TextBox
            name={t('File names')}
            dir="ltr"
            value={p.words.join(',')}
            onChange={(words) => edit(at, { words: words.split(',') })}
            style={{ flex: 1, minWidth: '14rem' }}
          />
          <Toggle label={t('Whole name only')} on={p.exact} onChange={(exact) => edit(at, { exact })} />
          <Toggle label={t('Report only')} on={p.reportOnly} onChange={(reportOnly) => edit(at, { reportOnly })} />
          <Quiet bare danger aria-label={t('Delete')} onClick={() => onChange(value.filter((_, i) => i !== at))}>
            <X size="1rem" aria-hidden />
          </Quiet>
        </div>
      ))}
      <Quiet onClick={() => onChange([...value, { name: '', words: [''], exact: false, reportOnly: true }])}>{t('Add a program')}</Quiet>
    </section>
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
