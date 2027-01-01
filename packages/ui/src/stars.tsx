import type { StarEntry, StarKind } from '@hardpvp/shared';
import type { ReactNode } from 'react';
import { ago } from './bits.tsx';
import { mark, t } from './texts.ts';

export const STAR_KIND: Record<StarKind, string> = {
  win: mark('Ranked win'),
  loss: mark('Ranked match played'),
  daily: mark('First ranked match of the day'),
  mission: mark('Mission finished'),
  week: mark('All missions of the week'),
  level: mark('New rank reached'),
  first: mark('First match'),
  event: mark('Event prize'),
  clan: mark('New gang'),
  number: mark('New ID'),
  cosmetic: mark('From the store'),
  bundle: mark('Bundle'),
  member: mark('Membership'),
  bought: mark('Bought'),
  gift: mark('Gift from staff'),
  refund: mark('Payment returned'),
  fix: mark('Corrected by staff'),
};
export const bigNumber = (n: number): string => n.toLocaleString('en-US');
export const gain = (n: number): string => `${n > 0 ? '+' : ''}${bigNumber(n)}`;

/** One line in the book of Hard Stars. */
export function StarRow({ entry: { kind, note, amount, after, at }, who }: { entry: StarEntry; who?: ReactNode }) {
  return (
    <div className="row between" style={{ padding: '.45rem 0' }}>
      <span className="grow">
        {who}
        <strong style={{ display: 'block' }}>{t(STAR_KIND[kind])}</strong>
        {note && (
          <span className="soft">
            <bdi>{note}</bdi>
          </span>
        )}
      </span>
      <span className="num" style={{ textAlign: 'end' }}>
        <bdi className={amount < 0 ? 'soft' : 'brand-text'} style={{ fontWeight: 600 }}>
          {gain(amount)}
        </bdi>
        <span className="faint" style={{ display: 'block' }}>
          {t('Balance {n}', { n: bigNumber(after) })}
        </span>
      </span>
      <span className="faint" style={{ minWidth: '6rem', textAlign: 'end' }}>
        {ago(at)}
      </span>
    </div>
  );
}
