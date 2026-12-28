import {
  MOVING_UPLOADS, OWN_BANNER, bundleOffer, cosmetic, mayUpload, mayWear, memberOff, memberPrice, offerOf, pictureOf, rules,
  type Cosmetic, type LookPart, type Member, type MemberTier, type Wardrobe,
} from '@hardpvp/shared';
import type { PlayerDoc, Store } from '../db/store.ts';
import { UserError } from './errors.ts';
import type { People } from './people.ts';
import { readPicture, removePicture, writePicture, type Picture } from './pictures.ts';
import type { StarBook } from './stars.ts';

const MB = 1_000_000;
/** The address of uploaded Profile Banners. */
export const BANNERS = '/banner/';
const DAY = 86_400_000;

export interface CosmeticsDeps {
  now: () => number;
  store: Store;
  people: People;
  stars: StarBook;
  sendMe: (playerId: string) => void;
  folder: string;
}

/** What Players bought to look different, their Memberships, what of it they wear, and the pictures they uploaded (ADR 0019). */
export class Cosmetics {
  readonly #d: CosmeticsDeps;
  readonly #uploading = new Set<string>();

  constructor(deps: CosmeticsDeps) {
    this.#d = deps;
  }

  wardrobe(doc: PlayerDoc): Wardrobe {
    const { owned = [], wearing = {}, picture, stopped = false } = doc.cosmetics ?? {};
    return {
      owned, wearing, stopped,
      picture: picture ? { url: this.#d.people.bannerUrl(picture.file), moving: picture.moving } : null,
      member: this.member(doc),
    };
  }

  /** null once it ran out. Nothing has to happen at that moment, because everything asks here. */
  member(doc: PlayerDoc): Member | null {
    const { member } = doc;
    return member && member.until > this.#d.now() ? member : null;
  }
  /** What a Membership takes off for this Player, in percent. */
  off(doc: PlayerDoc): number {
    return memberOff(this.member(doc)?.tier);
  }

  #known(id: string): Cosmetic {
    const known = cosmetic(id);
    if (!known) throw new UserError('no_cosmetic', 'The store does not have that.', 404);
    return known;
  }

  async buy(playerId: string, id: string, agreed: number): Promise<void> {
    const { name } = this.#known(id);
    this.#open();
    const doc = await this.#d.people.must(playerId);
    const offer = offerOf(id, this.#d.now(), rules, this.off(doc));
    if (!offer) throw new UserError('not_sold', 'That is not for sale right now.');
    if (offer.price !== agreed) throw new UserError('price', 'The price changed. Look again.', 409);
    if (doc.cosmetics?.owned?.includes(id)) throw new UserError('owned', 'You have that already.', 409);
    await this.#d.stars.spend(playerId, offer.price, 'cosmetic', name, { $push: { 'cosmetics.owned': id } }, { 'cosmetics.owned': { $ne: id } });
  }

  #open(): void {
    if (!rules.shopOpen) throw new UserError('shop_closed', 'The store is closed right now.');
  }

  async buyBundle(playerId: string, id: string, agreed: number): Promise<void> {
    this.#open();
    const bundle = rules.bundles.find((b) => b.id === id);
    if (!bundle) throw new UserError('no_cosmetic', 'The store does not have that.', 404);
    const doc = await this.#d.people.must(playerId);
    const owned = doc.cosmetics?.owned ?? [];
    const offer = bundleOffer(bundle, owned, this.#d.now(), rules, this.off(doc));
    if (!offer) {
      if (bundle.items.every((item) => owned.includes(item))) throw new UserError('owned', 'You have that already.', 409);
      throw new UserError('not_sold', 'That is not for sale right now.');
    }
    if (offer.price !== agreed) throw new UserError('price', 'The price changed. Look again.', 409);
    // Whoever got one of the items in the meantime would pay for it twice.
    await this.#d.stars.spend(playerId, offer.price, 'bundle', bundle.name, { $push: { 'cosmetics.owned': { $each: offer.missing } } }, { 'cosmetics.owned': { $nin: offer.missing } });
  }

  /** The same one again adds its days. Elite takes over what is left of Plus for what it is worth in days of Elite. */
  async join(playerId: string, tier: MemberTier, agreed: number): Promise<void> {
    this.#open();
    const now = this.#d.now();
    const price = memberPrice(tier, now);
    if (price === 0) throw new UserError('not_sold', 'That is not for sale right now.');
    if (price !== agreed) throw new UserError('price', 'The price changed. Look again.', 409);
    const doc = await this.#d.people.must(playerId);
    const old = this.member(doc);
    if (old?.tier === 'elite' && tier === 'plus') throw new UserError('owned', 'You have Elite, which has all of Plus.', 409);
    const left = old ? old.until - now : 0;
    const worth = old && old.tier !== tier ? Math.min(1, rules.plusPrice / rules.elitePrice) : 1;
    const until = Math.round(now + rules.memberDays * DAY + left * worth);
    await this.#d.stars.spend(
      playerId, price, 'member', tier === 'elite' ? 'HARD Elite' : 'HARD Plus',
      { $set: { member: { tier, until } } },
      doc.member ? { 'member.until': doc.member.until } : { member: { $exists: false } },
    );
  }

  async wear(playerId: string, part: LookPart, id: string | null): Promise<void> {
    const at = `cosmetics.wearing.${part}` as const;
    if (id === null) await this.#d.people.update(playerId, { $unset: { [at]: '' } });
    else {
      const own = part === 'banner' && id === OWN_BANNER;
      if (!own && this.#known(id).part !== part) throw new UserError('no_cosmetic', 'The store does not have that.', 404);
      const lent = !own && mayWear(id, { owned: [], member: this.member(await this.#d.people.must(playerId)) });
      const done = await this.#d.people.updateIf(
        playerId,
        own ? { 'cosmetics.picture': { $exists: true } } : lent ? {} : { 'cosmetics.owned': id },
        { $set: { [at]: id } },
      );
      if (!done) throw new UserError('not_owned', 'You do not have that.');
    }
    this.#d.sendMe(playerId);
  }

  /** Staff give without Hard Stars. */
  async give(playerId: string, id: string): Promise<Cosmetic> {
    const known = this.#known(id);
    const done = await this.#d.people.updateIf(playerId, { 'cosmetics.owned': { $ne: id } }, { $push: { 'cosmetics.owned': id } });
    if (!done) throw new UserError('owned', 'They have that already.', 409);
    this.#d.sendMe(playerId);
    return known;
  }

  async take(playerId: string, id: string): Promise<Cosmetic> {
    const known = this.#known(id);
    const { part } = known;
    const doc = await this.#d.people.updateIf(playerId, { 'cosmetics.owned': id }, { $pull: { 'cosmetics.owned': id } });
    if (!doc) throw new UserError('not_owned', 'They do not have that.', 409);
    if (part === 'upload') {
      if (doc.cosmetics?.picture?.moving) await this.#removePicture(doc);
    } else {
      const at = `cosmetics.wearing.${part}` as const;
      await this.#d.people.updateIf(playerId, { [at]: id }, { $unset: { [at]: '' } });
    }
    this.#d.sendMe(playerId);
    return known;
  }

  // ------------------------------------------------------------ uploaded pictures

  /** The largest upload anybody may send, in bytes. */
  get largest(): number {
    return Math.max(rules.bannerMb, rules.movingBannerMb) * MB;
  }

  /** Before the picture itself is read. */
  checkUpload(doc: PlayerDoc, bytes: number): void {
    if (doc.cosmetics?.stopped) throw new UserError('upload_stopped', 'Staff stopped your uploads.', 403);
    if (!mayUpload(this.wardrobe(doc))) throw new UserError('no_upload', 'Your own picture comes with a membership or with Moving Picture.', 403);
    if (bytes > this.largest) throw new UserError('too_large', 'That picture is too large.', 413);
  }

  async upload(playerId: string, bytes: Buffer): Promise<void> {
    if (this.#uploading.has(playerId)) throw new UserError('slow_down', 'Your last picture is still uploading.', 429);
    this.#uploading.add(playerId);
    try {
      await this.#upload(await this.#d.people.must(playerId), bytes);
    } finally {
      this.#uploading.delete(playerId);
    }
    this.#d.sendMe(playerId);
  }

  async #upload(doc: PlayerDoc, bytes: Buffer): Promise<void> {
    const { store, people, folder, now } = this.#d;
    this.checkUpload(doc, bytes.length);
    const picture = pictureOf(bytes);
    if (!picture) throw new UserError('bad_picture', 'That picture cannot be used. Try another one.');
    const { type, moving } = picture;
    if (moving && !doc.cosmetics?.owned?.includes(MOVING_UPLOADS)) {
      throw new UserError('no_moving', 'Moving pictures have to be bought in the store first.', 403);
    }
    if (bytes.length > (moving ? rules.movingBannerMb : rules.bannerMb) * MB) throw new UserError('too_large', 'That picture is too large.', 413);
    const [row] = await store.players
      .aggregate<{ sum: number }>([
        { $match: { 'cosmetics.picture': { $exists: true }, _id: { $ne: doc._id } } },
        { $group: { _id: null, sum: { $sum: '$cosmetics.picture.bytes' } } },
      ])
      .toArray();
    if ((row?.sum ?? 0) + bytes.length > rules.bannersMb * MB) {
      throw new UserError('banners_full', 'There is no room for more pictures right now. Tell the staff.', 503);
    }

    const file = await writePicture(folder, type, bytes);
    // Staff may have stopped them, or taken the right to moving pictures back, while it was written.
    const done = await people.updateIf(
      doc._id,
      { 'cosmetics.stopped': { $ne: true }, ...(moving ? { 'cosmetics.owned': MOVING_UPLOADS } : {}) },
      { $set: { 'cosmetics.picture': { file, moving, bytes: bytes.length, at: now() }, 'cosmetics.wearing.banner': OWN_BANNER } },
    );
    if (!done) {
      await removePicture(folder, file);
      throw new UserError('upload_stopped', 'Staff stopped your uploads.', 403);
    }
    if (doc.cosmetics?.picture) await this.tidy(doc.cosmetics.picture.file);
  }

  async #removePicture(doc: PlayerDoc): Promise<void> {
    const file = doc.cosmetics?.picture?.file;
    if (!file) return;
    await this.#d.people.updateIf(doc._id, { 'cosmetics.picture.file': file }, { $unset: { 'cosmetics.picture': '' } });
    await this.#d.people.updateIf(doc._id, { 'cosmetics.wearing.banner': OWN_BANNER, 'cosmetics.picture': { $exists: false } }, { $unset: { 'cosmetics.wearing.banner': '' } });
    await this.tidy(file);
  }

  /** A Player takes their own picture down. */
  async remove(playerId: string): Promise<void> {
    await this.#removePicture(await this.#d.people.must(playerId));
    this.#d.sendMe(playerId);
  }

  /** Staff take the picture down, and stop new ones or allow them again. Says whether there was a picture. */
  async moderate(playerId: string, stop: boolean): Promise<boolean> {
    const doc = await this.#d.people.update(playerId, stop ? { $set: { 'cosmetics.stopped': true } } : { $unset: { 'cosmetics.stopped': '' } });
    await this.#removePicture(doc);
    this.#d.sendMe(playerId);
    return !!doc.cosmetics?.picture;
  }

  /** Deletes a picture nobody shows any more. One in an open Report stays until staff have seen it. */
  async tidy(file: string): Promise<void> {
    const { store, people, folder } = this.#d;
    const [worn, reported] = await Promise.all([
      store.players.findOne({ 'cosmetics.picture.file': file }, { projection: { _id: 1 } }),
      store.reports.findOne({ banner: people.bannerUrl(file), closed: null }, { projection: { _id: 1 } }),
    ]);
    if (!worn && !reported) await removePicture(folder, file);
  }

  read(file: string): Promise<Picture | null> {
    return readPicture(this.#d.folder, file);
  }
}
