import type { Me } from '@hardpvp/shared';
import { TextInput } from '@mantine/core';
import { useRef, useState } from 'react';
import { api } from '../net/api.ts';
import { platform } from '../platform.ts';
import { attempt, session, useApp } from '../state.ts';
import { Action, Quiet } from '../ui/bits.tsx';

const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Opens the browser, waits for it to come back to this computer and finishes the sign-in. */
async function throughBrowser(provider: 'discord' | 'roblox', onCancel: (cancel: () => void) => void) {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const { port, answer, cancel } = await platform.waitForBrowser();
  onCancel(cancel);
  const { attemptId, url } = await api.post<{ attemptId: string; url: string }>(`/v1/auth/${provider}`, {
    challenge: base64url(new Uint8Array(digest)),
    port,
  });
  await platform.openUrl(url);
  const code = await answer;
  return api.post<{ token: string | null; me: Me }>('/v1/auth/claim', { attemptId, code, verifier });
}

function useBrowserSignIn(provider: 'discord' | 'roblox') {
  const [waiting, setWaiting] = useState(false);
  const cancel = useRef(() => {});
  const start = async () => {
    setWaiting(true);
    try {
      const { token, me } = await throughBrowser(provider, (c) => (cancel.current = c));
      if (token) await session.start(token);
      else useApp.setState({ me });
    } catch (error) {
      if ((error as Error).message !== 'cancelled') await attempt(Promise.reject(error));
    } finally {
      setWaiting(false);
    }
  };
  return { waiting, start: () => void start(), stop: () => cancel.current() };
}

export function SignIn() {
  const discord = useBrowserSignIn('discord');
  return (
    <div className="stack" style={{ gap: '1.1rem', justifyItems: 'start' }}>
      <p style={{ fontSize: '1.15rem', maxWidth: '30rem' }}>
        Ranked fights in our ER:LC server. Sign in with Discord to get your player number and start playing.
      </p>
      {discord.waiting ? (
        <div className="row">
          <span>Finish signing in in your browser.</span>
          <Quiet onClick={discord.stop}>Cancel</Quiet>
        </div>
      ) : (
        <Action size="big" onClick={discord.start}>
          Sign in with Discord
        </Action>
      )}
    </div>
  );
}

export function LinkRoblox() {
  const roblox = useBrowserSignIn('roblox');
  const [byProfile, setByProfile] = useState(false);
  if (byProfile) return <LinkByProfile onBack={() => setByProfile(false)} />;
  return (
    <div className="stack" style={{ gap: '1.1rem', justifyItems: 'start' }}>
      <p style={{ fontSize: '1.15rem', maxWidth: '31rem' }}>
        One step left. Link the Roblox account you play ER:LC with, so your kills and wins count for you.
      </p>
      {roblox.waiting ? (
        <div className="row">
          <span>Finish linking in your browser.</span>
          <Quiet onClick={roblox.stop}>Cancel</Quiet>
        </div>
      ) : (
        <Action size="big" onClick={roblox.start}>
          Link Roblox
        </Action>
      )}
      <button type="button" className="link" onClick={() => setByProfile(true)}>
        Link with a phrase on my Roblox profile instead
      </button>
    </div>
  );
}

function LinkByProfile({ onBack }: { onBack: () => void }) {
  const [username, setUsername] = useState('');
  const [phrase, setPhrase] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    await attempt(work());
    setBusy(false);
  };
  const ask = () =>
    run(async () => {
      const answer = await api.post<{ username: string; phrase: string }>('/v1/auth/profile/begin', { username });
      setUsername(answer.username);
      setPhrase(answer.phrase);
    });
  const check = () =>
    run(async () => {
      const { me } = await api.post<{ me: Me }>('/v1/auth/profile/finish');
      useApp.setState({ me });
    });
  return (
    <div className="stack" style={{ gap: '1rem', justifyItems: 'start', maxWidth: '32rem' }}>
      {phrase === null ? (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            void ask();
          }}
          style={{ alignItems: 'end' }}
        >
          <TextInput label="Your Roblox username" value={username} maxLength={20} autoFocus onChange={(e) => setUsername(e.currentTarget.value)} />
          <Action type="submit" disabled={busy || username.trim().length < 3}>
            Continue
          </Action>
        </form>
      ) : (
        <>
          <p>Put this phrase in the About section of {username}'s Roblox profile and save it. You can remove it afterwards.</p>
          <p style={{ fontSize: '1.3rem', fontWeight: 700, userSelect: 'text' }}>{phrase}</p>
          <div className="row">
            <Action disabled={busy} onClick={() => void check()}>
              {busy ? 'Checking' : 'Check my profile'}
            </Action>
            <Quiet onClick={() => void navigator.clipboard.writeText(phrase)}>Copy phrase</Quiet>
          </div>
        </>
      )}
      <button type="button" className="link" onClick={onBack}>
        Back to linking with Roblox sign-in
      </button>
    </div>
  );
}
