import { COSMETICS, STAR_PLAYERS, weeklyStars, type Cosmetic, type Settings, type ShopPage, type StarPack, type StarPlayer } from '@hardpvp/shared';
import { X } from 'lucide-react';
import { useState } from 'react';
import { Quiet } from '../bits.tsx';
import { NumberBox, TextBox, Toggle } from '../controls.tsx';
import { COSMETIC_PART } from '../cosmetics.ts';
import { StarRow, bigNumber } from '../stars.tsx';
import { count, facts, mark, t } from '../texts.ts';
import { useStaff, useView } from './host.ts';
import { NumberGroup, SaveBar, type Group } from './numbers.tsx';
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
const PRICES: Group = [
  mark('Prices in Hard Stars'),
  [
    ['clanPrice', mark('Creating a clan'), mark('0 makes it free.')],
    ['idPrice1', mark('ID with 1 digit'), mark('0 takes these IDs off sale.')],
    ['idPrice2', mark('ID with 2 digits'), ''],
    ['idPrice3', mark('ID with 3 digits'), ''],
    ['idPrice4', mark('ID with 4 digits'), ''],
    ['idPrice5', mark('ID with 5 digits'), ''],
    ['idPrice6', mark('ID with 6 digits'), ''],
    ['newIdsFrom', mark('New players get IDs from'), mark('Shorter ones are then only bought or given.')],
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

/** Hard Stars: what they are earned with, what they buy, and what came of it. */
export function Shop() {
  const { data, act, can, openFile } = useStaff();
  const { data: page, error, reload } = useView<ShopPage>('shop', undefined, 15_000);
  const [draft, setDraft] = useState<Partial<Settings>>({});
  const value = { ...data.settings, ...draft };
  const change = (part: Partial<Settings>) => setDraft((d) => ({ ...d, ...part }));
  const packs = (at: number, part: Partial<StarPack>) => change({ packs: value.packs.map((pack, i) => (i === at ? { ...pack, ...part } : pack)) });
  const save = () =>
    void act('saveShop', draft, t('Shop saved')).then((ok) => {
      if (ok) setDraft({});
      reload();
    });
  return (
    <div className="stack" style={{ gap: '1.8rem' }}>
      {error && !page && <p className="alarm">{error}</p>}
      {page && (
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
      )}
      <Forecast value={value} />
      {can('saveShop') ? (
        <>
          <NumberGroup group={EARNING} value={value} onChange={change} />
          <section className="stack">
            <h2>{t('Shop')}</h2>
            <div className="fields">
              <Toggle label={t('The shop is open')} hint={t('Clans can be created either way.')} on={value.shopOpen} onChange={(shopOpen) => void act('saveShop', { shopOpen })} />
              <NumberBox label={t('Percent off')} hint={t('For everything bought with Hard Stars. 0 ends the sale.')} min={0} max={90} value={value.salePercent} onChange={(salePercent) => change({ salePercent })} />
              <TextBox
                type="datetime-local"
                label={t('The sale ends')}
                hint={t('Leave empty to end it yourself.')}
                value={value.saleUntil === null ? '' : inputTime(value.saleUntil)}
                onChange={(time) => change({ saleUntil: new Date(time).getTime() || null })}
              />
            </div>
          </section>
          <NumberGroup group={PRICES} value={value} onChange={change} />
          <CosmeticPrices value={value} onChange={change} />
          <NumberGroup group={UPLOADS} value={value} onChange={change} />
          <section className="stack">
            <h2>{t('Hard Stars for money')}</h2>
            <p className="soft">{t('Players pay in your own store. Check the order there, then add the Hard Stars on the page of the player.')}</p>
            <TextBox label={t('Link to your store')} dir="ltr" placeholder="https://" value={value.storeUrl} style={{ maxWidth: '34rem' }} onChange={(storeUrl) => change({ storeUrl })} />
            {value.packs.map((pack, i) => (
              <div className="row wrap" key={i} style={{ alignItems: 'end' }}>
                <NumberBox label={t('Hard Stars')} min={1} max={10_000_000} value={pack.stars} onChange={(stars) => packs(i, { stars })} style={{ width: '11rem' }} />
                <TextBox label={t('Price, such as 5 USD')} maxLength={30} value={pack.price} onChange={(price) => packs(i, { price })} style={{ width: '9rem' }} />
                <TextBox label={t('Link')} dir="ltr" placeholder="https://" value={pack.url} onChange={(url) => packs(i, { url })} style={{ flex: 1, minWidth: '14rem' }} />
                <Quiet bare danger aria-label={t('Delete')} onClick={() => change({ packs: value.packs.filter((_, n) => n !== i) })}>
                  <X size="1rem" aria-hidden />
                </Quiet>
              </div>
            ))}
            {value.packs.length < 12 && (
              <div>
                <Quiet onClick={() => change({ packs: [...value.packs, { stars: 1000, price: '', url: '' }] })}>{t('Add a pack')}</Quiet>
              </div>
            )}
          </section>
          <NumberGroup group={ICONS} value={value} onChange={change} />
          <NumberGroup group={STAFF} value={value} onChange={change} />
        </>
      ) : null}
      <section className="stack" style={{ gap: '.4rem' }}>
        <h2>{t('Bought, given and spent')}</h2>
        {page?.entries.length === 0 && <p className="soft">{t('Nothing yet.')}</p>}
        <div className="list" style={{ maxHeight: '28rem', overflowY: 'auto' }}>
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
      {Object.keys(draft).length > 0 && <SaveBar label={t('Save shop')} onSave={save} onUndo={() => setDraft({})} />}
    </div>
  );
}

/** The price and the last day of sale of every Cosmetic. */
function CosmeticPrices({ value, onChange }: { value: Settings; onChange: (part: Partial<Settings>) => void }) {
  const parts = [...new Set(COSMETICS.map((c) => c.part))];
  const row = ({ id, name, price: own }: Cosmetic) => {
    const { price, until } = value.cosmetics[id] ?? { price: own, until: null };
    const set = (part: { price?: number; until?: number | null }) => {
      const { [id]: _, ...others } = value.cosmetics;
      const next = { price, until, ...part };
      // Only what differs from the price of its own is kept.
      onChange({ cosmetics: next.price === own && next.until === null ? others : { ...others, [id]: next } });
    };
    return (
      <div className="row wrap" key={id} style={{ alignItems: 'end' }}>
        <NumberBox label={name} min={0} max={10_000_000} value={price} onChange={(n) => set({ price: n })} style={{ width: '12rem' }} />
        <TextBox
          type="datetime-local"
          label={t('Sold until')}
          value={until === null ? '' : inputTime(until)}
          onChange={(time) => set({ until: new Date(time).getTime() || null })}
        />
      </div>
    );
  };
  return (
    <section className="stack">
      <h2>{t('Banners, fonts, colors and frames')}</h2>
      <p className="soft">{t('Prices in Hard Stars. 0 takes one off sale, and an empty date sells it without an end. Whoever has it keeps it.')}</p>
      {parts.map((part) => (
        <details key={part}>
          <summary>
            <strong>{t(COSMETIC_PART[part])}</strong>
          </summary>
          <div className="stack" style={{ padding: '.6rem 0' }}>{COSMETICS.filter((c) => c.part === part).map(row)}</div>
        </details>
      ))}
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
