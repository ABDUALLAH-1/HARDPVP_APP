import {
  LOOKS,
  MOVING_UPLOADS,
  OWN_BANNER,
  allCosmetics,
  cosmetic,
  mayUpload,
  mayWear,
  rules,
  type Cosmetic,
  type LookPart,
  type Me,
  type PlayerCard,
  type ProfileBanner,
  type Wardrobe,
} from '@hardpvp/shared';
import { Avatar, COSMETIC_PART, PlayerName, Quiet, Tabs, t } from '@hardpvp/ui';
import { useRef, useState } from 'react';
import { api } from '../net/api.ts';
import { attempt, go, openStore, useApp } from '../state.ts';
import { Art, PART_NAME } from '../ui/art.tsx';
import { BannerPicture, Cover } from '../ui/look.tsx';
import { pictureToSend } from '../ui/picture.ts';
import { Buy, buyWare, kindOf, wareOf } from './Store.tsx';

const wear = (part: LookPart, id: string | null) => api.post('/v1/cosmetics/wear', { part, id });

/** What a Player's profile shows, with something from the Store over it that they only try. */
export function dressed(card: PlayerCard, wardrobe: Wardrobe, trying: readonly Cosmetic[] = []): { card: PlayerCard; panel: string | null; banner: ProfileBanner | null } {
  const { wearing, picture } = wardrobe;
  const tried = (part: LookPart) => trying.find((item) => item.part === part)?.id;
  const worn = (part: LookPart) => (wearing[part] && mayWear(wearing[part], wardrobe) ? wearing[part] : undefined);
  const banner = tried('banner') ?? (wearing.banner === OWN_BANNER ? null : worn('banner'));
  const look = { ...card.look };
  for (const part of ['frame', 'color', 'font'] as const) {
    const id = tried(part);
    if (id) look[part] = id;
  }
  return {
    card: { ...card, look },
    panel: tried('panel') ?? worn('panel') ?? null,
    banner: banner ? { id: banner } : tried('banner') === undefined && wearing.banner === OWN_BANNER ? picture : null,
  };
}

/** The side of their own profile where a Player puts on what they have, or sees something before they buy it. */
export function Dressing({ me, card, wardrobe, trying }: { me: Me; card: PlayerCard; wardrobe: Wardrobe; trying: string | null }) {
  const [part, setPart] = useState<LookPart>('panel');
  const [busy, setBusy] = useState(false);
  const ware = trying ? wareOf(trying, wardrobe, Date.now()) : null;
  const shown = dressed(card, wardrobe, ware?.items);
  const top = (
    <Cover banner={shown.banner}>
      <div className="row" style={{ gap: '1.2rem' }}>
        <Avatar src={card.avatarUrl} name={card.name} size="5rem" frame={shown.card.look?.frame} />
        <PlayerName player={shown.card} size="big" dressed />
      </div>
    </Cover>
  );
  if (ware) {
    return (
      <div className="dressing">
        <p className="only-preview">{t('Preview only. {name} is not yours yet.', { name: ware.name })}</p>
        {top}
        <div className="cards four">
          {ware.items.map((item) => (
            <div className="card small" key={item.id}>
              <Art item={item} />
              <span className="words">
                <b>
                  <bdi>{item.name}</bdi>
                </b>
                <span>{t(PART_NAME[item.part])}</span>
              </span>
            </div>
          ))}
        </div>
        <div className="buy">
          {ware.price !== null && <Buy price={ware.price} full={ware.full} onBuy={() => buyWare(ware).then((ok) => (ok && openStore(ware.id), ok))} />}
          <Quiet onClick={() => openStore(ware.id)}>{t('Back to the store')}</Quiet>
          <span className="faint">{kindOf(ware)}</span>
        </div>
      </div>
    );
  }
  const have = allCosmetics().filter((item) => item.part === part && mayWear(item.id, wardrobe));
  const put = (id: string) => {
    const on = wardrobe.wearing[part] === id;
    setBusy(true);
    void attempt(wear(part, on ? null : id), on ? t('Taken off') : t('Your profile shows {name}', { name: cosmetic(id)!.name })).then(() => setBusy(false));
  };
  return (
    <div className="dressing">
      <header className="row between">
        <h1>{t('Customize your profile')}</h1>
        <Quiet onClick={() => go('profile')}>{t('Done')}</Quiet>
      </header>
      {top}
      <Tabs label={t('Customize your profile')} value={part} onChange={setPart} options={LOOKS.map((key) => [key, t(COSMETIC_PART[key])] as const)} />
      {part === 'banner' && <OwnPicture me={me} wardrobe={wardrobe} />}
      {have.length === 0 ? (
        <p className="soft">
          {t('You have none yet. What you get in the store shows here.')}{' '}
          <button type="button" className="link" onClick={() => openStore()}>
            {t('Open the store')}
          </button>
        </p>
      ) : (
        <div className="cards four">
          {have.map((item) => {
            const on = wardrobe.wearing[part] === item.id;
            return (
              <button type="button" className="card small" key={item.id} aria-pressed={on} disabled={busy} onClick={() => put(item.id)}>
                <Art item={item} />
                <span className="words">
                  <b>
                    <bdi>{item.name}</bdi>
                  </b>
                  <span>{wardrobe.owned.includes(item.id) ? t('Owned') : t('With your membership')}</span>
                </span>
                <span className="price">{on ? <span className="ice">{t('Applied')}</span> : t('Apply')}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** The Profile Banner a Player uploads themselves. */
function OwnPicture({ me, wardrobe }: { me: Me; wardrobe: Wardrobe }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const { picture, stopped } = wardrobe;
  const may = mayUpload(wardrobe);
  const mayMove = wardrobe.owned.includes(MOVING_UPLOADS);
  const worn = wardrobe.wearing.banner === OWN_BANNER;
  const run = (work: Promise<unknown>, done: string) => {
    setBusy(true);
    void attempt(work, done).then(() => setBusy(false));
  };
  if (!me.card || (rules.bannerMb === 0 && !picture)) return null;
  return (
    <div className="row wrap" style={{ gap: '1.2rem', alignItems: 'center' }}>
      {picture && (
        <span style={{ position: 'relative', width: '15rem', height: '5rem', flex: 'none' }}>
          <BannerPicture banner={picture} />
        </span>
      )}
      <div className="grow stack" style={{ gap: '.3rem', minWidth: '16rem' }}>
        <strong>{t('A picture of your own')}</strong>
        {stopped ? (
          <span className="alarm">{t('Staff stopped your uploads.')}</span>
        ) : !may ? (
          <span className="soft">{t('It comes with a membership.')}</span>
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
      {may && !stopped && rules.bannerMb > 0 && (
        <Quiet disabled={busy} onClick={() => input.current?.click()}>
          {busy ? t('One moment') : t('Upload a picture')}
        </Quiet>
      )}
      {!may && !stopped && rules.shopOpen && <Quiet onClick={() => openStore()}>{t('Open the store')}</Quiet>}
      {picture && (
        <>
          {(may || worn) && (
            <Quiet disabled={busy} onClick={() => run(wear('banner', worn ? null : OWN_BANNER), worn ? t('Taken off') : t('Your profile shows your picture'))}>
              {worn ? t('Remove') : t('Apply')}
            </Quiet>
          )}
          <Quiet bare danger disabled={busy} onClick={() => run(api.post('/v1/banner/remove'), t('Picture deleted'))}>
            {t('Delete picture')}
          </Quiet>
        </>
      )}
    </div>
  );
}
