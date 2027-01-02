import { Choice, Quiet, Slide, Toggle, t, type Language } from '@hardpvp/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { platform } from '../platform.ts';
import { preferences, usePreferences } from '../preferences.ts';
import { attempt, go, session, useApp } from '../state.ts';
import { isStaff } from '../screen.ts';
import { sound } from '../sound.ts';

/** Each in its own language, so that everybody finds theirs. */
const LANGUAGES: readonly { value: Language; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'ar', label: 'العربية' },
];

export function Settings() {
  const p = usePreferences();
  const { me, voiceEnabled, links } = useApp();
  const devices = useDevices();
  const [version, setVersion] = useState('');
  useEffect(() => void platform.version().then(setVersion), []);

  return (
    <div className="page">
      <h1>{t('Settings')}</h1>
      <div className="scroll" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.6rem 3.4rem', alignContent: 'start' }}>
        <Section title={t('Language')}>
          <Line label={t('Language of the app')}>
            <Choice
              className="setting"
              options={LANGUAGES}
              value={p.language}
              onChange={(language) => preferences.set({ language })}
              name={t('Language of the app')}
            />
          </Line>
        </Section>

        <Section title={t('Keys')}>
          <Line label={t('Open the menu')} hint={t('Also accepts a match when one is found.')}>
            <KeyPicker value={p.menuKey} onChange={(menuKey) => preferences.set({ menuKey })} />
          </Line>
          {isStaff(me) && (
            <Line label={t('Open the staff page')} hint={p.staffKey === p.menuKey ? t('This key already opens the menu. Pick another one.') : t('Only staff see this setting.')}>
              <KeyPicker value={p.staffKey} onChange={(staffKey) => preferences.set({ staffKey })} />
            </Line>
          )}
          <Line label={t('Talk')} hint={p.voiceMode === 'push' ? t('Hold to speak.') : t('Not used while your microphone is always open.')}>
            <KeyPicker value={p.talkKey} onChange={(talkKey) => preferences.set({ talkKey })} />
          </Line>
        </Section>

        <Section title={t('Overlay')}>
          <Line label={t('Size')}>
            <Slide min={0.75} max={1.4} step={0.05} value={p.hudScale} text={(v) => `${Math.round(v * 100)}%`} onChange={(hudScale) => preferences.set({ hudScale })} name={t('Overlay size')} />
          </Line>
          <Line label={t('Distance from the top')}>
            <Slide min={0} max={160} step={4} value={p.hudTop} text={(v) => `${v} px`} onChange={(hudTop) => preferences.set({ hudTop })} name={t('Distance from the top')} />
          </Line>
          <Line label={t('Keep playing with the menu open')} hint={t('Turn this off if the game reacts to your clicks on the menu.')}>
            <Toggle on={p.keepPlaying} onChange={(keepPlaying) => preferences.set({ keepPlaying })} name={t('Keep playing with the menu open')} />
          </Line>
          <Line label={t('Low-performance mode')} hint={t('No shadows or movement, and fewer updates. For computers that struggle with the overlay.')}>
            <Toggle on={p.light} onChange={(light) => preferences.set({ light })} name={t('Low-performance mode')} />
          </Line>
          <Line label={t('Show server information')} hint={t('The bar at the top outside matches.')}>
            <Toggle on={p.showHud} onChange={(showHud) => preferences.set({ showHud })} name={t('Show server information')} />
          </Line>
          <Line label={t('Show kills')}>
            <Toggle on={p.showFeed} onChange={(showFeed) => preferences.set({ showFeed })} name={t('Show kills')} />
          </Line>
        </Section>

        <Section title={t('Discord')}>
          <Line label={t('Show HARDPVP on my Discord profile')} hint={t('While you are in the server: what you play, your rank, and how long you have been in.')}>
            <Toggle on={p.discordActivity} onChange={(discordActivity) => preferences.set({ discordActivity })} name={t('Show HARDPVP on my Discord profile')} />
          </Line>
        </Section>

        <Section title={t('Voice')}>
          {!voiceEnabled && <p className="faint">{t('Voice is not set up on the server yet. Your choices are kept for when it is.')}</p>}
          <Line label={t('Voice chat')}>
            <Toggle on={p.voiceOn} onChange={(voiceOn) => preferences.set({ voiceOn })} name={t('Voice chat')} />
          </Line>
          <Line label={t('Microphone opens')}>
            <Choice
              className="setting"
              options={[
                { value: 'push', label: t('While I hold the key') },
                { value: 'open', label: t('Always') },
              ]}
              value={p.voiceMode}
              onChange={(voiceMode) => preferences.set({ voiceMode })}
              name={t('Microphone opens')}
            />
          </Line>
          <Line label={t('Microphone')}>
            <Choice className="setting" options={devices.audioinput} value={p.microphone} onChange={(microphone) => preferences.set({ microphone })} name={t('Microphone')} />
          </Line>
          <Line label={t('Speakers')}>
            <Choice className="setting" options={devices.audiooutput} value={p.speaker} onChange={(speaker) => preferences.set({ speaker })} name={t('Speakers')} />
          </Line>
          <Line label={t('Voice volume')}>
            <Slide min={0} max={1.5} step={0.05} value={p.voiceVolume} text={(v) => `${Math.round(v * 100)}%`} onChange={(voiceVolume) => preferences.set({ voiceVolume })} name={t('Voice volume')} />
          </Line>
        </Section>

        <div className="stack" style={{ gap: '1.6rem' }}>
          <Section title={t('Sounds')}>
            <Line label={t('Match sounds')}>
              <Slide min={0} max={1} step={0.05} value={p.soundVolume} text={(v) => `${Math.round(v * 100)}%`} onChange={(soundVolume) => preferences.set({ soundVolume })} onDone={() => sound.tick()} name={t('Match sounds')} />
            </Line>
          </Section>
          <Section title={t('Account')}>
            <Line label={me?.discord.name || me?.discord.username || ''} hint={me?.roblox ? t('Roblox: {name}', { name: me.roblox.username }) : t('Roblox is not linked yet')}>
              <Quiet danger onClick={() => void session.end()}>
                {t('Sign out')}
              </Quiet>
            </Line>
            {links && (
              <div className="row wrap">
                <Quiet onClick={() => go('rules')}>{t('Fight rules')}</Quiet>
                <Quiet onClick={() => void attempt(platform.openUrl(links.website))}>{t('Website')}</Quiet>
                <Quiet onClick={() => void attempt(platform.openUrl(new URL('/terms', links.website).href))}>{t('Terms')}</Quiet>
                <Quiet onClick={() => void attempt(platform.openUrl(new URL('/privacy', links.website).href))}>{t('Privacy policy')}</Quiet>
                {links.discord && <Quiet onClick={() => void attempt(platform.openUrl(links.discord!))}>{t('Discord server')}</Quiet>}
              </div>
            )}
            <p className="faint">{t('HARDPVP {version}. A community project, not made or endorsed by Roblox or Police Roleplay Community.', { version })}</p>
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
      {listening ? t('Press a key') : <bdi>{value}</bdi>}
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
    { value: 'default', label: t('Same as Windows') },
    ...list
      .filter((d) => d.kind === kind && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications')
      .map((d) => ({ value: d.deviceId, label: d.label || t('Unnamed device') })),
  ];
  return { audioinput: of('audioinput'), audiooutput: of('audiooutput') };
}
