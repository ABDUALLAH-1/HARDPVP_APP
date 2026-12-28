import type { CountyMap as County, FightRules as Rules, MapSpots } from '@hardpvp/shared';
import { Wordmark } from '@hardpvp/brand/logo';
import { Action, CountyMap, Quiet, RulesText, t, useLanguage, useLoad } from '@hardpvp/ui';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { attempt, useApp } from '../state.ts';

const useRules = () => useLoad('fight-rules', () => api.get<{ rules: Rules }>('/v1/fight-rules'));

/** What is allowed in a fight, to read any time. */
export function FightRules() {
  const language = useLanguage();
  const { data, error, reload } = useRules();
  return (
    <div className="page">
      <h1>{t('Fight rules')}</h1>
      <div className="scroll">
        {data ? <RulesText text={data.rules[language]} dir={language === 'ar' ? 'rtl' : 'ltr'} /> : <p className="soft">{error || t('Loading')}</p>}
        {data && <WhereYouFight />}
      </div>
      {!data && error && <Quiet onClick={reload}>{t('Try again')}</Quiet>}
    </div>
  );
}

/** The first page in the game. It asks to accept the Fight Rules, the first time and after an important change. */
export function Welcome() {
  const name = useApp((s) => s.me?.card?.name);
  const language = useLanguage();
  const [busy, setBusy] = useState(false);
  const { data, error, reload } = useRules();
  const accept = async () => {
    setBusy(true);
    const ok = await attempt(api.post('/v1/fight-rules/accept', { version: data!.rules.version }), t('Good luck in your matches'));
    setBusy(false);
    // Owners may have changed them while this page was open.
    if (!ok) return reload();
    useApp.setState((s) => (s.me ? { me: { ...s.me, rulesDue: false } } : s));
  };
  return (
    <div className="welcome-page">
      <section>
        <Wordmark className="wordmark" />
        <h1>{name ? t('Welcome, {name}', { name }) : t('Fight rules')}</h1>
        <p>{t('These rules keep every fight fair. You accept them once, and again only after an important change.')}</p>
        <Action size="big" disabled={busy || !data} onClick={() => void accept()}>
          {t('I accept the rules')}
        </Action>
      </section>
      <article>
        <h2>{t('Fight rules')}</h2>
        <div className="scroll">
          {data ? <RulesText text={data.rules[language]} dir={language === 'ar' ? 'rtl' : 'ltr'} /> : <p className="soft">{error || t('Loading')}</p>}
          {!data && error && <Quiet onClick={reload}>{t('Try again')}</Quiet>}
        </div>
      </article>
    </div>
  );
}

/** Only the Arenas. Where players are right now is for staff alone, or it would be a wallhack. */
function WhereYouFight() {
  const { data } = useLoad('map', () => api.get<{ county: County; spots: MapSpots }>('/v1/map'));
  if (!data || data.spots.arenas.length === 0) return null;
  return (
    <section className="stack" style={{ marginTop: '1.8rem' }}>
      <h2>{t('Where you fight')}</h2>
      <CountyMap county={data.county} spots={data.spots} tall="clamp(18rem, 52vh, 36rem)" />
    </section>
  );
}
