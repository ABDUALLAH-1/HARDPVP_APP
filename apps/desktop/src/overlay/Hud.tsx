import { IconMicrophone, IconMicrophoneOff, IconSwords } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { usePreferences } from '../preferences.ts';
import { useApp } from '../state.ts';
import { Avatar, clockText, playerNumber, useNow } from '../ui/bits.tsx';
import { Mark } from '../ui/brand.tsx';
import { useVoice } from '../voice/voice.ts';

/** What is always on screen in the Hub: the server, your number, voice and the key for the menu. */
export function HubBar() {
  const { server, me, queue, connected, voice } = useApp();
  const { menuKey, showHud } = usePreferences();
  if (!connected) {
    return (
      <div className="hud-top">
        <div className="banner shear warn">Reconnecting to HARDPVP</div>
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
              {server.players}
              <span className="faint"> / {server.maxPlayers}</span>
            </span>
          )}
          <span>{playerNumber(me!.number)}</span>
          {voice.kind !== 'off' && <MicrophoneState />}
          <span className="row soft" style={{ gap: '.4rem' }}>
            <span className="key">{menuKey}</span> Menu
          </span>
        </div>
      )}
      {queue && <SearchPlate since={queue.since} holding={queue.holding} modes={queue.modes.join(', ')} />}
    </div>
  );
}

function SearchPlate({ since, holding, modes }: { since: number; holding: boolean; modes: string }) {
  const now = useNow(500);
  return (
    <div className="banner shear">
      {holding ? 'Waiting for a free map' : `Searching ${modes}`}
      <span className="score">{clockText(now - since)}</span>
    </div>
  );
}

export function MicrophoneState() {
  const { status, talking } = useVoice();
  if (status === 'off') return null;
  if (status === 'no-microphone') return <span className="alarm">No microphone</span>;
  const Icon = talking ? IconMicrophone : IconMicrophoneOff;
  return <Icon size="1.2rem" color={talking ? 'var(--ice)' : 'var(--faint)'} aria-label={talking ? 'Microphone open' : 'Microphone closed'} />;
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
            <IconSwords size="1.05rem" color="var(--faint)" aria-label="killed" />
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
