import type { AppReply } from '@hardpvp/shared';
import type { Me } from '@hardpvp/shared';
import { Action, Quiet, Rich, TextBox, mark, t, useLoad } from '@hardpvp/ui';
import { useEffect, useRef, useState } from 'react';
import { API_URL, api, insist } from '../net/api.ts';
import { platform } from '../platform.ts';
import { attempt, session, useApp, setMe } from '../state.ts';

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
  const begun = insist(() => api.post(`/v1/auth/${provider}`, { body: { challenge, port } }));
  // Cancelling already counts here, so no browser opens for a sign-in nobody wants any more.
  const { attemptId, url } = await Promise.race([begun, answer.then(() => begun)]);
  // The link works in every browser on this computer, so one that does not open is not the end.
  const opened = await platform.openUrl(url).then(
    () => true,
    () => false,
  );
  onPage({ url, opened });
  const code = await answer;
  return insist(() => api.post('/v1/auth/claim', { body: { attemptId, code, verifier } }));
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
      else setMe(me);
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
        <span>{t('Connecting to HARDPVP')}</span>
        <Quiet onClick={stop}>{t('Cancel')}</Quiet>
      </div>
    );
  }
  return (
    <div className="stack" style={{ gap: '.7rem', justifyItems: 'start' }}>
      <p style={{ fontSize: '1.15rem' }}>{page.opened ? t('Finish signing in in your browser.') : t('Your browser did not open.')}</p>
      <p className="soft" style={{ maxWidth: '30rem' }}>
        {page.opened
          ? t('To use another browser, copy the link and open it there.')
          : t('Copy the link and open it in any browser on this computer.')}
      </p>
      <div className="row">
        <Quiet onClick={() => void attempt(navigator.clipboard.writeText(page.url), t('Link copied'))}>{t('Copy link')}</Quiet>
        <Quiet onClick={stop}>{t('Cancel')}</Quiet>
      </div>
    </div>
  );
}

export function SignIn() {
  const discord = useBrowserSignIn('discord');
  return (
    <div className="stack" style={{ gap: '1.1rem', justifyItems: 'start' }}>
      <p style={{ fontSize: '1.15rem', maxWidth: '30rem' }}>
        {t('Ranked fights in our ER:LC server. Sign in with Discord to get your player number and start playing.')}
      </p>
      {discord.waiting ? (
        <InBrowser page={discord.page} stop={discord.stop} />
      ) : (
        <Action size="big" onClick={discord.start}>
          {t('Sign in with Discord')}
        </Action>
      )}
      <div className="row" style={{ gap: '1.6rem' }}>
        <button type="button" className="link" onClick={() => void attempt(platform.openUrl(new URL('/terms', API_URL).href))}>
          {t('Terms')}
        </button>
        <button type="button" className="link" onClick={() => void attempt(platform.openUrl(new URL('/privacy', API_URL).href))}>
          {t('Privacy policy')}
        </button>
        <Reviewer />
      </div>
    </div>
  );
}

/** For the people who check the app for the Microsoft Store: only in that copy, and only while the backend has a code for them. */
function Reviewer() {
  const [offered, setOffered] = useState(false);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  useEffect(() => {
    void platform
      .fromStore()
      .then(async (store) => store && setOffered((await api.get('/v1/info')).providers.review))
      .catch(() => {});
  }, []);
  if (!offered) return null;
  if (!open) {
    return (
      <button type="button" className="link" onClick={() => setOpen(true)}>
        {t('Reviewer sign-in')}
      </button>
    );
  }
  const signIn = async () => {
    const { token, me } = await api.post('/v1/auth/review', { body: { code: code.trim() } });
    await session.start(token, me);
  };
  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault();
        void attempt(signIn());
      }}
    >
      <TextBox name={t('Reviewer code')} placeholder={t('Reviewer code')} value={code} maxLength={128} autoFocus onChange={setCode} />
      <Action type="submit" size="small" disabled={!code.trim()}>
        {t('Sign in')}
      </Action>
    </form>
  );
}

/**
 * Two ways to prove which Roblox account is yours: signing in to Roblox, once that has been set up,
 * or a code that goes between the app and that account inside the game.
 */
export function LinkRoblox() {
  const roblox = useBrowserSignIn('roblox');
  const [other, setOther] = useState(false);
  const { data, error } = useLoad('providers', () => insist(() => api.get('/v1/info')));
  if (!data && !error) return <p className="soft">{t('Loading')}</p>;
  if (!data?.providers.roblox) return <LinkWithCode />;
  if (other) return <LinkWithCode back={() => setOther(false)} />;
  return (
    <div className="stack" style={{ gap: '1.1rem', justifyItems: 'start' }}>
      <p style={{ fontSize: '1.15rem', maxWidth: '30rem' }}>{t('One step left: link the Roblox account you play with.')}</p>
      {roblox.waiting ? (
        <InBrowser page={roblox.page} stop={roblox.stop} />
      ) : (
        <Action size="big" onClick={roblox.start}>
          {t('Sign in with Roblox')}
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
        {t('Try another way')}
      </button>
    </div>
  );
}

/** `chat` is a message that links the account when it is written in the game. `delivered` is false when nobody by that name was in the server. */
type SentCode = AppReply<'POST /v1/auth/code/begin'>;

function LinkWithCode({ back }: { back?: () => void }) {
  const { server, me } = useApp();
  const [username, setUsername] = useState('');
  const [sent, setSent] = useState<SentCode | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    await attempt(work());
    setBusy(false);
  };
  const send = (name: string) =>
    run(async () => {
      const answer = await api.post('/v1/auth/code/begin', { body: { username: name } });
      setCode('');
      setSent(answer);
    });
  const finish = (typed: string) =>
    run(async () => setMe((await insist(() => api.post('/v1/auth/code/finish', { body: { code: typed } }))).me));

  const again = (
    <div className="row" style={{ gap: '1.6rem' }}>
      <button type="button" className="link" disabled={busy} onClick={() => void send(sent!.username)}>
        {t('No message? Send a new code')}
      </button>
      <button type="button" className="link" disabled={busy} onClick={() => setSent(null)}>
        {t('Other account')}
      </button>
    </div>
  );
  if (sent && !sent.delivered) {
    return (
      <div className="stack" style={{ gap: '1rem', justifyItems: 'start', maxWidth: '33rem' }}>
        <p style={{ fontSize: '1.15rem' }}>
          <Rich
            text={mark('ER:LC did not deliver a code to {name}. Write this in the chat of the game instead, and the account links by itself:')}
            parts={{ name: sent.username }}
          />
        </p>
        <strong className="num" style={{ fontSize: '1.9rem' }}>
          <bdi>{sent.chat}</bdi>
        </strong>
        {again}
      </div>
    );
  }
  if (sent) {
    return (
      <form
        className="stack"
        style={{ gap: '1rem', justifyItems: 'start', maxWidth: '33rem' }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && code.length === 4) void finish(code);
        }}
      >
        <p style={{ fontSize: '1.15rem' }}>
          <Rich
            text={mark('Look at Roblox. {name} gets a message that says {label} with 4 numbers. Type them here.')}
            parts={{ name: sent.username, label: <strong>{'YOUR CODE'}</strong> }}
          />
        </p>
        <div className="row" style={{ alignItems: 'end' }}>
          <TextBox
            label={t('Your code')}
            value={code}
            maxLength={30}
            autoFocus
            onChange={(text) => {
              const typed = text.replace(/\D/g, '').slice(0, 4);
              setCode(typed);
              if (!busy && typed.length === 4 && typed !== code) void finish(typed);
            }}
          />
          <Action type="submit" disabled={busy || code.length < 4}>
            {busy ? t('Checking') : t('Link account')}
          </Action>
        </div>
        {sent.chat && (
          <p className="soft row" style={{ gap: '.5rem' }}>
            <Rich
              text={mark('Or write {message} in the chat of the game, and this links by itself.')}
              parts={{ message: <span className="key num">{sent.chat}</span> }}
            />
          </p>
        )}
        {again}
      </form>
    );
  }
  const ready = !busy && username.trim().length >= 3;
  return (
    <form
      className="stack"
      style={{ gap: '1rem', justifyItems: 'start', maxWidth: '33rem' }}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) void send(username);
      }}
    >
      <p style={{ fontSize: '1.15rem' }}>
        {back
          ? t('Join our server with the Roblox account you want to link, then we send it a code inside the game.')
          : t('One step left. Join our server with the Roblox account you want to link, then we send it a code inside the game.')}
      </p>
      <Quiet disabled={!server?.joinUrl || server.serverOpen === false} onClick={() => void attempt(platform.openUrl(server!.joinUrl!))}>
        {t('Join server')}
      </Quiet>
      <div className="row" style={{ alignItems: 'end' }}>
        <TextBox label={t('Your Roblox username')} value={username} maxLength={20} onChange={setUsername} />
        <Action type="submit" disabled={!ready}>
          {busy ? t('Sending') : t('Send code')}
        </Action>
      </div>
      {back && (
        <button type="button" className="link" onClick={back}>
          {t('Sign in with Roblox instead')}
        </button>
      )}
      {me?.access.includes('owner') && (
        <button
          type="button"
          className="link"
          disabled={!ready}
          onClick={() => void run(() => api.staff('linkByName', { username, number: me.number }))}
        >
          {t('Link without a code (owners only)')}
        </button>
      )}
    </form>
  );
}
