import type { FightRules as Rules } from '@hardpvp/shared';
import { Action, Quiet, RulesText, t, useLanguage, useLoad } from '@hardpvp/ui';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { attempt, go, useApp } from '../state.ts';
import { platform } from '../platform.ts';

/** What is allowed in a fight. Before the first Match, and after an important change, it asks to be accepted. */
export function FightRules() {
  const me = useApp((s) => s.me);
  const language = useLanguage();
  const [busy, setBusy] = useState(false);
  const { data, error, reload } = useLoad('fight-rules', () => api.get<{ rules: Rules }>('/v1/fight-rules'));
  const due = me?.rulesDue === true;
  const accept = async () => {
    setBusy(true);
    const ok = await attempt(api.post('/v1/fight-rules/accept', { version: data!.rules.version }), t('Good luck in your matches'));
    setBusy(false);
    // Owners may have changed them while this page was open.
    if (!ok) return reload();
    useApp.setState((s) => (s.me ? { me: { ...s.me, rulesDue: false } } : s));
    go(platform.surface === 'overlay' ? 'play' : 'home');
  };
  return (
    <div className="page">
      <h1>{t('Fight rules')}</h1>
      <div className="scroll">
        {data ? <RulesText text={data.rules[language]} dir={language === 'ar' ? 'rtl' : 'ltr'} /> : <p className="soft">{error || t('Loading')}</p>}
      </div>
      {!data && error && <Quiet onClick={reload}>{t('Try again')}</Quiet>}
      {data && due && (
        <div className="row wrap" style={{ gap: '1.4rem' }}>
          <Action size="big" disabled={busy} onClick={() => void accept()}>
            {t('I accept the rules')}
          </Action>
          <p className="soft">{t('You need to accept them once before you can play a match.')}</p>
        </div>
      )}
    </div>
  );
}
