import type { PeopleWorld } from '../src/services/people.ts';

/** For tests of `People` on its own: nobody is in the Game Server or a Clan, and nobody owns a Cosmetic. */
export const nowhere: PeopleWorld = {
  inServer: () => false,
  inServerSince: () => null,
  clanOf: () => null,
  rulesDue: () => false,
  wardrobeOf: () => ({ owned: [], wearing: {}, picture: null, stopped: false, member: null }),
  bannerUrl: (file) => file,
};
