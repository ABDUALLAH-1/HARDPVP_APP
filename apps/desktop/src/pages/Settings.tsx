import { Select, Slider, Switch } from '@mantine/core';
import { useEffect, useState, type ReactNode } from 'react';
import { platform } from '../platform.ts';
import { preferences, usePreferences } from '../preferences.ts';
import { session, useApp } from '../state.ts';
import { Quiet } from '../ui/bits.tsx';
import { sound } from '../sound.ts';

export function Settings() {
  const p = usePreferences();
  const { me, voiceEnabled } = useApp();
  const devices = useDevices();
  const [version, setVersion] = useState('');
  useEffect(() => void platform.version().then(setVersion), []);

  return (
    <div className="page">
      <h1>Settings</h1>
      <div className="scroll settings">
        <Section title="Keys">
          <Line label="Open the menu" hint="Also accepts a match when one is found.">
            <KeyPicker value={p.menuKey} onChange={(menuKey) => preferences.set({ menuKey })} />
          </Line>
          <Line label="Talk" hint={p.voiceMode === 'push' ? 'Hold to speak.' : 'Not used while your microphone is always open.'}>
            <KeyPicker value={p.talkKey} onChange={(talkKey) => preferences.set({ talkKey })} />
          </Line>
        </Section>

        <Section title="Overlay">
          <Line label="Size">
            <Slider w="13rem" min={0.75} max={1.4} step={0.05} value={p.hudScale} label={(v) => `${Math.round(v * 100)}%`} onChange={(hudScale) => preferences.set({ hudScale })} aria-label="Overlay size" />
          </Line>
          <Line label="Distance from the top">
            <Slider w="13rem" min={0} max={160} step={4} value={p.hudTop} label={(v) => `${v} px`} onChange={(hudTop) => preferences.set({ hudTop })} aria-label="Distance from the top" />
          </Line>
          <Line label="Panels" hint="Lower shows more of the game behind them.">
            <Slider w="13rem" min={0.35} max={1} step={0.05} value={p.panelStrength} label={(v) => `${Math.round(v * 100)}%`} onChange={(panelStrength) => preferences.set({ panelStrength })} aria-label="How solid panels are" />
          </Line>
          <Line label="Keep playing while a panel is open" hint="Keys stay with the game. Turn this off if the game also reacts to your clicks on a panel.">
            <Switch checked={p.keepPlaying} onChange={(e) => preferences.set({ keepPlaying: e.currentTarget.checked })} aria-label="Keep playing while a panel is open" />
          </Line>
          <Line label="Show server information" hint="The bar at the top outside matches.">
            <Switch checked={p.showHud} onChange={(e) => preferences.set({ showHud: e.currentTarget.checked })} aria-label="Show server information" />
          </Line>
          <Line label="Show kills">
            <Switch checked={p.showFeed} onChange={(e) => preferences.set({ showFeed: e.currentTarget.checked })} aria-label="Show kills" />
          </Line>
        </Section>

        <Section title="Voice">
          {!voiceEnabled && <p className="faint">Voice is not set up on the server yet. Your choices are kept for when it is.</p>}
          <Line label="Voice chat">
            <Switch checked={p.voiceOn} onChange={(e) => preferences.set({ voiceOn: e.currentTarget.checked })} aria-label="Voice chat" />
          </Line>
          <Line label="Microphone opens">
            <Select
              w="13rem"
              size="sm"
              data={[
                { value: 'push', label: 'While I hold the key' },
                { value: 'open', label: 'Always' },
              ]}
              value={p.voiceMode}
              onChange={(v) => preferences.set({ voiceMode: v as 'push' | 'open' })}
              aria-label="Microphone opens"
            />
          </Line>
          <Line label="Microphone">
            <Select w="13rem" size="sm" data={devices.audioinput} value={p.microphone} onChange={(v) => preferences.set({ microphone: v! })} aria-label="Microphone" />
          </Line>
          <Line label="Speakers">
            <Select w="13rem" size="sm" data={devices.audiooutput} value={p.speaker} onChange={(v) => preferences.set({ speaker: v! })} aria-label="Speakers" />
          </Line>
          <Line label="Voice volume">
            <Slider w="13rem" min={0} max={1.5} step={0.05} value={p.voiceVolume} label={(v) => `${Math.round(v * 100)}%`} onChange={(voiceVolume) => preferences.set({ voiceVolume })} aria-label="Voice volume" />
          </Line>
        </Section>

        <div className="stack" style={{ gap: '1.6rem' }}>
          <Section title="Sounds">
            <Line label="Match sounds">
              <Slider w="13rem" min={0} max={1} step={0.05} value={p.soundVolume} label={(v) => `${Math.round(v * 100)}%`} onChange={(soundVolume) => preferences.set({ soundVolume })} onChangeEnd={() => sound.tick()} aria-label="Match sounds" />
            </Line>
          </Section>
          <Section title="Account">
            <Line label={me?.discord.name || me?.discord.username || ''} hint={me?.roblox ? `Roblox: ${me.roblox.username}` : 'Roblox is not linked yet'}>
              <Quiet danger onClick={() => void session.end()}>
                Sign out
              </Quiet>
            </Line>
            <p className="faint">HARDPVP {version}. A community project, not made or endorsed by Roblox or Police Roleplay Community.</p>
          </Section>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="stack" style={{ gap: '.9rem' }}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Line({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="row between">
      <div>
        <span>{label}</span>
        {hint && <p className="faint" style={{ fontSize: '.9rem', lineHeight: 1.35 }}>{hint}</p>}
      </div>
      {children}
    </div>
  );
}

const NAMES: Record<string, string> = { ' ': 'Space', Control: 'Ctrl' };
const USABLE = /^(F([1-9]|1[0-2])|[A-Z0-9]|Tab|CapsLock|Insert|Delete|Home|End|PageUp|PageDown|Space|Alt|Ctrl|Shift|`)$/;

function KeyPicker({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const [listening, setListening] = useState(false);
  useEffect(() => {
    if (!listening) return;
    const pick = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key !== 'Escape') {
        const letter = /^Key([A-Z])$/.exec(event.code)?.[1] ?? /^Digit(\d)$/.exec(event.code)?.[1];
        const name = letter ?? NAMES[event.key] ?? event.key;
        if (!USABLE.test(name)) return;
        onChange(name);
      }
      setListening(false);
    };
    addEventListener('keydown', pick, true);
    return () => removeEventListener('keydown', pick, true);
  }, [listening, onChange]);
  return (
    <Quiet data-writing={listening || undefined} onClick={() => setListening(true)} onBlur={() => setListening(false)} style={{ minWidth: '7rem' }}>
      {listening ? 'Press a key' : value}
    </Quiet>
  );
}

type Options = { value: string; label: string }[];
function useDevices(): Record<'audioinput' | 'audiooutput', Options> {
  const [list, setList] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    const media = navigator.mediaDevices as MediaDevices | undefined;
    const refresh = () => void media?.enumerateDevices().then(setList);
    refresh();
    media?.addEventListener('devicechange', refresh);
    return () => media?.removeEventListener('devicechange', refresh);
  }, []);
  const of = (kind: MediaDeviceKind): Options => [
    { value: 'default', label: 'Same as Windows' },
    ...list
      .filter((d) => d.kind === kind && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications')
      .map((d) => ({ value: d.deviceId, label: d.label || 'Unnamed device' })),
  ];
  return { audioinput: of('audioinput'), audiooutput: of('audiooutput') };
}
