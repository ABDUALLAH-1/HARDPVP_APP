import { MAP_LEVELS, rules, type ArenaCard, type CountyMap } from '@hardpvp/shared';
import { mark } from '@hardpvp/ui';
import { api } from '../../net/api.ts';
import { isStaff, useApp } from '../../state.ts';

export interface Files {
  done: number;
  all: number;
  /** What is coming right now, for `t`. Empty when everything is there. */
  what: string;
}

const picture = (url: string | undefined): Promise<void> =>
  new Promise((resolve) => {
    if (!url) return resolve();
    const image = new Image();
    image.onload = image.onerror = () => resolve();
    image.src = url;
  });

/**
 * Fetches everything the overlay will show, so nothing pops in during a Match. What cannot be fetched counts as done,
 * because it must never keep somebody out of the game.
 */
export function loadFiles(tell: (files: Files) => void): void {
  const { me, friends } = useApp.getState();
  const online = friends.friends.filter((f) => f.presence !== 'offline');
  const jobs: [what: string, urls: (string | undefined)[], others?: Promise<unknown>[]][] = [
    [
      mark('Loading fonts and pages'),
      [],
      [
        document.fonts.ready,
        document.fonts.load("italic 800 40px 'Saira Variable'", '0123456789'),
        ...(isStaff(me) ? [import('../../staff/Staff.tsx')] : []),
      ],
    ],
    [mark('Loading voice chat'), [], [import('livekit-client')]],
    [mark('Loading players'), [me?.card?.avatarUrl, me?.card?.bodyUrl, me?.wardrobe?.picture?.url, ...friends.friends.map((f) => f.avatarUrl), ...online.map((f) => f.bodyUrl)]],
    [mark('Loading the store'), rules.madeItems.map((item) => item.picture)],
  ];
  const state: Files = { done: 0, all: 0, what: '' };
  const left = new Map<string, number>();
  const add = (what: string, work: Promise<unknown>) => {
    state.all += 1;
    left.set(what, (left.get(what) ?? 0) + 1);
    void work
      .catch(() => {})
      .then(() => {
        state.done += 1;
        left.set(what, left.get(what)! - 1);
        report();
      });
  };
  const report = () => {
    state.what = [...left].find(([, count]) => count > 0)?.[0] ?? '';
    tell({ ...state });
  };
  for (const [what, urls, others = []] of jobs) {
    for (const url of urls) if (url) add(what, picture(url));
    for (const other of others) add(what, other);
  }
  // Their pictures are only known once the list is there, and the list itself is one of the files.
  const arenas = mark('Loading the arenas');
  add(
    arenas,
    api.get<{ arenas: ArenaCard[] }>('/v1/arenas').then((data) => data.arenas.forEach((arena) => arena.imageUrl && add(arenas, picture(arena.imageUrl)))),
  );
  const map = mark('Loading the map');
  add(
    map,
    api.get<{ county: CountyMap }>('/v1/map').then(({ county }) => {
      // The first three levels: the whole county, sharp enough for the pages that show it.
      MAP_LEVELS.slice(0, 3).forEach((count, level) => {
        for (let i = 0; i < count * count; i++) add(map, picture(`${county.tiles}${level}/${i % count}_${Math.floor(i / count)}.webp`));
      });
    }),
  );
  report();
}
