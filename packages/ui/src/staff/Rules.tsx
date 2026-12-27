import type { Settings, TeleportCheckResult } from '@hardpvp/shared';
import { useState } from 'react';
import { Action, Quiet } from '../bits.tsx';
import { Choice, NumberBox, TextBox, Toggle } from '../controls.tsx';
import { count, mark, t } from '../texts.ts';
import { useStaff, useView } from './host.ts';

type NumberKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];
const NUMBERS: [NumberKey, string, string, number, number][] = [
  ['roundsToWin', mark('Rounds to win'), mark('3 means best of 5.'), 1, 10],
  ['maxMatches', mark('Matches at once'), mark('Every match shares one command line.'), 1, 10],
  ['acceptSeconds', mark('Seconds to accept'), '', 5, 60],
  ['voteSeconds', mark('Seconds to pick a map'), '', 5, 60],
  ['countdownSeconds', mark('Countdown before a round'), '', 3, 15],
  ['returnSeconds', mark('Seconds to come back after leaving'), '', 15, 300],
  ['voiceEnterDistance', mark('Voice starts at'), mark('Distance in the game.'), 10, 2000],
  ['voiceLeaveDistance', mark('Voice ends at'), mark('Farther than where it starts.'), 10, 4000],
  ['voiceFullDistance', mark('Full volume within'), '', 1, 1000],
  ['requireAppSeconds', mark('Seconds before a kick without the app'), '', 30, 900],
  ['warningLimit', mark('Warning points before a ban'), mark('Each warning is worth 1 to 5 points.'), 1, 20],
  ['warningBanHours', mark('Hours of that ban'), '', 1, 8760],
  ['warningDays', mark('Days a warning counts'), '', 1, 365],
];

export function Rules() {
  const { data, act } = useStaff();
  const [draft, setDraft] = useState<Partial<Settings>>({});
  const value = { ...data.settings, ...draft };
  const change = (part: Partial<Settings>) => setDraft((d) => ({ ...d, ...part }));
  const dirty = Object.keys(draft).length > 0;
  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <div className="fields">
        <Toggle
          label={t('Players can search for matches')}
          on={value.queueOpen}
          onChange={(queueOpen) => void act('settings', { queueOpen })}
        />
        <Toggle
          label={t('Kick players without the app')}
          hint={t('Turn this on once your players have the app. Staff are never kicked.')}
          on={value.requireApp}
          onChange={(requireApp) => void act('settings', { requireApp })}
        />
      </div>
      <div className="fields">
        {NUMBERS.map(([key, label, hint, min, max]) => (
          <NumberBox key={key} label={t(label)} hint={hint && t(hint)} min={min} max={max} value={value[key]} onChange={(v) => change({ [key]: v })} />
        ))}
        <TextBox
          label={t('Join link')}
          hint={t('Leave empty to use the join code of the server.')}
          dir="ltr"
          placeholder="https://"
          value={value.joinUrl}
          onChange={(joinUrl) => change({ joinUrl })}
        />
      </div>
      <div className="row">
        <Action disabled={!dirty} onClick={() => void act('settings', draft, t('Rules saved')).then((ok) => ok && setDraft({}))}>
          {t('Save rules')}
        </Action>
        {dirty && <Quiet onClick={() => setDraft({})}>{t('Undo changes')}</Quiet>}
      </div>
    </div>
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
