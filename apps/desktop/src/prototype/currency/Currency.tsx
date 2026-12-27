/**
 * PROTOTYPE, throwaway. Do not merge.
 * Decided: one blue gem whose shape follows the balance, named Hard plus the name of a gem.
 * Turned down: Brass, Rocks and Loot, then a colour for every step (see the earlier commits of this branch).
 * Question now: which gem name, and where does the balance live? Switchable with ?variant=:
 *   A  a counter in the title bar that opens into the whole collection
 *   B  the gem is the scenery of the home page
 *   C  a wallet between the Player and their ranks
 */
import { useEffect, useRef, useState } from 'react';
import './currency.css';
import { BLUE, GEMS, gemUrl } from './icons.ts';
import { PROTOTYPE, useProto, type Variant } from './mode.ts';

/** What a balance has to reach for the next icon. Placeholders: how much a win pays is not decided. */
const STEPS = [0, 100, 500, 1_500, 5_000, 15_000, 50_000, 100_000];
const NAMES = ['Hard Sapphire', 'Hard Topaz', 'Hard Azurite', 'Hard Lapis', 'Hard Zircon'];
const PLACE: Record<Variant, string> = { A: 'title bar', B: 'big gem', C: 'wallet' };
const stages = GEMS.map((gem) => gem.name);
const n = (value: number) => value.toLocaleString('en-US');

function useCurrency() {
  const { variant, balance, name } = useProto();
  const stage = STEPS.findLastIndex((step) => balance >= step);
  const next = STEPS[stage + 1];
  const part = next === undefined ? 1 : (balance - STEPS[stage]!) / (next - STEPS[stage]!);
  return { variant, balance, stage, next, part, name: NAMES[name]! };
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

/** Always in sight, one click shows everything there is to collect. */
function VariantA({ balance, stage, next, name }: Money) {
  const [open, setOpen] = useState(true);
  return (
    <div className="cur-a">
      <button type="button" aria-expanded={open} aria-label={`${n(balance)} ${name}`} onClick={() => setOpen(!open)}>
        <img key={stage} className="cur-hit" src={gemUrl(stage)} alt="" />
        <b className="num">{n(balance)}</b>
      </button>
      {open && (
        <div className="cur-a-sheet">
          <h2>{name}</h2>
          <p className="soft num">{next === undefined ? 'You have the best shape.' : `${n(next - balance)} more for the ${stages[stage + 1]}`}</p>
          <ol>
            {stages.map((label, i) => (
              <li key={label} className={i === stage ? 'now' : i > stage ? 'later' : ''}>
                <img src={gemUrl(i)} alt="" />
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

/** What you own is the largest thing on the page. */
function VariantB({ balance, stage, next, name }: Money) {
  return (
    <div className="cur-b">
      <img key={stage} className="cur-hit" src={gemUrl(stage)} alt={stages[stage]} />
      <p>
        <b className="num">{n(balance)}</b> {name}
      </p>
      <span className="soft num">{next === undefined ? stages[stage] : `${stages[stage]}, turns into ${stages[stage + 1]} at ${n(next)}`}</span>
    </div>
  );
}

/** An account you read, not a trophy. */
function VariantC({ balance, stage, next, part, name }: Money) {
  return (
    <section className="cur-c">
      <div className="row" style={{ gap: '1rem' }}>
        <img key={stage} className="cur-hit" src={gemUrl(stage)} alt={stages[stage]} />
        <span className="grow stack" style={{ gap: '.3rem' }}>
          <span className="row between">
            <strong className="num">
              {n(balance)} {name}
            </strong>
            {next !== undefined && <img className="cur-c-next" src={gemUrl(stage + 1)} alt={`Next: ${stages[stage + 1]}`} />}
          </span>
          <span className="cur-c-bar" aria-hidden>
            <i style={{ width: `${part * 100}%`, background: `linear-gradient(100deg, ${BLUE[1]}, ${BLUE[3]})` }} />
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
  const { variant, balance, stage, name } = money;
  const flip = (by: number) => {
    const to = KEYS[(KEYS.indexOf(useProto.getState().variant) + by + KEYS.length) % KEYS.length]!;
    useProto.setState({ variant: to });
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
          {variant} ({PLACE[variant]})
        </strong>
        <button type="button" aria-label="Next variant" onClick={() => flip(1)}>›</button>
      </div>
      <div>
        {stages.map((label, i) => (
          <button type="button" key={label} title={`${label}, from ${n(STEPS[i]!)}`} aria-label={`${label}, from ${n(STEPS[i]!)}`} aria-pressed={i === stage} onClick={() => useProto.setState({ balance: STEPS[i]! + (i ? Math.round(STEPS[i]! * 0.12) : 35) })}>
            <img src={gemUrl(i)} alt="" />
          </button>
        ))}
      </div>
      <div>
        <button type="button" onClick={() => pay(Math.max(45, Math.round(balance * 0.3)))}>Earn</button>
        <button type="button" onClick={() => pay(-Math.max(45, Math.round(balance * 0.4)))}>Spend</button>
      </div>
      <div>
        {NAMES.map((label, i) => (
          <button type="button" key={label} aria-pressed={label === name} onClick={() => useProto.setState({ name: i })}>
            {label.replace('Hard ', '')}
          </button>
        ))}
      </div>
    </aside>
  );
}
