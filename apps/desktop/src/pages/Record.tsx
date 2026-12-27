import type { Appeal, OwnRecord } from '@hardpvp/shared';
import { LongText, Quiet, count, dateText, facts, t, useLoad } from '@hardpvp/ui';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { attempt } from '../state.ts';

const useRecord = () => useLoad('record', () => api.get<OwnRecord>('/v1/record'), 30_000);

/** The warnings of the player who is signed in. Says nothing when there are none. */
export function OwnWarnings() {
  const { data } = useRecord();
  if (!data?.warnings.length) return null;
  const state = { counts: null, expired: t('no longer counts'), removed: t('taken back'), paid: t('paid with a ban') };
  return (
    <section>
      <div className="row between">
        <h2>{t('Your warnings')}</h2>
        <span className="soft num">{t('{points} of {limit} warning points', { points: data.points, limit: data.limit })}</span>
      </div>
      <p className="soft">{t('When the points reach the limit, you are banned from the game for a while.')}</p>
      <div className="list">
        {data.warnings.map((w) => (
          <div className="row between" key={w.id} style={{ opacity: w.state === 'counts' ? 1 : 0.6 }}>
            <span className="grow">
              <bdi>{w.reason}</bdi>
              <span className="soft num" style={{ display: 'block' }}>
                {facts(dateText(w.at), count(w.points, '{n} point', '{n} points'), state[w.state])}
              </span>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** For somebody who is banned: ask the staff to end the ban, and read what they answered. */
export function OwnAppeal() {
  const { data, error, reload } = useRecord();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  if (!data) return error ? <p className="alarm">{error}</p> : null;
  if (data.appeal) return <Sent appeal={data.appeal} />;
  return (
    <form
      className="stack"
      style={{ justifyItems: 'start', maxWidth: '33rem' }}
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        void attempt(api.post('/v1/appeals', { text }), t('Appeal sent')).then((ok) => {
          setBusy(false);
          if (ok) reload();
        });
      }}
    >
      <LongText
        label={t('Ask the staff to end the ban')}
        hint={t('Say what happened. You can send one appeal for each ban.')}
        value={text}
        maxLength={800}
        onChange={setText}
        style={{ width: '100%' }}
      />
      <Quiet type="submit" disabled={busy || text.trim().length < 10}>
        {t('Send appeal')}
      </Quiet>
    </form>
  );
}

function Sent({ appeal }: { appeal: Appeal }) {
  if (!appeal.closed) return <p>{t('Your appeal is with the staff. Their answer shows here.')}</p>;
  return (
    <div className="stack" style={{ gap: '.3rem', maxWidth: '33rem' }}>
      <strong>{appeal.closed.accepted ? t('Your appeal was accepted') : t('Your appeal was refused')}</strong>
      {appeal.closed.answer && (
        <p className="soft">
          <bdi>{appeal.closed.answer}</bdi>
        </p>
      )}
    </div>
  );
}
