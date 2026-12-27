import { STAR_STEPS, starStep, type StarStep } from '@hardpvp/shared';
import { bigNumber, t } from '@hardpvp/ui';
import { useEffect, useRef, useState } from 'react';
import { go, useApp } from '../state.ts';
import bright from './stars/bright.svg';
import chest from './stars/chest.svg';
import pile from './stars/pile.svg';
import shooting from './stars/shooting.svg';
import spark from './stars/spark.svg';
import vault from './stars/vault.svg';

const ICONS: Record<StarStep, string> = { spark, bright, pile, chest, vault, shooting };

/** `total` is everything somebody ever collected, or nothing for the plain star next to a price. */
export function StarIcon({ total = 0, size = '2em' }: { total?: number; size?: string }) {
  return <StepIcon step={STAR_STEPS[starStep(total)]!} size={size} />;
}
export function StepIcon({ step, size }: { step: StarStep; size: string }) {
  return <img src={ICONS[step]} alt="" draggable={false} style={{ width: size, height: size, flex: 'none' }} />;
}

/** An amount of Hard Stars with its star. */
export function StarAmount({ amount, plus = false }: { amount: number; plus?: boolean }) {
  return (
    <span className="star-amount num" role="img" aria-label={t('{n} Hard Stars', { n: bigNumber(amount) })}>
      <StarIcon />
      <bdi>
        {plus && '+'}
        {bigNumber(amount)}
      </bdi>
    </span>
  );
}

/** Your balance, on every page. Jumps when Hard Stars come in. */
export function StarBalance({ current, dock = false }: { current: boolean; dock?: boolean }) {
  const stars = useApp((s) => s.me?.stars);
  const last = useRef(stars?.balance);
  const [hits, setHits] = useState(0);
  useEffect(() => {
    if (stars && last.current !== undefined && stars.balance > last.current) setHits((n) => n + 1);
    last.current = stars?.balance;
  }, [stars]);
  if (!stars) return null;
  return (
    <button
      type="button"
      className={dock ? 'shear' : 'balance'}
      aria-current={current ? 'page' : undefined}
      aria-label={t('Hard Stars: {n}', { n: bigNumber(stars.balance) })}
      onClick={() => go('stars')}
    >
      <span key={hits} className={hits ? 'star-hit' : ''} style={{ display: 'grid' }}>
        <StarIcon total={stars.total} size={dock ? '1.9rem' : '2.1rem'} />
      </span>
      <bdi className="num">{bigNumber(stars.balance)}</bdi>
    </button>
  );
}
