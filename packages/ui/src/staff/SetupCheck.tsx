import type { TeleportCheckResult } from '@hardpvp/shared';
import { useState } from 'react';
import { Action } from '../bits.tsx';
import { Choice } from '../controls.tsx';
import { count, t } from '../texts.ts';
import { useStaff, useView } from './host.ts';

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
