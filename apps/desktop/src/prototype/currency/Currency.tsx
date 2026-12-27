/**
 * PROTOTYPE, throwaway. Do not merge.
 * Decided: the currency is called Hard Stars and is always the star of the logo, in the blue of the logo.
 * Turned down: Brass, Rocks and Loot, gems in other colours and gems in other shapes (see the earlier commits of this branch).
 * Question now: how does the icon show how many a Player has? Switchable with ?variant=:
 *   A  one star that evolves
 *   B  from one star to a vault, the pile, bag and chest that other games use
 *   C  one box that fills up
 */
import { useEffect, useState } from 'react';
import './currency.css';
import { SETS, starUrl, type Variant } from './icons.ts';
import { PROTOTYPE, useProto } from './mode.ts';

/** What a balance has to reach for the next icon. Placeholders: how much a win pays is not decided. */
const STEPS = [0, 100, 500, 2_500, 10_000, 50_000];
const NAME = 'Hard Stars';
const n = (value: number) => value.toLocaleString('en-US');

function useStars() {
  const { variant, balance } = useProto();
  const step = STEPS.findLastIndex((from) => balance >= from);
  return { variant, balance, step, next: STEPS[step + 1], icons: SETS[variant].icons };
}

/** Always in sight. One click shows every icon there is to reach. */
export function Currency() {
  const { variant, balance, step, next, icons } = useStars();
  const [open, setOpen] = useState(true);
  if (!PROTOTYPE) return null;
  return (
    <div className="cur">
      <button type="button" aria-expanded={open} aria-label={`${n(balance)} ${NAME}`} onClick={() => setOpen(!open)}>
        <img key={`${variant}${step}`} className="cur-hit" src={starUrl(variant, step)} alt="" />
        <b className="num">{n(balance)}</b>
      </button>
      {open && (
        <div className="cur-sheet">
          <h2>
            {n(balance)} {NAME}
          </h2>
          <p className="soft num">{next === undefined ? 'You have the last icon.' : `${n(next - balance)} more for ${icons[step + 1]!.name}`}</p>
          <ol>
            {icons.map((icon, i) => (
              <li key={icon.name} className={i === step ? 'now' : i > step ? 'later' : ''}>
                <img src={starUrl(variant, i)} alt="" />
                <span>{icon.name}</span>
                <span className="soft num">{n(STEPS[i]!)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

const KEYS: Variant[] = ['A', 'B', 'C'];
function flip(by: number): void {
  const to = KEYS[(KEYS.indexOf(useProto.getState().variant) + by + KEYS.length) % KEYS.length]!;
  useProto.setState({ variant: to });
  try {
    const url = new URL(location.href);
    url.searchParams.set('variant', to);
    history.replaceState(null, '', url);
  } catch {
    // A sandboxed frame may refuse. The variant still changes.
  }
}

/** Not part of the design: flips through the variants and pretends to earn and spend. */
export function CurrencySwitcher() {
  const { variant, balance, step, icons } = useStars();
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest?.('input, textarea, [contenteditable]')) return;
      if (event.key === 'ArrowLeft') flip(-1);
      if (event.key === 'ArrowRight') flip(1);
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, []);
  const pay = (by: number) => useProto.setState({ balance: Math.max(0, balance + by) });
  return (
    <aside className="cur-bar" dir="ltr" aria-label="Prototype controls">
      <div>
        <button type="button" aria-label="Previous variant" onClick={() => flip(-1)}>‹</button>
        <strong>
          {variant} ({SETS[variant].title})
        </strong>
        <button type="button" aria-label="Next variant" onClick={() => flip(1)}>›</button>
      </div>
      <div>
        {icons.map((icon, i) => (
          <button type="button" key={icon.name} aria-label={`${icon.name}, from ${n(STEPS[i]!)}`} aria-pressed={i === step} onClick={() => useProto.setState({ balance: i ? Math.round(STEPS[i]! * 1.12) : 35 })}>
            <img src={starUrl(variant, i)} alt="" />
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
