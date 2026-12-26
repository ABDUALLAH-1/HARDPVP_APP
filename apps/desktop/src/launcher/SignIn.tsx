import type { Me } from '@hardpvp/shared';
import { useRef, useState } from 'react';
import { api, insist } from '../net/api.ts';
import { platform } from '../platform.ts';
import { attempt, session, useApp } from '../state.ts';
import { Action, Quiet } from '../ui/bits.tsx';
import { TextBox } from '../ui/controls.tsx';
import { useLoad } from '../ui/useLoad.ts';

const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

type Provider = 'discord' | 'roblox';
/** The sign-in page, once there is one. `opened` is false when Windows could not open a browser. */
type SignInPage = { url: string; opened: boolean };

/** Opens the browser, waits for it to come back to this computer and finishes the sign-in. */
async function throughBrowser(provider: Provider, onCancel: (cancel: () => void) => void, onPage: (page: SignInPage) => void) {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const { port, answer, cancel } = await platform.waitForBrowser();
  onCancel(cancel);
  const challenge = base64url(new Uint8Array(digest));
  const begun = insist(() => api.post<{ attemptId: string; url: string }>(`/v1/auth/${provider}`, { challenge, port }));
  // Cancelling already counts here, so no browser opens for a sign-in nobody wants any more.
  const { attemptId, url } = await Promise.race([begun, answer.then(() => begun)]);
  // The link works in every browser on this computer, so one that does not open is not the end.
  const opened = await platform.openUrl(url).then(
    () => true,
    () => false,
  );
  onPage({ url, opened });
  const code = await answer;
  return insist(() => api.post<{ token: string | null; me: Me }>('/v1/auth/claim', { attemptId, code, verifier }));
}

function useBrowserSignIn(provider: Provider) {
  const [waiting, setWaiting] = useState(false);
  const [page, setPage] = useState<SignInPage | null>(null);
  const cancel = useRef(() => {});
  const start = async () => {
    setPage(null);
    setWaiting(true);
    try {
      const { token, me } = await throughBrowser(provider, (c) => (cancel.current = c), setPage);
      if (token) await session.start(token, me);
      else useApp.setState({ me });
    } catch (error) {
      if ((error as Error).message !== 'cancelled') await attempt(Promise.reject(error));
    } finally {
      setWaiting(false);
    }
  };
  return { waiting, page, start: () => void start(), stop: () => cancel.current() };
}

function InBrowser({ page, stop }: { page: SignInPage | null; stop: () => void }) {
  if (!page) {
    return (
      <div className="row">
        <span>Connecting to HARDPVP</span>
        <Quiet onClick={stop}>Cancel</Quiet>
      </div>
    );
  }
  return (
    <div className="stack" style={{ gap: '.7rem', justifyItems: 'start' }}>
      <p style={{ fontSize: '1.15rem' }}>{page.opened ? 'Finish signing in in your browser.' : 'Your browser did not open.'}</p>
      <p className="soft" style={{ maxWidth: '30rem' }}>
        {page.opened ? 'To use another browser, copy the link and open it there.' : 'Copy the link and open it in any browser on this computer.'}
      </p>
      <div className="row">
        <Quiet onClick={() => void attempt(navigator.clipboard.writeText(page.url), 'Link copied')}>Copy link</Quiet>
        <Quiet onClick={stop}>Cancel</Quiet>
      </div>
    </div>
  );
}

export function SignIn() {
  const discord = useBrowserSignIn('discord');
  return (
    <div className="stack" style={{ gap: '1.1rem', justifyItems: 'start' }}>
      <p style={{ fontSize: '1.15rem', maxWidth: '30rem' }}>
        Ranked fights in our ER:LC server. Sign in with Discord to get your player number and start playing.
      </p>
      {discord.waiting ? (
        <InBrowser page={discord.page} stop={discord.stop} />
      ) : (
        <Action size="big" onClick={discord.start}>
          Sign in with Discord
        </Action>
      )}
    </div>
  );
}

/**
 * Two ways to prove which Roblox account is yours: signing in to Roblox, once that has been set up,
 * or putting a few words on your profile, which needs nothing but the profile itself.
 */
export function LinkRoblox() {
  const roblox = useBrowserSignIn('roblox');
  const [other, setOther] = useState(false);
  const { data, error } = useLoad('providers', () => insist(() => api.get<{ providers: { roblox: boolean } }>('/v1/info')));
  if (!data && !error) return <p className="soft">Loading</p>;
  if (!data?.providers.roblox) return <LinkByProfile />;
  if (other) return <LinkByProfile back={() => setOther(false)} />;
  return (
    <div className="stack" style={{ gap: '1.1rem', justifyItems: 'start' }}>
      <p style={{ fontSize: '1.15rem', maxWidth: '30rem' }}>One step left: link the Roblox account you play with.</p>
      {roblox.waiting ? (
        <InBrowser page={roblox.page} stop={roblox.stop} />
      ) : (
        <Action size="big" onClick={roblox.start}>
          Sign in with Roblox
        </Action>
      )}
      <button
        type="button"
        className="link"
        onClick={() => {
          roblox.stop();
          setOther(true);
        }}
      >
        Try another way
      </button>
    </div>
  );
}

interface ProfileCode {
  robloxId: string;
  username: string;
  words: string;
}

function LinkByProfile({ back }: { back?: () => void }) {
  const me = useApp((s) => s.me);
  const [username, setUsername] = useState('');
  const [code, setCode] = useState<ProfileCode | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    await attempt(work());
    setBusy(false);
  };
  const begin = (name: string, fresh = false) =>
    run(async () => setCode(await insist(() => api.post<ProfileCode>('/v1/auth/profile/begin', { username: name, fresh }))));
  const finish = () =>
    run(async () => useApp.setState({ me: (await insist(() => api.post<{ me: Me }>('/v1/auth/profile/finish'))).me }));

  if (code) {
    return (
      <div className="stack" style={{ gap: '1.1rem', justifyItems: 'start', maxWidth: '34rem' }}>
        <p style={{ fontSize: '1.15rem' }}>Put these words on the Roblox profile of {code.username}.</p>
        <div className="row profile-words">
          <strong>{code.words}</strong>
          <Quiet onClick={() => void attempt(navigator.clipboard.writeText(code.words), 'Words copied')}>Copy words</Quiet>
        </div>
        <ol className="steps">
          <li>
            Open your profile and press the edit button.{' '}
            <button
              type="button"
              className="link"
              onClick={() => void attempt(platform.openUrl(`https://www.roblox.com/users/${code.robloxId}/profile`))}
            >
              Open my profile
            </button>
          </li>
          <li>Paste the words in About and save. You can keep the text you already have.</li>
          <li>Come back here and check. After that you can remove the words.</li>
        </ol>
        <Action disabled={busy} onClick={() => void finish()}>
          {busy ? 'Checking' : 'Check my profile'}
        </Action>
        <div className="row" style={{ gap: '1.6rem' }}>
          <button type="button" className="link" disabled={busy} onClick={() => void begin(code.username, true)}>
            Roblox hides the words? Get others
          </button>
          <button type="button" className="link" disabled={busy} onClick={() => setCode(null)}>
            Other account
          </button>
        </div>
      </div>
    );
  }
  const ready = !busy && username.trim().length >= 3;
  return (
    <form
      className="stack"
      style={{ gap: '1rem', justifyItems: 'start', maxWidth: '33rem' }}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) void begin(username);
      }}
    >
      <p style={{ fontSize: '1.15rem' }}>
        {back ? 'Type your Roblox username. We give you four words to put on your profile for a moment.' : 'One step left: link the Roblox account you play with. We give you four words to put on your Roblox profile for a moment.'}
      </p>
      <div className="row" style={{ alignItems: 'end' }}>
        <TextBox label="Your Roblox username" value={username} maxLength={20} onChange={setUsername} />
        <Action type="submit" disabled={!ready}>
          {busy ? 'Looking' : 'Get my words'}
        </Action>
      </div>
      {back && (
        <button type="button" className="link" onClick={back}>
          Sign in with Roblox instead
        </button>
      )}
      {me?.role === 'owner' && (
        <button
          type="button"
          className="link"
          disabled={!ready}
          onClick={() => void run(() => api.staff('linkByName', { username, number: me.number }))}
        >
          Link without a check (owners only)
        </button>
      )}
    </form>
  );
}
