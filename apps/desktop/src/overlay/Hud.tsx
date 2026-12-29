import { Avatar, clockText, count, playerNumber, t } from '@hardpvp/ui';
import { Mark } from '@hardpvp/brand/logo';
import { Mic, MicOff, ShieldCheck, Swords } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePreferences } from '../preferences.ts';
import { useApp } from '../state.ts';
import { useVoice } from '../voice/voice.ts';
import { useNow } from '../ui/clock.ts';

/** What is always on screen in the Hub: the server, your number, voice and the key for the menu. */
export function HubBar() {
  const { server, me, queue, connected, voice } = useApp();
  const { menuKey, showHud } = usePreferences();
  if (!connected) {
    return (
      <div className="hud-top">
        <div className="banner shear warn">{t('Reconnecting to HARDPVP')}</div>
      </div>
    );
  }
  return (
    <div className="hud-top">
      {showHud && (
        <div className="plate shear num">
          <Mark className="mark" />
          {server && (
            <span>
              <bdi>
                {server.players}
                <span className="faint"> / {server.maxPlayers}</span>
              </bdi>
            </span>
          )}
          <span>{playerNumber(me!.number)}</span>
          {voice.kind !== 'off' && <MicrophoneState />}
          <span className="row soft" style={{ gap: '.4rem' }}>
            <span className="key">{menuKey}</span> {t('Menu')}
          </span>
        </div>
      )}
      <ZonePlate />
      {queue && <SearchPlate since={queue.since} holding={queue.holding} modes={queue.modes.join(', ')} />}
    </div>
  );
}

const KILL_SHOWN_MS = 9_000;
/** Right under the number of people in the server: that they are in a Safe Zone, or killed somebody in one. */
function ZonePlate() {
  const zone = useApp((s) => s.zone);
  const now = useNow(500);
  if (!zone) return null;
  const { name, inside, kill, seenAt } = zone;
  const params = { name };
  if (kill && now - seenAt < KILL_SHOWN_MS) {
    return (
      <div className="banner shear warn" role="alert">
        {t('You killed in a Safe Zone: {name}', params)}
        {kill.action !== 'warn' && kill.left >= 0 && (
          <span className="score">{kill.left > 0 ? count(kill.left, '{n} warning left', '{n} warnings left') : kill.action === 'ban' ? t('The next one is a ban') : t('The next one is a kick')}</span>
        )}
      </div>
    );
  }
  if (!inside) return null;
  return (
    <div className="banner shear">
      <ShieldCheck size="1.1rem" aria-hidden /> {t('Safe Zone: {name}', params)}
      <span>{t('No shooting here')}</span>
    </div>
  );
}

function SearchPlate({ since, holding, modes }: { since: number; holding: boolean; modes: string }) {
  const now = useNow(500);
  return (
    <div className="banner shear">
      {holding ? t('Waiting for a free map') : t('Searching {modes}', { modes })}
      <span className="score">{clockText(now - since)}</span>
    </div>
  );
}

export function MicrophoneState() {
  const { status, talking } = useVoice();
  if (status === 'off') return null;
  if (status === 'no-microphone') return <span className="alarm">{t('No microphone')}</span>;
  const Icon = talking ? Mic : MicOff;
  return <Icon size="1.2rem" color={talking ? 'var(--ice)' : 'var(--faint)'} aria-label={talking ? t('Microphone open') : t('Microphone closed')} />;
}

const SHOWN_MS = 7_000;
export function Feed() {
  const feed = useApp((s) => s.feed);
  const { showFeed } = usePreferences();
  const [seen, setSeen] = useState<Record<string, number>>({});
  const now = useNow(1_000);
  // Kills arrive a few seconds late, so they are timed from when they show up.
  useEffect(() => {
    setSeen((old) => Object.fromEntries(feed.map((k) => [k.id, old[k.id] ?? Date.now()])));
  }, [feed]);
  const mine = useApp((s) => s.me?.roblox?.username);
  if (!showFeed) return null;
  void now;
  return (
    <div className="feed" aria-live="off">
      {feed
        .filter((k) => Date.now() - (seen[k.id] ?? Date.now()) < SHOWN_MS)
        .map((k) => (
          <div key={k.id}>
            <span className={k.killer === mine ? 'brand-text' : ''}>{k.killer}</span>
            <Swords size="1.05rem" color="var(--faint)" aria-label={t('killed')} />
            <span className={k.victim === mine ? 'brand-text' : 'soft'}>{k.victim}</span>
          </div>
        ))}
    </div>
  );
}

export function Speakers() {
  const peers = useApp((s) => s.voice.peers);
  const speaking = useVoice((s) => s.speaking);
  const heard = peers.filter((p) => speaking.includes(p.id));
  if (heard.length === 0) return null;
  return (
    <div className="speakers" aria-live="off">
      {heard.map((p) => (
        <div key={p.id} style={{ opacity: 0.55 + p.volume * 0.45 }}>
          <Avatar src={p.avatarUrl} name={p.name} size="1.8rem" />
          {p.name}
        </div>
      ))}
    </div>
  );
}
