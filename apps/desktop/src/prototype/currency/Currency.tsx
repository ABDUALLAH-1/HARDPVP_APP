/**
 * PROTOTYPE, throwaway. Do not merge.
 * Decided: the currency is called Hard Stars and is always the star of the logo, in the blue of the logo.
 * Decided: the icon follows the balance. The star evolves (set A) and is then collected up to a vault (set B), as one ladder.
 * Turned down: Brass, Rocks and Loot, gems in other colours and shapes, one box that fills up (see the earlier commits of this branch).
 */
import { useState } from 'react';
import './currency.css';
import { ICONS, starUrl } from './icons.ts';
import { PROTOTYPE, useProto } from './mode.ts';

const NAME = 'Hard Stars';
const n = (value: number) => value.toLocaleString('en-US');

function useStars() {
  const { balance } = useProto();
  const step = ICONS.findLastIndex((icon) => balance >= icon.from);
  return { balance, step, next: ICONS[step + 1] };
}

/** Always in sight. One click shows every icon there is to reach. */
export function Currency() {
  const { balance, step, next } = useStars();
  const [open, setOpen] = useState(true);
  if (!PROTOTYPE) return null;
  return (
    <div className="cur">
      <button type="button" aria-expanded={open} aria-label={`${n(balance)} ${NAME}`} onClick={() => setOpen(!open)}>
        <img key={step} className="cur-hit" src={starUrl(step)} alt="" />
        <b className="num">{n(balance)}</b>
      </button>
      {open && (
        <div className="cur-sheet">
          <h2>
            {n(balance)} {NAME}
          </h2>
          <p className="soft num">{next ? `${n(next.from - balance)} more for ${next.name}` : 'You reached the top.'}</p>
          <ol>
            {ICONS.map((icon, i) => (
              <li key={icon.name} className={i === step ? 'now' : i > step ? 'later' : ''}>
                <img src={starUrl(i)} alt="" />
                <span>{icon.name}</span>
                <span className="soft num">{n(icon.from)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/** Not part of the design: pretends to earn and spend. */
export function CurrencySwitcher() {
  const { balance, step } = useStars();
  const pay = (by: number) => useProto.setState({ balance: Math.max(0, balance + by) });
  return (
    <aside className="cur-bar" dir="ltr" aria-label="Prototype controls">
      <div>
        {ICONS.map((icon, i) => (
          <button type="button" key={icon.name} aria-label={`${icon.name}, from ${n(icon.from)}`} aria-pressed={i === step} onClick={() => useProto.setState({ balance: i ? Math.round(icon.from * 1.12) : 35 })}>
            <img src={starUrl(i)} alt="" />
          </button>
        ))}
      </div>
      <div>
        <button type="button" onClick={() => pay(Math.max(45, Math.round(balance * 0.3)))}>Earn</button>
        <button type="button" onClick={() => pay(-Math.max(45, Math.round(balance * 0.4)))}>Spend</button>
      </div>
    </aside>
  );
}
