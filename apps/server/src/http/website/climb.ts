import { LEVEL_SHADES } from '@hardpvp/brand/ranks';
import { LEVELS, LEVEL_LABEL, barsAt, hardinetBars, rankOf, rules, type Level, type Tier } from '@hardpvp/shared';
import { rankUrl } from './files.ts';

interface Rung {
  level: Level;
  label: string;
  icon: string;
  /** Bars a player has on entering this rank, and how many it takes to fill it. */
  floor: number;
  size: number;
}
/** All ranks, lowest first, read from the real rank rules. */
function allRungs(): Rung[] {
  const rungs: Rung[] = [];
  for (let bars = 0; bars <= hardinetBars(); bars++) {
    const { level, tier, label, size } = rankOf({ bars, played: Infinity, place: 1 });
    if (rungs.at(-1)?.label !== label) rungs.push({ level: level!, label, icon: rankUrl(level!, tier), floor: bars, size });
  }
  return rungs;
}

/** What `assets/home.js` plays with. It starts by climbing through `intro`, up to two wins before a new level. */
const game = (rungs: Rung[]) => ({
  rungs,
  streakFrom: rules.streakFrom,
  streakBonus: rules.streakBonus,
  upsetBonus: rules.upsetBonus,
  slots: rules.hardinetSlots,
  safeBelow: rules.bronzeSafe ? barsAt('silver', 1) : 0,
  intro: [barsAt('silver', 1), barsAt('gold', 1), Math.max(barsAt('gold', 1), barsAt('platinum', 1) - 2)],
});

function filledIn([first, second]: Rung[]): string {
  const [name, tier] = first!.label.split(' ');
  return `<h3><span>${name}</span><span>${tier}</span></h3><div class="bars" aria-hidden="true">${'<i></i>'.repeat(first!.size)}</div><p>${first!.size} ${first!.size === 1 ? 'win' : 'wins'} to ${second!.label}</p>`;
}

const column = (level: Level, i: number, rungs: Rung[]): string => {
  const [, light, , band, field] = LEVEL_SHADES[level];
  const top: Tier | null = level === 'hardinet' ? null : 3;
  return `<li data-level="${level}" class="${i ? 'ahead' : 'open'}" style="--f:${field};--g:${band};--l:${light}"><i class="flash"></i>
<button type="button" aria-label="Start from ${LEVEL_LABEL[level]}"><span><img src="${rankUrl(level, top)}" alt="">${LEVEL_LABEL[level]}</span></button>
<div class="pan"><div class="badge"><img src="${rankUrl(level, top && 1)}" alt=""></div><div>${i ? '<h3></h3><div class="bars" aria-hidden="true"></div><p></p>' : filledIn(rungs)}</div></div></li>`;
};

/** The seven levels as one stage: the level you are on is open, and winning pushes you into the next. */
export function climb(): string {
  const rungs = allRungs();
  return `<div><div class="climb"><ol>${LEVELS.map((level, i) => column(level, i, rungs)).join('')}</ol></div>
<div class="deck"><div class="hit"><button type="button" class="go win">Win a match</button><button type="button" class="go lose">Lose a match</button><button type="button" class="go ten">Play 10 matches</button></div>
<div class="told"><p role="status">Press a button and see how far you get.</p><label><input type="checkbox"> My opponent is a whole level above me</label></div></div></div>
<script type="application/json" id="climb-game">${JSON.stringify(game(rungs))}</script>`;
}
