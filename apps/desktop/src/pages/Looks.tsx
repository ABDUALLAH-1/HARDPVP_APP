import {
  COSMETICS,
  LOOKS,
  MOVING_UPLOADS,
  OWN_BANNER,
  cosmetic,
  offerOf,
  rules,
  type Cosmetic,
  type LookPart,
  type Me,
  type Offer,
  type PlayerCard,
  type ProfileBanner,
  type Wardrobe,
} from '@hardpvp/shared';
import { Action, Ask, Avatar, COSMETIC_PART, Dialog, PlayerName, Quiet, Tabs, bigNumber, dateText, t } from '@hardpvp/ui';
import { useRef, useState } from 'react';
import { api } from '../net/api.ts';
import { attempt, useApp } from '../state.ts';
import { BannerPicture, Cover } from '../ui/look.tsx';
import { pictureToSend } from '../ui/picture.ts';
import { StarAmount } from '../ui/stars.tsx';

type Wearable = Cosmetic & { part: LookPart };
const WEARABLES = COSMETICS.filter((c): c is Wearable => c.part !== 'upload');
const wear = (part: LookPart, id: string | null) => api.post('/v1/cosmetics/wear', { part, id });

/** The Shop's Cosmetics: what a Player has, what is for sale, and how each looks on them. */
export function Looks() {
  const me = useApp((s) => s.me);
  const [part, setPart] = useState<LookPart>('banner');
  const [trying, setTrying] = useState<string | null>(null);
  if (!me?.card || !me.wardrobe) return null;
  const { card, wardrobe } = me;
  const now = Date.now();
  const offer = (id: string) => (rules.shopOpen ? offerOf(id, now) : null);
  const shown = WEARABLES.filter((c) => c.part === part && (wardrobe.owned.includes(c.id) || offer(c.id)));
  const tried = trying ? (cosmetic(trying) as Wearable) : null;
  return (
    <section className="stack">
      <h2>{t('Your look')}</h2>
      <Tabs label={t('Your look')} value={part} onChange={setPart} options={LOOKS.map((key) => [key, t(COSMETIC_PART[key])] as const)} />
      {part === 'banner' && <OwnPicture me={me} wardrobe={wardrobe} offer={offer(MOVING_UPLOADS)} />}
      {shown.length === 0 && <p className="soft">{t('Nothing is for sale here right now.')}</p>}
      <div className="wares">
        {shown.map((c) => (
          <button type="button" className="ware" key={c.id} onClick={() => setTrying(c.id)}>
            <span className="show">
              <Sample item={c} card={card} />
            </span>
            <span className="tell">
              <strong>
                <bdi>{c.name}</bdi>
              </strong>
              <State id={c.id} part={c.part} wardrobe={wardrobe} offer={offer(c.id)} />
            </span>
          </button>
        ))}
      </div>
      {tried && <TryOn item={tried} card={card} wardrobe={wardrobe} balance={me.stars.balance} offer={offer(tried.id)} onClose={() => setTrying(null)} />}
    </section>
  );
}

function Sample({ item, card }: { item: Wearable; card: PlayerCard }) {
  switch (item.part) {
    case 'banner':
      return <BannerPicture banner={{ id: item.id }} />;
    case 'frame':
      return <Avatar src={card.avatarUrl} name={card.name} size="4.4rem" frame={item.id} />;
    default:
      return (
        <strong>
          <bdi className={`cut look-${item.id}`} style={{ display: 'block' }}>
            {card.discordName || card.name}
          </bdi>
        </strong>
      );
  }
}

function State({ id, part, wardrobe, offer }: { id: string; part: LookPart; wardrobe: Wardrobe; offer: Offer | null }) {
  if (wardrobe.wearing[part] === id) return <span className="ice">{t('Wearing it')}</span>;
  if (wardrobe.owned.includes(id)) return <span className="soft">{t('Yours')}</span>;
  return offer && <Price offer={offer} />;
}
function Price({ offer: { price, until } }: { offer: Offer }) {
  return (
    <>
      <StarAmount amount={price} />
      {until !== null && <span className="soft">{t('Sold until {date}', { date: dateText(until) })}</span>}
    </>
  );
}

const bannerOf = ({ wearing: { banner }, picture }: Wardrobe): ProfileBanner | null => (banner === OWN_BANNER ? picture : banner ? { id: banner } : null);

/** One Cosmetic on the Player's own profile, before or after it is theirs. */
function TryOn({ item, card, wardrobe, balance, offer, onClose }: {
  item: Wearable;
  card: PlayerCard;
  wardrobe: Wardrobe;
  balance: number;
  offer: Offer | null;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const { id, part, name } = item;
  const owned = wardrobe.owned.includes(id);
  const worn = wardrobe.wearing[part] === id;
  const missing = offer ? offer.price - balance : 0;
  const look = part === 'banner' ? card.look : { ...card.look, [part]: id };
  const player: PlayerCard = { ...card, ...(look && { look }) };
  const run = (work: () => Promise<unknown>, done: string) => () => {
    setBusy(true);
    void attempt(work(), done).then((ok) => (ok ? onClose() : setBusy(false)));
  };
  return (
    <Dialog title={name} onClose={onClose}>
      <div className="stack try">
        <Cover banner={part === 'banner' ? { id } : bannerOf(wardrobe)}>
          <div className="row" style={{ gap: '1.2rem' }}>
            <Avatar src={card.avatarUrl} name={card.name} size="5rem" frame={look?.frame} />
            <PlayerName player={player} size="big" dressed />
          </div>
        </Cover>
        {owned ? (
          <Action disabled={busy} onClick={run(() => wear(part, worn ? null : id), worn ? t('Taken off') : t('You are wearing {name}', { name }))}>
            {worn ? t('Take off') : t('Wear it')}
          </Action>
        ) : offer ? (
          <>
            <div className="row between wrap">
              <Price offer={offer} />
              <span className="soft num">
                {missing > 0 ? t('You need {n} more Hard Stars.', { n: bigNumber(missing) }) : t('From {before} to {after}.', { before: bigNumber(balance), after: bigNumber(balance - offer.price) })}
              </span>
            </div>
            <Action
              disabled={busy || missing > 0}
              onClick={run(async () => {
                await api.post('/v1/cosmetics/buy', { id, price: offer.price });
                await wear(part, id);
              }, t('{name} is yours', { name }))}
            >
              {t('Buy for {n}', { n: bigNumber(offer.price) })}
            </Action>
            <p className="faint">{t('Yours for good. It never shows during a fight.')}</p>
          </>
        ) : (
          <p className="soft">{t('Nothing is for sale here right now.')}</p>
        )}
      </div>
    </Dialog>
  );
}

/** The Profile Banner a Player uploads themselves. */
function OwnPicture({ me, wardrobe, offer }: { me: Me; wardrobe: Wardrobe; offer: Offer | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [buying, setBuying] = useState(false);
  const { picture, stopped } = wardrobe;
  const mayMove = wardrobe.owned.includes(MOVING_UPLOADS);
  const worn = wardrobe.wearing.banner === OWN_BANNER;
  const run = (work: Promise<unknown>, done: string) => {
    setBusy(true);
    void attempt(work, done).then(() => setBusy(false));
  };
  if (rules.bannerMb === 0 && !picture) return null;
  return (
    <div className="row wrap" style={{ gap: '1.2rem', alignItems: 'center' }}>
      {picture && (
        <span style={{ position: 'relative', width: '15rem', height: '5rem', flex: 'none' }}>
          <BannerPicture banner={picture} />
        </span>
      )}
      <div className="grow stack" style={{ gap: '.3rem', minWidth: '18rem' }}>
        <strong>{t('A picture of your own')}</strong>
        {stopped ? (
          <span className="alarm">{t('Staff stopped your uploads.')}</span>
        ) : (
          <span className="soft">
            {t('Wide pictures look best, such as 1500 by 350. Everybody can see it, and staff remove what breaks the rules.')}{' '}
            {mayMove ? t('A moving picture can have up to {n} MB.', { n: rules.movingBannerMb }) : t('Of a moving picture, only the start shows.')}
          </span>
        )}
      </div>
      <input
        ref={input}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) run(pictureToSend(file, mayMove).then((blob) => api.upload('/v1/banner', blob)), t('Your profile shows your picture'));
        }}
      />
      {!stopped && rules.bannerMb > 0 && (
        <Quiet disabled={busy} onClick={() => input.current?.click()}>
          {busy ? t('One moment') : t('Upload a picture')}
        </Quiet>
      )}
      {picture && (
        <>
          <Quiet disabled={busy} onClick={() => run(wear('banner', worn ? null : OWN_BANNER), worn ? t('Taken off') : t('Your profile shows your picture'))}>
            {worn ? t('Take off') : t('Wear it')}
          </Quiet>
          <Quiet bare danger disabled={busy} onClick={() => run(api.post('/v1/banner/remove'), t('Picture deleted'))}>
            {t('Delete picture')}
          </Quiet>
        </>
      )}
      {!mayMove && !stopped && offer && rules.movingBannerMb > 0 && (
        <span className="row">
          <StarAmount amount={offer.price} />
          <Quiet disabled={offer.price > me.stars.balance} onClick={() => setBuying(true)}>
            {t('Allow moving pictures')}
          </Quiet>
        </span>
      )}
      {buying && offer && (
        <Ask
          title={t('Upload moving pictures?')}
          button={t('Buy for {n}', { n: bigNumber(offer.price) })}
          onSend={() => attempt(api.post('/v1/cosmetics/buy', { id: MOVING_UPLOADS, price: offer.price }), t('You can upload moving pictures now'))}
          onClose={() => setBuying(false)}
        >
          <p className="soft">{t('You buy this once. Then every picture you upload may move.')}</p>
          <p className="soft num">{t('From {before} to {after}.', { before: bigNumber(me.stars.balance), after: bigNumber(me.stars.balance - offer.price) })}</p>
        </Ask>
      )}
    </div>
  );
}
