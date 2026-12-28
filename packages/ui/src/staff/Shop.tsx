import {
  COSMETICS,
  SHELF_SIZES,
  STAR_PLAYERS,
  TAB_KINDS,
  allCosmetics,
  offerOf,
  weeklyStars,
  type Bundle,
  type Cosmetic,
  type MadeItem,
  type Settings,
  type Shelf,
  type ShopPage,
  type StarPlayer,
  type StoreTab,
} from '@hardpvp/shared';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { useState } from 'react';
import { Ask } from '../ask.tsx';
import { Action, Quiet, Tabs } from '../bits.tsx';
import { Choice, NumberBox, TextBox, Toggle } from '../controls.tsx';
import { COSMETIC_PART } from '../cosmetics.ts';
import { StarRow, bigNumber } from '../stars.tsx';
import { count, facts, mark, t } from '../texts.ts';
import { useStaff, useView } from './host.ts';
import { NumberGroup, SaveBar, type Group } from './numbers.tsx';
import { PictureBox } from './Picture.tsx';
import { inputTime } from './time.ts';

const EARNING: Group = [
  mark('What playing gives'),
  [
    ['starsWin', mark('Ranked win'), ''],
    ['starsLoss', mark('Ranked loss'), mark('Only when they stay until the end.')],
    ['starsDayMax', mark('Most from wins and losses in a day'), ''],
    ['starsDaily', mark('First ranked match of the day'), mark('Comes on top of the most in a day.')],
    ['starsDailyStep', mark('More for each day in a row'), ''],
    ['starsDailyDays', mark('Days in a row until it stops growing'), mark('A missed day takes one day off, not all of them.')],
    ['starsMission', mark('Each finished mission'), ''],
    ['starsAllMissions', mark('All three missions of a week'), ''],
    ['starsLevel', mark('Each new rank'), mark('Bronze, Silver and so on. Once for each player.')],
    ['starsFirstMatch', mark('First match'), mark('Once for each player.')],
  ],
];
const CLAN: Group = [mark('Clan'), [['clanPrice', mark('Creating a clan'), mark('0 makes it free.')]]];
const IDS: Group = [
  mark('Random IDs'),
  [
    ['idPrice1', mark('ID with 1 digit'), mark('0 takes these IDs off sale.')],
    ['idPrice2', mark('ID with 2 digits'), ''],
    ['idPrice3', mark('ID with 3 digits'), ''],
    ['idPrice4', mark('ID with 4 digits'), ''],
    ['idPrice5', mark('ID with 5 digits'), ''],
    ['idPrice6', mark('ID with 6 digits'), ''],
    ['newIdsFrom', mark('New players get IDs from'), mark('Shorter ones are then only drawn or given.')],
  ],
  mark('Players pick how many digits, and the draw decides the number.'),
];
const MEMBERS: Group = [
  mark('Memberships'),
  [
    ['plusPrice', mark('Price of Plus'), mark('0 takes it off sale.')],
    ['elitePrice', mark('Price of Elite'), mark('0 takes it off sale.')],
    ['memberDays', mark('Days a membership lasts'), mark('It never renews by itself.')],
    ['plusOff', mark('Percent off with Plus'), mark('For everything else in the store.')],
    ['eliteOff', mark('Percent off with Elite'), mark('For everything else in the store.')],
  ],
];
const ICONS: Group = [
  mark('Icons'),
  [
    ['starStep2', 'Bright Star', ''],
    ['starStep3', 'Pile', ''],
    ['starStep4', 'Chest', ''],
    ['starStep5', 'Vault', ''],
    ['starStep6', 'Shooting Star', ''],
  ],
  mark('How many Hard Stars a player has to have collected for each icon. Spending never takes one away.'),
];
const UPLOADS: Group = [
  mark('Uploaded profile banners'),
  [
    ['bannerMb', mark('Largest still picture, in MB'), mark('0 stops new ones.')],
    ['movingBannerMb', mark('Largest moving picture, in MB'), mark('0 stops new ones.')],
    ['bannersMb', mark('Room for all pictures together, in MB'), mark('They are kept on the disk of the HARDPVP server.')],
  ],
];
const STAFF: Group = [
  mark('Staff'),
  [['starsStaffLimit', mark('Most one staff member can add or take in a day'), mark('Owners have no limit.')]],
];

const PLAYER: Record<StarPlayer, string> = { casual: mark('Plays now and then'), active: mark('Plays most days'), daily: mark('Plays a lot, every day') };

const PAGES = [
  ['overview', mark('Overview')],
  ['front', mark('Tabs and shelves')],
  ['items', mark('Items')],
  ['bundles', mark('Bundles')],
  ['prices', mark('IDs, memberships, clan')],
  ['earning', mark('Earning')],
  ['history', mark('History')],
] as const;
type Page = (typeof PAGES)[number][0];
interface Part {
  value: Settings;
  change: (part: Partial<Settings>) => void;
}

/** Everything about the Store and Hard Stars: what is sold and how it is laid out, what playing gives, and what came of it. */
export function Shop() {
  const { data, act, can } = useStaff();
  const { data: page, error, reload } = useView<ShopPage>('shop', undefined, 15_000);
  const [draft, setDraft] = useState<Partial<Settings>>({});
  const [at, setAt] = useState<Page>('overview');
  const value: Settings = { ...data.settings, ...draft };
  const change = (part: Partial<Settings>) => setDraft((d) => ({ ...d, ...part }));
  const part = { value, change };
  const save = () =>
    void act('saveShop', draft, t('Store saved')).then((ok) => {
      if (ok) setDraft({});
      reload();
    });
  const shown = can('saveShop') ? PAGES : PAGES.filter(([id]) => id === 'overview' || id === 'history');
  return (
    <div className="stack" style={{ gap: '1.8rem' }}>
      <Tabs label={t('Store settings')} value={at} onChange={setAt} options={shown.map(([id, label]) => [id, t(label)] as const)} />
      {error && !page && <p className="alarm">{error}</p>}
      {at === 'overview' && (
        <>
          {page?.oldStars && <StartStars onDone={reload} />}
          {page && <Totals page={page} />}
          {can('saveShop') && <Opening {...part} />}
          <Forecast value={value} />
        </>
      )}
      {at === 'front' && <Front {...part} />}
      {at === 'items' && (
        <>
          <MadeItems {...part} />
          <CosmeticPrices {...part} />
          <NumberGroup group={UPLOADS} value={value} onChange={change} />
        </>
      )}
      {at === 'bundles' && <Bundles {...part} />}
      {at === 'prices' && (
        <>
          <NumberGroup group={IDS} value={value} onChange={change} />
          <Reserved {...part} />
          <NumberGroup group={MEMBERS} value={value} onChange={change} />
          <NumberGroup group={CLAN} value={value} onChange={change} />
        </>
      )}
      {at === 'earning' && (
        <>
          <NumberGroup group={EARNING} value={value} onChange={change} />
          <Forecast value={value} />
          <NumberGroup group={ICONS} value={value} onChange={change} />
          <NumberGroup group={STAFF} value={value} onChange={change} />
        </>
      )}
      {at === 'history' && <History page={page} />}
      {Object.keys(draft).length > 0 && <SaveBar label={t('Save store')} onSave={save} onUndo={() => setDraft({})} />}
    </div>
  );
}

/** Once, on a backend that still has the Hard Stars of before. */
function StartStars({ onDone }: { onDone: () => void }) {
  const { act, can } = useStaff();
  const [asking, setAsking] = useState(false);
  return (
    <section className="stack">
      <h2>{t('Start the new Hard Stars')}</h2>
      <p>{t('The store stays closed and the old prices count until you start them. Everything players hold and have collected is divided by 4, once. A copy of the old balances is kept.')}</p>
      {can('owner') ? (
        <div>
          <Action onClick={() => setAsking(true)}>{t('Start the new Hard Stars')}</Action>
        </div>
      ) : (
        <p className="soft">{t('Only an owner can start them.')}</p>
      )}
      {asking && (
        <Ask
          title={t('Divide every balance by 4?')}
          button={t('Divide and open the store')}
          danger
          onClose={() => setAsking(false)}
          onSend={() =>
            act('startStars', {}, t('The new Hard Stars have started')).then((ok) => {
              onDone();
              return ok;
            })
          }
        >
          <p>{t('Every player keeps a quarter of their Hard Stars. All prices and earnings go to their new normal values. No match may be running.')}</p>
        </Ask>
      )}
    </section>
  );
}

function Totals({ page }: { page: ShopPage }) {
  return (
    <section className="stack">
      <h2>{t('Hard Stars in the last 30 days')}</h2>
      <dl className="figures num" style={{ margin: 0, gridTemplateColumns: 'repeat(auto-fit, minmax(8rem, auto))' }}>
        {(
          [
            [t('Sold'), page.sold],
            [t('Earned by playing'), page.earned],
            [t('Given by staff'), page.given],
            [t('Spent'), page.spent],
            [t('Held by players now'), page.held],
          ] as const
        ).map(([name, amount]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>
              <bdi>{bigNumber(amount)}</bdi>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Opening({ value, change }: Part) {
  const { act } = useStaff();
  return (
    <section className="stack">
      <h2>{t('Store')}</h2>
      <div className="fields">
        <Toggle label={t('The store is open')} hint={t('Clans can be created either way.')} on={value.shopOpen} onChange={(shopOpen) => void act('saveShop', { shopOpen })} />
        <NumberBox label={t('Percent off')} hint={t('For everything bought with Hard Stars. 0 ends the sale.')} min={0} max={90} value={value.salePercent} onChange={(salePercent) => change({ salePercent })} />
        <Until label={t('The sale ends')} hint={t('Leave empty to end it yourself.')} value={value.saleUntil} onChange={(saleUntil) => change({ saleUntil })} />
      </div>
    </section>
  );
}

function Until({ label, hint, value, onChange }: { label: string; hint?: string; value: number | null; onChange: (value: number | null) => void }) {
  return <TextBox type="datetime-local" label={label} {...(hint && { hint })} value={value === null ? '' : inputTime(value)} onChange={(time) => onChange(new Date(time).getTime() || null)} />;
}

const newId = (kind: string) => `${kind}-${crypto.randomUUID().slice(0, 8)}`;
const replaced = <T,>(list: readonly T[], at: number, part: Partial<T>): T[] => list.map((one, i) => (i === at ? { ...one, ...part } : one));
const without = <T,>(list: readonly T[], at: number): T[] => list.filter((_, i) => i !== at);
/** One place earlier or later. */
function moved<T>(list: readonly T[], at: number, by: -1 | 1): T[] {
  const next = [...list];
  const [one] = next.splice(at, 1);
  next.splice(Math.max(0, at + by), 0, one!);
  return next;
}
function Order<T>({ list, at, onChange, name }: { list: readonly T[]; at: number; onChange: (list: T[]) => void; name: string }) {
  return (
    <span className="deeds-row">
      <Quiet bare disabled={at === 0} aria-label={t('Move {name} up', { name })} onClick={() => onChange(moved(list, at, -1))}>
        <ArrowUp size="1rem" aria-hidden />
      </Quiet>
      <Quiet bare disabled={at === list.length - 1} aria-label={t('Move {name} down', { name })} onClick={() => onChange(moved(list, at, 1))}>
        <ArrowDown size="1rem" aria-hidden />
      </Quiet>
      <Quiet bare danger aria-label={t('Delete {name}', { name })} onClick={() => onChange(without(list, at))}>
        <X size="1rem" aria-hidden />
      </Quiet>
    </span>
  );
}

/** A list of things from the Store, in the order they are shown. */
function Picked({ label, value, items, onChange, bundles }: { label: string; value: Settings; items: string[]; onChange: (items: string[]) => void; bundles?: boolean }) {
  const everything = [
    ...(bundles ? value.bundles.map(({ id, name }) => ({ value: id, label: `${t('Bundle')}: ${name}` })) : []),
    ...allCosmetics(value).filter((c) => !c.members).map((c) => ({ value: c.id, label: `${t(COSMETIC_PART[c.part])}: ${c.name}` })),
  ];
  const nameOf = (id: string) => everything.find((one) => one.value === id)?.label ?? t('Deleted');
  return (
    <div className="stack" style={{ gap: '.4rem' }}>
      {items.map((id, i) => (
        <div className="row between" key={id}>
          <bdi className="grow">{nameOf(id)}</bdi>
          <Order list={items} at={i} onChange={onChange} name={nameOf(id)} />
        </div>
      ))}
      <Choice label={label} value={null} options={everything.filter((one) => !items.includes(one.value))} onChange={(id) => onChange([...items, id])} style={{ maxWidth: '24rem' }} />
    </div>
  );
}

const TAB_KIND: Record<StoreTab['kind'], string> = {
  shelves: mark('Shelves you fill'),
  bundles: mark('All bundles'),
  all: mark('All items'),
  ids: mark('Random ID'),
  members: mark('Memberships'),
  clan: mark('Creating a clan'),
};
const SHELF_SIZE: Record<Shelf['size'], string> = { hero: mark('One across the whole page'), big: mark('Large'), small: mark('Small') };

/** The tabs of the Store and what stands on them. */
function Front({ value, change }: Part) {
  const tabs = value.storeTabs;
  const set = (storeTabs: StoreTab[]) => change({ storeTabs });
  return (
    <section className="stack">
      <h2>{t('Tabs of the store')}</h2>
      <p className="soft">{t('Players see them in this order. Names are shown as you write them. An empty shelf is not shown.')}</p>
      {tabs.map((tab, i) => {
        const edit = (part: Partial<StoreTab>) => set(replaced(tabs, i, part));
        const shelves = (next: Shelf[]) => edit({ shelves: next });
        return (
          <details key={tab.id}>
            <summary>
              <strong>
                <bdi>{tab.name}</bdi>
              </strong>{' '}
              <span className="soft">{facts(t(TAB_KIND[tab.kind]), !tab.shown && t('hidden'))}</span>
            </summary>
            <div className="stack" style={{ padding: '.6rem 0 1.2rem' }}>
              <div className="row between wrap">
                <Toggle label={t('Players see this tab')} on={tab.shown} onChange={(shown) => edit({ shown })} />
                {tabs.length > 1 && <Order list={tabs} at={i} onChange={set} name={tab.name} />}
              </div>
              <div className="fields">
                <TextBox label={t('Name')} maxLength={24} value={tab.name} onChange={(name) => edit({ name })} />
                <TextBox label={t('Line under the name')} maxLength={120} value={tab.note} onChange={(note) => edit({ note })} />
                <Choice label={t('What it shows')} value={tab.kind} options={TAB_KINDS.map((kind) => ({ value: kind, label: t(TAB_KIND[kind]) }))} onChange={(kind) => edit({ kind })} />
              </div>
              {tab.kind === 'shelves' && (
                <>
                  {tab.shelves.map((shelf, n) => {
                    const editShelf = (part: Partial<Shelf>) => shelves(replaced(tab.shelves, n, part));
                    return (
                      <div className="stack shelf-edit" key={n}>
                        <div className="row between">
                          <strong>{shelf.name ? <bdi>{shelf.name}</bdi> : t('Shelf {n}', { n: n + 1 })}</strong>
                          <Order list={tab.shelves} at={n} onChange={shelves} name={shelf.name || t('Shelf {n}', { n: n + 1 })} />
                        </div>
                        <div className="fields">
                          <TextBox label={t('Title')} maxLength={40} value={shelf.name} onChange={(name) => editShelf({ name })} />
                          <Choice label={t('Size of the items')} value={shelf.size} options={SHELF_SIZES.map((size) => ({ value: size, label: t(SHELF_SIZE[size]) }))} onChange={(size) => editShelf({ size })} />
                          <NumberBox label={t('Change daily, this many at once')} hint={t('0 shows all of them all the time.')} min={0} max={12} value={shelf.daily} onChange={(daily) => editShelf({ daily })} />
                          <Until label={t('Shown until')} hint={t('Players see the time that is left.')} value={shelf.until} onChange={(until) => editShelf({ until })} />
                        </div>
                        {shelf.daily > 0 && shelf.items.length === 0 && <p className="soft">{t('It takes turns with everything in the store, because no items are picked.')}</p>}
                        <Picked label={t('Add an item')} value={value} bundles items={shelf.items} onChange={(items) => editShelf({ items })} />
                      </div>
                    );
                  })}
                  {tab.shelves.length < 12 && (
                    <div>
                      <Quiet onClick={() => shelves([...tab.shelves, { name: '', size: 'small', items: [], daily: 0, until: null }])}>{t('Add a shelf')}</Quiet>
                    </div>
                  )}
                </>
              )}
            </div>
          </details>
        );
      })}
      {tabs.length < 20 && (
        <div>
          <Quiet onClick={() => set([...tabs, { id: newId('tab'), kind: 'shelves', name: t('New tab'), note: '', shown: false, shelves: [] }])}>{t('Add a tab')}</Quiet>
        </div>
      )}
    </section>
  );
}

/** Panels and Profile Banners that are a picture an owner uploaded. */
function MadeItems({ value, change }: Part) {
  const items = value.madeItems;
  const set = (madeItems: MadeItem[]) => change({ madeItems });
  const add = (part: MadeItem['part']) => set([...items, { id: newId('made'), part, name: t('New item'), price: 250, picture: '' }]);
  return (
    <section className="stack">
      <h2>{t('Your own items')}</h2>
      <p className="soft">{t('Upload a picture and sell it as a profile panel or banner. An item somebody owns cannot be deleted, only taken off sale with a price of 0.')}</p>
      <div className="fields">
        {items.map((item, i) => {
          const edit = (part: Partial<MadeItem>) => set(replaced(items, i, part));
          return (
            <div className="stack shelf-edit" key={item.id}>
              <div className="row between">
                <span className="soft">{t(COSMETIC_PART[item.part])}</span>
                <Order list={items} at={i} onChange={set} name={item.name} />
              </div>
              <PictureBox label={t('Picture')} shape={item.part} value={item.picture} onChange={(picture) => edit({ picture })} />
              <TextBox label={t('Name')} maxLength={40} value={item.name} onChange={(name) => edit({ name })} />
              <NumberBox label={t('Hard Stars')} min={0} max={10_000_000} value={item.price} onChange={(price) => edit({ price })} />
              {!item.picture && <p className="alarm">{t('It needs a picture before you can save.')}</p>}
            </div>
          );
        })}
      </div>
      <div className="row wrap">
        <Quiet onClick={() => add('panel')}>{t('Add a panel')}</Quiet>
        <Quiet onClick={() => add('banner')}>{t('Add a banner')}</Quiet>
      </div>
    </section>
  );
}

function Bundles({ value, change }: Part) {
  const list = value.bundles;
  const set = (bundles: Bundle[]) => change({ bundles });
  return (
    <section className="stack">
      <h2>{t('Bundles')}</h2>
      <p className="soft">{t('Whoever owns a part of a bundle already pays only for the rest.')}</p>
      {list.map((bundle, i) => {
        const edit = (part: Partial<Bundle>) => set(replaced(list, i, part));
        const single = bundle.items.reduce((sum, id) => sum + (offerOf(id, Date.now(), { ...value, salePercent: 0 })?.price ?? 0), 0);
        return (
          <details key={bundle.id}>
            <summary>
              <strong>
                <bdi>{bundle.name}</bdi>
              </strong>{' '}
              <span className="soft num">{bundle.price === 0 ? t('not for sale') : t('{n} instead of {full}', { n: bigNumber(bundle.price), full: bigNumber(single) })}</span>
            </summary>
            <div className="stack" style={{ padding: '.6rem 0 1.2rem' }}>
              <div className="row between wrap" style={{ alignItems: 'end' }}>
                <TextBox label={t('Name')} maxLength={40} value={bundle.name} onChange={(name) => edit({ name })} />
                <NumberBox label={t('Hard Stars')} min={0} max={10_000_000} value={bundle.price} onChange={(price) => edit({ price })} style={{ width: '12rem' }} />
                <Until label={t('Sold until')} value={bundle.until} onChange={(until) => edit({ until })} />
                <Order list={list} at={i} onChange={set} name={bundle.name} />
              </div>
              {bundle.price > single && <p className="alarm">{t('One by one the items cost less.')}</p>}
              {bundle.items.length === 0 && <p className="alarm">{t('It needs an item before you can save.')}</p>}
              <Picked label={t('Add an item')} value={value} items={bundle.items} onChange={(items) => edit({ items: items.slice(0, 12) })} />
            </div>
          </details>
        );
      })}
      {list.length < 60 && (
        <div>
          <Quiet onClick={() => set([...list, { id: newId('bundle'), name: t('New bundle'), price: 0, until: null, items: [] }])}>{t('Add a bundle')}</Quiet>
        </div>
      )}
    </section>
  );
}

/** IDs the draw never gives. */
function Reserved({ value, change }: Part) {
  const [text, setText] = useState(value.reservedIds.join(', '));
  return (
    <TextBox
      label={t('IDs the draw never gives')}
      hint={t('With a comma between them, such as 777, 1000. You can still give them to a player yourself.')}
      dir="ltr"
      inputMode="numeric"
      value={text}
      style={{ maxWidth: '40rem' }}
      onChange={(next) => {
        setText(next);
        const ids = (next.match(/\d+/g) ?? []).map(Number).filter((n) => n >= 1 && n <= 999_999);
        change({ reservedIds: [...new Set(ids)].slice(0, 2000) });
      }}
    />
  );
}

/** The price and the last day of sale of everything that comes with the app. */
function CosmeticPrices({ value, change }: Part) {
  const sold = COSMETICS.filter((c) => !c.members);
  const parts = [...new Set(sold.map((c) => c.part))];
  const row = ({ id, name, price: own }: Cosmetic) => {
    const { price, until } = value.cosmetics[id] ?? { price: own, until: null };
    const set = (part: { price?: number; until?: number | null }) => {
      const { [id]: _, ...others } = value.cosmetics;
      const next = { price, until, ...part };
      // Only what differs from the price of its own is kept.
      change({ cosmetics: next.price === own && next.until === null ? others : { ...others, [id]: next } });
    };
    return (
      <div className="row wrap" key={id} style={{ alignItems: 'end' }}>
        <NumberBox label={name} min={0} max={10_000_000} value={price} onChange={(n) => set({ price: n })} style={{ width: '12rem' }} />
        <Until label={t('Sold until')} value={until} onChange={(time) => set({ until: time })} />
      </div>
    );
  };
  return (
    <section className="stack">
      <h2>{t('Items that come with the app')}</h2>
      <p className="soft">{t('Prices in Hard Stars. 0 takes one off sale, and an empty date sells it without an end. Whoever has it keeps it.')}</p>
      {parts.map((part) => (
        <details key={part}>
          <summary>
            <strong>{t(COSMETIC_PART[part])}</strong>
          </summary>
          <div className="stack" style={{ padding: '.6rem 0' }}>{sold.filter((c) => c.part === part).map(row)}</div>
        </details>
      ))}
    </section>
  );
}

function History({ page }: { page: ShopPage | null }) {
  const { openFile } = useStaff();
  return (
    <section className="stack" style={{ gap: '.4rem' }}>
      <h2>{t('Bought, given and spent')}</h2>
      {page?.entries.length === 0 && <p className="soft">{t('Nothing yet.')}</p>}
      <div className="list">
        {page?.entries.map((entry) => (
          <StarRow
            key={entry.id}
            entry={entry}
            who={
              <span className="soft">
                <button type="button" className="link" onClick={() => openFile(entry.player.id)}>
                  {entry.player.name}
                </button>
                {entry.by && ` ${t('by {name}', { name: entry.by })}`}
              </span>
            }
          />
        ))}
      </div>
    </section>
  );
}

/** What the numbers on this page mean for somebody who never pays. Follows them while they are being changed. */
function Forecast({ value }: { value: Settings }) {
  return (
    <section className="stack">
      <h2>{t('How long a clan takes without paying')}</h2>
      <p className="soft">{t('A good goal is 3 to 5 weeks for somebody who plays most days. Shorter, and fewer players buy. Longer, and they stop trying.')}</p>
      <div className="list">
        {(Object.keys(STAR_PLAYERS) as StarPlayer[]).map((player) => {
          const { days, wins, losses, missions } = STAR_PLAYERS[player];
          const week = weeklyStars(player, value);
          const weeks = week > 0 ? Math.max(1, Math.ceil(value.clanPrice / week)) : null;
          return (
            <div className="row between" key={player} style={{ padding: '.45rem 0' }}>
              <span className="grow">
                <strong>{t(PLAYER[player])}</strong>
                <span className="soft" style={{ display: 'block' }}>
                  {facts(
                    count(days, '{n} day a week', '{n} days a week'),
                    count(wins + losses, '{n} ranked match a day', '{n} ranked matches a day'),
                    count(missions, '{n} mission a week', '{n} missions a week'),
                  )}
                </span>
              </span>
              <span className="num" style={{ textAlign: 'end' }}>
                <strong>{value.clanPrice === 0 ? t('Free of charge') : weeks === null ? t('Never') : count(weeks, '{n} week', '{n} weeks')}</strong>
                <span className="soft" style={{ display: 'block' }}>
                  {t('{n} a week', { n: bigNumber(week) })}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
