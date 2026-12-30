import {
  COSMETICS,
  ID_LENGTHS,
  LOOKS,
  allCosmetics,
  bundleOffer,
  clanPrice,
  cosmetic,
  dailyEnd,
  idPrice,
  memberOff,
  memberPrice,
  offerOf,
  onShelf,
  rules,
  saleNow,
  type Bundle,
  type Cosmetic,
  type LookPart,
  type MemberTier,
  type Shelf,
  type StoreTab,
  type Wardrobe,
} from '@hardpvp/shared';
import { Action, COSMETIC_PART, Quiet, bigNumber, count, dateText, facts, mark, playerNumber, t } from '@hardpvp/ui';
import { AlarmClock } from 'lucide-react';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { api } from '../net/api.ts';
import { usePreferences } from '../preferences.ts';
import { attempt, dress, go, useApp } from '../state.ts';
import { Art, Backdrop, BundleArt, MEMBERS_FIRST, MEMBER_NAME, PART_NAME, toneKey } from '../ui/art.tsx';
import { useNow } from '../ui/clock.ts';
import { StarAmount, StarIcon } from '../ui/stars.tsx';
import { NewClan } from './Clans.tsx';

const NOTHING: Wardrobe = { owned: [], wearing: {}, picture: null, stopped: false, member: null };
const isLook = (item: Cosmetic): item is Cosmetic & { part: LookPart } => item.part !== 'upload';

/** One thing of the Store for this Player: what it is, what it costs them now, and whether they have it. */
/** The names the tabs and shelves start with. Those that owners write themselves show as they are. */
export const START_NAMES = [
  mark('Featured'),
  mark('Featured items'),
  mark('Daily items'),
  mark('Bundles'),
  mark('Themes'),
  mark('Police'),
  mark('Fire'),
  mark('Gold'),
  mark('Season 1'),
  mark('Sponsored'),
  mark('All items'),
];
export interface Ware {
  id: string;
  name: string;
  bundle: Bundle | null;
  item: Cosmetic | null;
  items: Cosmetic[];
  /** null when it is not for sale to them. */
  price: number | null;
  /** What it costs without the Bundle. */
  full: number;
  until: number | null;
  owned: boolean;
  worn: boolean;
}
export function wareOf(id: string, wardrobe: Wardrobe, now: number): Ware | null {
  const bundle = rules.bundles.find((b) => b.id === id) ?? null;
  const item = cosmetic(id);
  if (!bundle && !item) return null;
  const items = bundle ? bundle.items.flatMap((i) => cosmetic(i) ?? []) : [item!];
  if (items.length === 0) return null;
  const off = memberOff(wardrobe.member?.tier);
  const owned = items.every((i) => wardrobe.owned.includes(i.id));
  const offer = !rules.shopOpen || owned ? null : bundle ? bundleOffer(bundle, wardrobe.owned, now, rules, off) : offerOf(id, now, rules, off);
  return {
    id,
    name: (bundle ?? item!).name,
    bundle,
    item,
    items,
    price: offer?.price ?? null,
    full: offer && 'full' in offer ? (offer.full as number) : 0,
    until: offer?.until ?? null,
    owned,
    worn: items.every((i) => isLook(i) && wardrobe.wearing[i.part] === i.id),
  };
}
export const kindOf = ({ bundle, item, items }: Ware): string => (bundle ? count(items.length, 'Bundle of {n} item', 'Bundle of {n} items') : t(PART_NAME[item!.part]));

/** Everything that can be bought with Hard Stars, and nothing about where more of them come from. */
export function Store() {
  const me = useApp((s) => s.me);
  const { tab, item } = useApp((s) => s.store);
  if (!me) return null;
  const wardrobe = me.wardrobe ?? NOTHING;
  const tabs = rules.storeTabs.filter((entry) => entry.shown && hasSomething(entry));
  const open = tabs.find((entry) => entry.id === tab) ?? tabs[0];
  const ware = item ? wareOf(item, wardrobe, Date.now()) : null;
  const sale = saleNow(Date.now());
  return (
    <div className="store">
      <header className="store-bar">
        {ware ? (
          <Quiet onClick={() => useApp.setState((s) => ({ store: { ...s.store, item: null } }))}>{t('Back')}</Quiet>
        ) : (
          <div className="store-tabs" role="tablist" aria-label={t('Store')}>
            {rules.shopOpen &&
              tabs.map((entry) => (
                <button type="button" role="tab" className="shear" key={entry.id} aria-selected={entry === open} onClick={() => useApp.setState({ store: { tab: entry.id, item: null } })}>
                  <bdi>{t(entry.name)}</bdi>
                </button>
              ))}
          </div>
        )}
        <button type="button" className="store-balance" aria-label={t('Hard Stars: {n}', { n: bigNumber(me.stars.balance) })} onClick={() => go('stars')}>
          <StarIcon total={me.stars.total} size="2.7rem" />
          <bdi className="score">{bigNumber(me.stars.balance)}</bdi>
        </button>
      </header>
      <div className="store-page" key={ware?.id ?? open?.id}>
        {sale > 0 && rules.shopOpen && !ware && (
          <strong className="ice">{rules.saleUntil ? t('{n}% off until {date}', { n: sale, date: dateText(rules.saleUntil) }) : t('{n}% off', { n: sale })}</strong>
        )}
        {ware ? <WarePage ware={ware} wardrobe={wardrobe} /> : !rules.shopOpen || !open ? <p className="soft">{t('The store is closed right now.')}</p> : <Page tab={open} wardrobe={wardrobe} />}
      </div>
    </div>
  );
}

function hasSomething(tab: StoreTab): boolean {
  switch (tab.kind) {
    case 'shelves':
      return tab.shelves.some((shelf) => (shelf.until === null || shelf.until > Date.now()) && (shelf.items.length > 0 || shelf.daily > 0));
    case 'bundles':
      return rules.bundles.some((b) => b.price > 0);
    case 'ids':
      return ID_LENGTHS.some((length) => idPrice(length, Date.now()) !== null);
    case 'members':
      return rules.plusPrice > 0 || rules.elitePrice > 0;
    case 'clan':
      return rules.clansOpen;
    case 'all':
      return true;
  }
}

function Page({ tab, wardrobe }: { tab: StoreTab; wardrobe: Wardrobe }) {
  const now = Date.now();
  const note = tab.note && (
    <p className="soft">
      <bdi>{tab.note}</bdi>
    </p>
  );
  switch (tab.kind) {
    case 'shelves':
      return (
        <>
          {note}
          {tab.shelves.map((shelf, i) => (
            <ShelfRow key={i} shelf={shelf} wardrobe={wardrobe} />
          ))}
        </>
      );
    case 'bundles':
      return (
        <>
          <Section title={t('Bundles')} note={tab.note || t('A bundle costs less than its items one by one')} />
          <div className="cards three">
            {rules.bundles.map((bundle) => (
              <Card key={bundle.id} ware={wareOf(bundle.id, wardrobe, now)} size="big" />
            ))}
          </div>
        </>
      );
    case 'all':
      return (
        <>
          {note}
          {[...LOOKS, 'upload' as const].map((part) => {
            const wares = allCosmetics().flatMap((item) => (item.part === part ? (wareOf(item.id, wardrobe, now) ?? []) : [])).filter((w) => w.owned || w.price !== null);
            return (
              wares.length > 0 && (
                <Fragment key={part}>
                  <Section title={t(COSMETIC_PART[part])} />
                  <div className="cards six">
                    {wares.map((ware) => (
                      <Card key={ware.id} ware={ware} size="small" />
                    ))}
                  </div>
                </Fragment>
              )
            );
          })}
        </>
      );
    case 'ids':
      return <Draw note={tab.note} wardrobe={wardrobe} />;
    case 'members':
      return <Memberships note={tab.note} wardrobe={wardrobe} />;
    case 'clan':
      return <ClanTab note={tab.note} />;
  }
}

function Section({ title, note, until }: { title: string; note?: string; until?: number | null }) {
  if (!title && !until && !note) return null;
  return (
    <div className="section">
      {title && (
        <h2>
          <bdi>{title}</bdi>
        </h2>
      )}
      {!!until && <Left until={until} />}
      {note && (
        <span className="soft">
          <bdi>{note}</bdi>
        </span>
      )}
    </div>
  );
}

function Left({ until }: { until: number }) {
  const seconds = Math.max(0, Math.floor((until - useNow(1_000)) / 1_000));
  const [days, hours, minutes] = [Math.floor(seconds / 86_400), Math.floor(seconds / 3_600) % 24, Math.floor(seconds / 60) % 60];
  return (
    <span className="left num">
      <AlarmClock size="1.05em" aria-hidden />
      <bdi>{days ? t('{d}d {h}h', { d: days, h: hours }) : t('{h}h {m}m {s}s', { h: hours, m: minutes, s: seconds % 60 })}</bdi>
    </span>
  );
}

function ShelfRow({ shelf, wardrobe }: { shelf: Shelf; wardrobe: Wardrobe }) {
  const now = Date.now();
  if (shelf.until !== null && shelf.until <= now) return null;
  // The same for everybody, so nothing of this Player counts here.
  const everything = allCosmetics().filter((item) => isLook(item) && offerOf(item.id, now)).map(({ id }) => id);
  const wares = onShelf(shelf, everything, now).flatMap((id) => wareOf(id, wardrobe, now) ?? []).filter((w) => w.owned || w.price !== null);
  if (wares.length === 0) return null;
  const grid = shelf.size === 'hero' ? '' : shelf.size === 'big' ? (wares.length % 3 === 0 ? 'three' : 'two') : wares.length === 4 ? 'four' : 'six';
  return (
    <>
      <Section title={t(shelf.name)} until={shelf.daily > 0 ? dailyEnd(now) : shelf.until} />
      <div className={`cards ${grid}`}>
        {wares.map((ware) => (
          <Card key={ware.id} ware={ware} size={shelf.size} />
        ))}
      </div>
    </>
  );
}

function Tag({ ware }: { ware: Ware }) {
  return (
    <span className="price">
      {ware.owned ? <span className="ice">{ware.worn ? t('Applied') : t('Owned')}</span> : ware.price !== null && <Cost ware={ware} />}
    </span>
  );
}
function Cost({ ware }: { ware: Ware }) {
  return (
    <>
      <StarAmount amount={ware.price!} />
      {ware.full > ware.price! && <s className="num">{bigNumber(ware.full)}</s>}
    </>
  );
}

export function Card({ ware, size }: { ware: Ware | null; size: Shelf['size'] }) {
  if (!ware || (!ware.owned && ware.price === null)) return null;
  const words = (
    <>
      <b>
        <bdi>{ware.name}</bdi>
      </b>
      <span>{kindOf(ware)}</span>
    </>
  );
  return (
    <button type="button" className={`card ${size}`} onClick={() => useApp.setState((s) => ({ store: { ...s.store, item: ware.id } }))}>
      {ware.bundle ? <BundleArt bundle={ware.bundle} /> : <Art item={ware.item!} />}
      <span className="words">
        {size === 'hero' && ware.until !== null && <Left until={ware.until} />}
        {words}
      </span>
      <Tag ware={ware} />
    </button>
  );
}

/** Two presses to spend: the second one shows the balance before and after. */
export function Buy({ price, label = t('Buy'), full = 0, onBuy }: { price: number; label?: string; full?: number; onBuy: () => Promise<boolean> }) {
  const balance = useApp((s) => s.me?.stars.balance ?? 0);
  const [step, setStep] = useState<'idle' | 'sure' | 'busy'>('idle');
  const missing = price - balance;
  return (
    <>
      <span className="price-line">
        <StarAmount amount={price} />
        {full > price && <s className="num">{bigNumber(full)}</s>}
      </span>
      <Action
        disabled={missing > 0 || step === 'busy'}
        onClick={() => {
          if (step === 'idle') return setStep('sure');
          setStep('busy');
          void onBuy().then(() => setStep('idle'));
        }}
      >
        {missing > 0 ? t('{n} short', { n: bigNumber(missing) }) : step === 'idle' ? label : t('Confirm')}
      </Action>
      {step !== 'idle' && missing <= 0 && <span className="soft num">{t('From {before} to {after}.', { before: bigNumber(balance), after: bigNumber(balance - price) })}</span>}
    </>
  );
}
export const buyWare = (ware: Ware): Promise<boolean> =>
  attempt(api.post(ware.bundle ? '/v1/bundles/buy' : '/v1/cosmetics/buy', { body: { id: ware.id, price: ware.price! } }), t('{name} is yours', { name: ware.name }));
export async function applyWare(ware: Ware, on: boolean): Promise<void> {
  const put = async () => {
    for (const { id, part } of ware.items) if (part !== 'upload') await api.post('/v1/cosmetics/wear', { body: { part, id: on ? id : null } });
  };
  await attempt(put(), on ? t('Your profile shows {name}', { name: ware.name }) : t('Taken off'));
}

function WarePage({ ware, wardrobe }: { ware: Ware; wardrobe: Wardrobe }) {
  const [busy, setBusy] = useState(false);
  const now = Date.now();
  const looks = ware.items.some(isLook);
  const beside = ware.bundle
    ? ware.items
    : COSMETICS.filter((item) => item.id !== ware.id && isLook(item) && toneKey(item) === toneKey(ware.item!));
  const others = beside.flatMap((item) => wareOf(item.id, wardrobe, now) ?? []).filter((w) => w.owned || w.price !== null);
  return (
    <div className="ware-page">
      <section className="card stage-card">
        {ware.bundle ? <BundleArt bundle={ware.bundle} /> : <Art item={ware.item!} />}
        <div className="words">
          <h1>
            <bdi>{ware.name}</bdi>
          </h1>
          <span className="soft row">
            {kindOf(ware)}
            {ware.until !== null && <Left until={ware.until} />}
          </span>
          {ware.item?.part === 'upload' && <p>{t('Every picture you upload for your profile may move.')}</p>}
          <div className="buy">
            {ware.owned && looks && (
              <Action
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void applyWare(ware, !ware.worn).then(() => setBusy(false));
                }}
              >
                {ware.worn ? t('Remove') : t('Apply')}
              </Action>
            )}
            {ware.owned && <Quiet onClick={() => dress()}>{t('Open your profile')}</Quiet>}
            {!ware.owned && ware.price !== null && <Buy price={ware.price} full={ware.full} onBuy={() => buyWare(ware)} />}
            {!ware.owned && ware.price === null && <span className="soft">{t('This is not for sale right now.')}</span>}
            {!ware.owned && looks && <Quiet onClick={() => dress(ware.id)}>{t('Preview')}</Quiet>}
          </div>
        </div>
      </section>
      {others.length > 0 && (
        <aside>
          <Section title={ware.bundle ? t('In this bundle') : t('Goes well with')} />
          <div className="cards two">
            {others.map((other) => (
              <Card key={other.id} ware={other} size="small" />
            ))}
          </div>
        </aside>
      )}
    </div>
  );
}

const ID_TONES = ['gold', 'violet', 'navy'] as const;
/** The Player picks how long the ID is, the draw picks the ID. */
function Draw({ note, wardrobe }: { note: string; wardrobe: Wardrobe }) {
  const mine = useApp((s) => s.me!.number);
  const { light } = usePreferences();
  const [drawn, setDrawn] = useState<{ length: number; number: number; rolling: boolean } | null>(null);
  const rolling = drawn?.rolling === true;
  const [show, setShow] = useState('');
  useEffect(() => {
    if (!drawn || !rolling) return;
    const timer = setInterval(() => setShow(String(Math.floor(10 ** (drawn.length - 1) * (1 + Math.random() * 9)))), 65);
    const end = setTimeout(() => setDrawn({ ...drawn, rolling: false }), 1_700);
    return () => (clearInterval(timer), clearTimeout(end));
  }, [drawn, rolling]);
  const off = memberOff(wardrobe.member?.tier);
  const lengths = ID_LENGTHS.flatMap((length) => {
    const price = idPrice(length, Date.now(), off);
    return price === null ? [] : [{ length, price }];
  });
  return (
    <>
      <Section title={t('Random ID')} note={note || t('You choose the length, the draw chooses the number')} />
      <div className="cards three">
        {lengths.map(({ length, price }, i) => {
          const here = drawn?.length === length ? drawn : null;
          return (
            <div className="card draw" key={length}>
              <Backdrop tone={ID_TONES[i % 3]!} />
              <div className="words">
                <bdi className="score digits">#{here ? (here.rolling ? show : here.number) : '0'.repeat(length)}</bdi>
                <b aria-live="polite">{here && !here.rolling ? t('This is your new ID') : count(length, '{n} digit', '{n} digits')}</b>
                <div className="buy">
                  {!rolling && (
                    <Buy
                      price={price}
                      label={t('Draw')}
                      onBuy={() =>
                        attempt(
                          api.post('/v1/stars/number', { body: { length, price } }).then(({ number }) => setDrawn({ length, number, rolling: !light })),
                        )
                      }
                    />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {!rolling && <p className="soft">{t('Your ID is {id}. Every free number has the same chance, and your old ID still finds you.', { id: playerNumber(mine) })}</p>}
    </>
  );
}

function Memberships({ note, wardrobe: { member } }: { note: string; wardrobe: Wardrobe }) {
  const now = Date.now();
  const perks = (tier: MemberTier): string[] =>
    tier === 'elite'
      ? [
          t('Everything in {name}', { name: MEMBER_NAME.plus }),
          t('Every panel and banner while it lasts'),
          t('A frame only members have'),
          t('{n}% off in the store', { n: rules.eliteOff }),
        ]
      : [t('A badge next to your name'), t('Your own picture as a banner'), t('{n}% off in the store', { n: rules.plusOff })];
  return (
    <>
      <Section title={t('Membership')} note={note || facts(count(rules.memberDays, '{n} day', '{n} days'), t('no automatic renewal'))} />
      <div className="cards two">
        {MEMBERS_FIRST.map((tier) => {
          const price = memberPrice(tier, now);
          const active = member?.tier === tier;
          if (price === 0 && !active) return null;
          return (
            <div className="card member" key={tier}>
              <Backdrop tone={tier === 'elite' ? 'blue' : 'black'} pattern={tier === 'elite' ? 'burst' : 'hex'} />
              <div className="words">
                <h1>
                  <bdi>{MEMBER_NAME[tier]}</bdi>
                </h1>
                <ul>
                  {perks(tier).map((perk) => (
                    <li key={perk}>{perk}</li>
                  ))}
                </ul>
                {active && <strong className="ice">{t('Yours until {date}', { date: dateText(member.until) })}</strong>}
                {/* Plus would only take something away from Elite. */}
                {price > 0 && !(tier === 'plus' && member?.tier === 'elite') && (
                  <div className="buy">
                    <Buy
                      price={price}
                      label={active ? count(rules.memberDays, 'Add {n} day', 'Add {n} days') : t('Join')}
                      onBuy={() => attempt(api.post('/v1/member', { body: { tier, price } }), t('Welcome to {name}', { name: MEMBER_NAME[tier] }))}
                    />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

function ClanTab({ note }: { note: string }) {
  const me = useApp((s) => s.me!);
  const price = clanPrice(Date.now(), memberOff(me.wardrobe?.member?.tier));
  const [making, setMaking] = useState(false);
  let inside: ReactNode;
  if (me.card?.clan) inside = <Quiet onClick={() => go('clans')}>{t('Open your clan')}</Quiet>;
  else if (making) inside = <NewClan onMade={() => go('clans')} />;
  else
    inside = (
      <>
        {price > 0 && <StarAmount amount={price} />}
        <Action onClick={() => setMaking(true)}>{t('Choose a name')}</Action>
      </>
    );
  return (
    <>
      <Section title={t('Clan')} note={note} />
      <div className="card member">
        <Backdrop tone="blue" pattern="chevron" />
        <div className="words">
          {!making && (
            <>
              <h1>{me.card?.clan ? t('You are in a clan') : t('Start your own clan')}</h1>
              <p>{t('Up to {n} players. The tag shows in front of your name.', { n: rules.clanSize })}</p>
            </>
          )}
          <div className={making ? 'stack' : 'buy'}>{inside}</div>
        </div>
      </div>
    </>
  );
}
