import {
  ID_LENGTHS,
  STAR_STEPS,
  clanPrice,
  dailyStars,
  idPrice,
  rules,
  saleNow,
  starStep,
  starSteps,
  type StarStep,
  type StarsPage,
} from '@hardpvp/shared';
import { Action, Ask, Quiet, StarRow, TextBox, bigNumber, count, dateText, facts, playerNumber, t, useLoad } from '@hardpvp/ui';
import { useState, type ReactNode } from 'react';
import { api } from '../net/api.ts';
import { platform } from '../platform.ts';
import { attempt, go, useApp } from '../state.ts';
import { Looks } from './Looks.tsx';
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

/** Your Hard Stars: the balance, the icons, how to earn them and what they buy. */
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
      </header>
      <div className="scroll stack" style={{ gap: '1.9rem', alignContent: 'start' }}>
        <Looks />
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
        {rules.shopOpen && <Shop balance={balance} />}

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

function Shop({ balance }: { balance: number }) {
  const now = Date.now();
  const sale = saleNow(now);
  const { storeUrl } = rules;
  const packs = rules.packs.filter((pack) => pack.url || storeUrl);
  const clan = clanPrice(now);
  return (
    <section className="stack">
      <div className="row between wrap">
        <h2>{t('Shop')}</h2>
        {sale > 0 && (
          <strong className="ice">
            {rules.saleUntil ? t('{n}% off until {date}', { n: sale, date: dateText(rules.saleUntil) }) : t('{n}% off', { n: sale })}
          </strong>
        )}
      </div>
      <div className="list">
        {rules.clansOpen && clan > 0 && (
          <Line
            title={t('A clan of your own')}
            note={t('Up to {n} players. The tag shows in front of your name.', { n: rules.clanSize })}
            amount={
              <span className="row">
                <StarAmount amount={clan} />
                <Quiet onClick={() => go('clans')}>{t('Clans')}</Quiet>
              </span>
            }
          />
        )}
        <BuyId balance={balance} />
      </div>
      {(packs.length > 0 || storeUrl) && (
        <div className="stack">
          <h2>{t('Get more Hard Stars')}</h2>
          <p className="soft">
            {t('You pay in our store in your browser. Staff add the Hard Stars after they check your order, so write your player number {id} in it.', {
              id: playerNumber(useApp.getState().me!.number),
            })}
          </p>
          <div className="packs">
            {packs.map((pack) => (
              <button type="button" key={`${pack.stars} ${pack.url}`} onClick={() => void attempt(platform.openUrl(pack.url || storeUrl))}>
                <StarIcon total={pack.stars} size="3.6rem" />
                <strong className="num">
                  <bdi>{bigNumber(pack.stars)}</bdi>
                </strong>
                <span className="ice">
                  <bdi>{pack.price}</bdi>
                </span>
              </button>
            ))}
          </div>
          {storeUrl && (
            <div>
              <Quiet onClick={() => void attempt(platform.openUrl(storeUrl))}>{t('Open the store')}</Quiet>
            </div>
          )}
        </div>
      )}
      <p className="faint">{t('Hard Stars never buy ranks, wins or kills.')}</p>
    </section>
  );
}

/** A shorter ID, or any free one somebody likes. */
function BuyId({ balance }: { balance: number }) {
  const mine = useApp((s) => s.me?.number);
  const [text, setText] = useState('');
  const [asking, setAsking] = useState(false);
  const now = Date.now();
  const lengths = ID_LENGTHS.flatMap((length) => {
    const price = idPrice(10 ** (length - 1), now);
    return price === null ? [] : [{ length, price }];
  });
  if (lengths.length === 0 || mine === undefined) return null;
  const number = Number(text);
  const price = text ? idPrice(number, now) : null;
  const problem = !text
    ? null
    : price === null
      ? t('IDs of this length are not for sale.')
      : number === mine
        ? t('This is already your ID.')
        : price > balance
          ? t('You need {n} more Hard Stars.', { n: bigNumber(price - balance) })
          : null;
  return (
    <div className="stack" style={{ padding: '.7rem 0' }}>
      <div>
        <strong>{t('Choose your ID')}</strong>
        <p className="soft">{t('Yours is {id}. Your old ID stays yours and still finds you.', { id: playerNumber(mine) })}</p>
      </div>
      <ul className="id-prices">
        {lengths.map(({ length, price: cost }) => (
          <li key={length}>
            <span className="soft">{count(length, '{n} digit', '{n} digits')}</span>
            <StarAmount amount={cost} />
          </li>
        ))}
      </ul>
      <form
        className="row wrap"
        style={{ alignItems: 'end' }}
        onSubmit={(e) => {
          e.preventDefault();
          if (price !== null && !problem) setAsking(true);
        }}
      >
        <TextBox label={t('New ID')} dir="ltr" value={text} maxLength={6} onChange={(value) => setText(value.replace(/\D/g, '').replace(/^0+/, ''))} />
        <Action size="small" type="submit" disabled={price === null || !!problem}>
          {t('Buy')}
        </Action>
        {price !== null && <StarAmount amount={price} />}
      </form>
      {problem && <p className="soft">{problem}</p>}
      {asking && price !== null && (
        <Ask
          title={t('Buy the ID {id}?', { id: playerNumber(number) })}
          button={t('Buy for {n}', { n: bigNumber(price) })}
          ready
          onSend={async () => {
            const ok = await attempt(api.post('/v1/stars/number', { number, price }), t('Your ID is now {id}', { id: playerNumber(number) }));
            if (ok) setText('');
            return ok;
          }}
          onClose={() => setAsking(false)}
        >
          <p className="soft num">{t('From {before} to {after}.', { before: bigNumber(balance), after: bigNumber(balance - price) })}</p>
        </Ask>
      )}
    </div>
  );
}
