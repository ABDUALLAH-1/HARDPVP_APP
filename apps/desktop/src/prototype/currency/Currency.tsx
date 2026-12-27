/**
 * PROTOTYPE, throwaway. Do not merge.
 * Question: what should HARDPVP's currency be, how does its icon grow with the balance, and where does it live?
 * Three currencies on the launcher's own home page, switchable with ?variant=:
 *   A  Brass: a counter in the title bar that opens into the whole collection
 *   B  Rocks: the icon is the scenery of the home page
 *   C  Loot: a wallet between the Player and their ranks, with where it came from
 */
import { useEffect, useRef, useState } from 'react';
import './currency.css';
import { iconUrl, type Family } from './icons.ts';
import { PROTOTYPE, useProto, type Variant } from './mode.ts';

/** What a balance has to reach for the next icon. Placeholders: how much a win pays is not decided. */
const STEPS = [0, 100, 500, 2_500, 10_000, 50_000];
const CURRENCY: Record<Variant, { family: Family; place: string; names: string[]; stages: string[] }> = {
  A: { family: 'brass', place: 'title bar', names: ['Brass', 'Casings', 'Shells'], stages: ['Casing', 'Handful', 'Magazine', 'Belt', 'Ammo box', 'Arsenal'] },
  B: { family: 'rocks', place: 'scenery', names: ['Rocks', 'Ore', 'Stones'], stages: ['Pebble', 'Stone', 'Boulder', 'Geode', 'Crystal', 'Meteor'] },
  C: { family: 'loot', place: 'wallet', names: ['Loot', 'Cash', 'Stacks'], stages: ['Bill', 'Roll', 'Stack', 'Duffel', 'Safe', 'Vault'] },
};
const n = (value: number) => value.toLocaleString('en-US');

function useCurrency() {
  const { variant, balance, name } = useProto();
  const c = CURRENCY[variant];
  const stage = STEPS.findLastIndex((step) => balance >= step);
  const next = STEPS[stage + 1];
  const part = next === undefined ? 1 : (balance - STEPS[stage]!) / (next - STEPS[stage]!);
  return { ...c, variant, balance, stage, next, part, name: c.names[name]!, stageName: c.stages[stage]! };
}
type Money = ReturnType<typeof useCurrency>;

export function Currency({ at }: { at: 'titlebar' | 'scenery' | 'side' }) {
  const money = useCurrency();
  if (!PROTOTYPE) return null;
  if (at === 'titlebar' && money.variant === 'A') return <VariantA {...money} />;
  if (at === 'scenery' && money.variant === 'B') return <VariantB {...money} />;
  if (at === 'side' && money.variant === 'C') return <VariantC {...money} />;
  return null;
}

/** Brass: always in sight, one click shows everything there is to collect. */
function VariantA({ family, balance, stage, next, name, stages }: Money) {
  const [open, setOpen] = useState(true);
  return (
    <div className="cur-a">
      <button type="button" aria-expanded={open} aria-label={`${n(balance)} ${name}`} onClick={() => setOpen(!open)}>
        <img key={stage} className="cur-hit" src={iconUrl(family, stage)} alt="" />
        <b className="num">{n(balance)}</b>
      </button>
      {open && (
        <div className="cur-a-sheet">
          <h2>{name}</h2>
          <p className="soft num">{next === undefined ? 'You have the last icon.' : `${n(next - balance)} more for the next icon`}</p>
          <ol>
            {stages.map((label, i) => (
              <li key={label} className={i === stage ? 'now' : i > stage ? 'later' : ''}>
                <img src={iconUrl(family, i)} alt="" />
                <span>{label}</span>
                <span className="soft num">{n(STEPS[i]!)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/** Rocks: what you own is the largest thing on the page. */
function VariantB({ family, balance, stage, next, name, stageName }: Money) {
  return (
    <div className="cur-b">
      <img key={stage} className="cur-hit" src={iconUrl(family, stage)} alt={stageName} />
      <p>
        <b className="num">{n(balance)}</b> {name}
      </p>
      <span className="soft num">{next === undefined ? stageName : `${stageName}, grows at ${n(next)}`}</span>
    </div>
  );
}

/** Loot: an account you read, not a trophy. */
function VariantC({ family, balance, stage, next, part, name, stages }: Money) {
  return (
    <section className="cur-c">
      <div className="row" style={{ gap: '1rem' }}>
        <img key={stage} className="cur-hit" src={iconUrl(family, stage)} alt={stages[stage]} />
        <span className="grow stack" style={{ gap: '.3rem' }}>
          <span className="row between">
            <strong className="num">
              {n(balance)} {name}
            </strong>
            {next !== undefined && <img className="cur-c-next" src={iconUrl(family, stage + 1)} alt={`Next: ${stages[stage + 1]}`} />}
          </span>
          <span className="cur-c-bar" aria-hidden>
            <i style={{ width: `${part * 100}%` }} />
          </span>
          <span className="faint num">{next === undefined ? stages[stage] : `${n(next - balance)} to ${stages[stage + 1]}`}</span>
        </span>
      </div>
      <dl>
        <dt>Won a ranked match</dt>
        <dd className="num">+45</dd>
      </dl>
    </section>
  );
}

const KEYS: Variant[] = ['A', 'B', 'C'];
/** Not part of the design: flips through the variants and pretends to earn and spend. */
export function CurrencySwitcher() {
  const money = useCurrency();
  const chosen = useProto((s) => s.name);
  const { variant, balance, stage } = money;
  const flip = (by: number) => {
    const to = KEYS[(KEYS.indexOf(useProto.getState().variant) + by + KEYS.length) % KEYS.length]!;
    useProto.setState({ variant: to, name: 0 });
    try {
      const url = new URL(location.href);
      url.searchParams.set('variant', to);
      history.replaceState(null, '', url);
    } catch {
      // A sandboxed frame may refuse. The variant still changes.
    }
  };
  const latest = useRef(flip);
  latest.current = flip;
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest?.('input, textarea, [contenteditable]')) return;
      if (event.key === 'ArrowLeft') latest.current(-1);
      if (event.key === 'ArrowRight') latest.current(1);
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
          {variant} ({money.names[0]}, {money.place})
        </strong>
        <button type="button" aria-label="Next variant" onClick={() => flip(1)}>›</button>
      </div>
      <div>
        {money.stages.map((label, i) => (
          <button type="button" key={label} title={`${label}, from ${n(STEPS[i]!)}`} aria-label={`${label}, from ${n(STEPS[i]!)}`} aria-pressed={i === stage} onClick={() => useProto.setState({ balance: STEPS[i]! + (i ? Math.round(STEPS[i]! * 0.12) : 35) })}>
            <img src={iconUrl(money.family, i)} alt="" />
          </button>
        ))}
      </div>
      <div>
        <button type="button" onClick={() => pay(Math.max(45, Math.round(balance * 0.3)))}>Earn</button>
        <button type="button" onClick={() => pay(-Math.max(45, Math.round(balance * 0.4)))}>Spend</button>
      </div>
      <div>
        {money.names.map((label, i) => (
          <button type="button" key={label} aria-pressed={i === chosen} onClick={() => useProto.setState({ name: i })}>
            {label}
          </button>
        ))}
      </div>
    </aside>
  );
}
