import { STAR_STEPS, dailyStars, rules, starStep, starSteps, type StarStep, type StarsPage } from '@hardpvp/shared';
import { Quiet, StarRow, bigNumber, count, facts, t, useLoad } from '@hardpvp/ui';
import type { ReactNode } from 'react';
import { api } from '../net/api.ts';
import { openStore, useApp } from '../state.ts';
import { StarAmount, StarIcon, StepIcon } from '../ui/stars.tsx';

/** Names of their own, the same in every language. */
const STEP_NAME: Record<StarStep, string> = {
  spark: 'Spark',
  bright: 'Bright Star',
  pile: 'Pile',
  chest: 'Chest',
  vault: 'Vault',
  shooting: 'Shooting Star',
};

/** Your Hard Stars: the balance, the icons, how to earn them and what came of them. The Store is a page of its own. */
export function Stars() {
  const me = useApp((s) => s.me);
  // The balance in the key: whatever changes it also changes what this page shows.
  const { data, error } = useLoad(`stars:${me?.stars.balance}`, () => api.get<StarsPage>('/v1/stars'), 60_000);
  if (!me) return null;
  const { balance, total } = me.stars;
  const steps = starSteps();
  const reached = starStep(total);
  const next = steps[reached + 1];
  return (
    <div className="page">
      <header className="row" style={{ gap: '1.2rem' }}>
        <StarIcon total={total} size="6rem" />
        <div>
          <h1>{t('Hard Stars')}</h1>
          <p className="score" style={{ fontSize: '2.6rem', lineHeight: 1.1 }}>
            <bdi>{bigNumber(balance)}</bdi>
          </p>
          {balance < 0 && <p className="alarm">{t('A payment was returned. You can buy again once you are above 0.')}</p>}
        </div>
        <span className="grow" />
        {rules.shopOpen && <Quiet onClick={() => openStore()}>{t('Open the store')}</Quiet>}
      </header>
      <div className="scroll stack" style={{ gap: '1.9rem', alignContent: 'start' }}>
        <section>
          <h2>{t('Icons')}</h2>
          <p className="soft">
            {next === undefined
              ? t('You have collected every icon.')
              : t('Collect {n} more for the next icon. Spending never takes an icon away.', { n: bigNumber(next - total) })}
          </p>
          <ol className="star-steps">
            {STAR_STEPS.map((step, i) => (
              <li key={step} className={i > reached ? 'later' : i === reached ? 'now' : ''} aria-current={i === reached || undefined}>
                <StepIcon step={step} size="5.6rem" />
                <bdi>{STEP_NAME[step]}</bdi>
                <span className="soft num">{bigNumber(steps[i]!)}</span>
              </li>
            ))}
          </ol>
        </section>

        <Earn page={data} />

        <p className="faint">{t('Hard Stars never buy ranks, wins or kills.')}</p>
        <section>
          <h2>{t('History')}</h2>
          {error && !data && <p className="alarm">{error}</p>}
          {data?.history.length === 0 && <p className="soft">{t('Play a match to earn your first Hard Stars.')}</p>}
          <div className="list">
            {data?.history.map((entry) => (
              <StarRow key={entry.id} entry={entry} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function Line({ title, note, amount }: { title: string; note?: string | false; amount: ReactNode }) {
  return (
    <div className="row between" style={{ padding: '.5rem 0' }}>
      <span className="grow">
        <strong>{title}</strong>
        {note && (
          <span className="soft" style={{ display: 'block' }}>
            {note}
          </span>
        )}
      </span>
      {amount}
    </div>
  );
}

function Earn({ page }: { page: StarsPage | null }) {
  const days = page?.days ?? 1;
  const daily = dailyStars(days);
  const best = dailyStars(rules.starsDailyDays);
  return (
    <section>
      <h2>{t('How to earn them')}</h2>
      <div className="list">
        {daily > 0 && (
          <Line
            title={t('First ranked match of the day')}
            note={facts(
              page && !page.dailyOpen && t('Done today'),
              days > 1 && count(days, '{n} day in a row', '{n} days in a row'),
              daily < best && t('Grows to {n}', { n: best }),
            )}
            amount={<StarAmount amount={daily} plus />}
          />
        )}
        {rules.starsWin > 0 && rules.starsDayMax > 0 && (
          <Line
            title={t('Ranked win')}
            note={facts(
              rules.starsLoss > 0 && t('{n} for a loss', { n: rules.starsLoss }),
              t('{n} of {max} today', { n: page?.today ?? 0, max: rules.starsDayMax }),
            )}
            amount={<StarAmount amount={rules.starsWin} plus />}
          />
        )}
        {rules.starsMission > 0 && (
          <Line
            title={t('Each finished mission')}
            note={rules.starsAllMissions > 0 && t('{n} more for all three', { n: rules.starsAllMissions })}
            amount={<StarAmount amount={rules.starsMission} plus />}
          />
        )}
        {rules.starsLevel > 0 && (
          <Line title={t('Each new rank')} note={t('Bronze, Silver and so on. Once for each player.')} amount={<StarAmount amount={rules.starsLevel} plus />} />
        )}
      </div>
    </section>
  );
}
