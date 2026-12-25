// PROTOTYPE, throwaway. What all three variants say and share, so they differ in design and not in facts.
import { BRAND } from '@hardpvp/brand';
import { BARS_PER_TIER, HARDINET_BARS, LEVELS, LEVEL_LABEL, barsAt, rankOf, type GameServerStatus, type Level, type Links, type TieredLevel } from '@hardpvp/shared';
import { LEVEL_SHADES } from '../../../../desktop/src/ui/rank-art.ts';

export interface View {
  status: GameServerStatus;
  links: Links;
  /** Put in front of the addresses of the real website, for a copy that is opened somewhere else. */
  base: string;
}

export const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export const tiered = LEVELS.filter((l): l is TieredLevel => l !== 'hardinet');
export const field = (level: Level): string => LEVEL_SHADES[level][4];
export const icon = (level: Level, tier = 3): string => `prototype/${level}-${tier}.svg`;
export const levels = LEVELS.map((level) => ({
  level,
  label: LEVEL_LABEL[level],
  field: field(level),
  band: LEVEL_SHADES[level][3],
  wins: level === 'hardinet' ? null : BARS_PER_TIER[level],
}));

/** Every number of bars there is and the rank that belongs to it, from the real rank maths. */
export const climb = {
  silver: barsAt('silver', 1),
  start: barsAt('platinum', 1) - 2,
  ranks: Array.from({ length: HARDINET_BARS + 1 }, (_, bars) => {
    const { level, tier, label, filled, size, next } = rankOf({ bars, played: 99, place: 1 });
    return { level, tier, label, filled, size, next: next && `${next.bars} ${next.bars === 1 ? 'win' : 'wins'} to ${next.label}` };
  }),
};

export const steps = [
  { shot: 'menu', title: 'Press F1 and search', text: 'The menu opens over Roblox. Pick 1v1, 2v2 or 3v3, alone or with a party. You can close it and keep playing while it searches.' },
  { shot: 'vote', title: 'Both sides pick a map', text: 'Three maps are offered. Each side picks one, and one of the two is drawn. You play the whole match on it.' },
  { shot: 'countdown', title: 'You are taken there', text: 'Everyone is healed and moved to their side of the map. When the countdown ends, fight.' },
  { shot: 'round', title: 'Take the round', text: 'A round ends when a whole side is down. The app counts it and brings everyone back for the next one.' },
  { shot: 'result', title: 'First to three wins', text: 'A match is best of 5 with no time limit. You see kills, deaths and the best player at the end.' },
  { shot: 'new-level', title: 'Your rank moves', text: 'A win fills a bar and a loss empties one. Fill them all and you move up.' },
] as const;

export const discord = [
  ['Your rank is your role', 'RockHard Bot gives you the role of your level and changes it when you climb.'],
  ['New levels are announced', 'Reach Gold and the whole server sees it. Going down stays quiet.'],
  ['Both ranks with one command', 'Type /profile to show your 1v1 rank and your team rank.'],
  ['Staff who answer', 'Open a ticket for help, to report a player or to appeal a ban.'],
] as const;

export const needs = ['A Windows PC', 'Roblox with ER:LC', 'A Discord account to sign in with'];

export const questions = [
  ['Is it free?', 'Yes. Ranks have no cash value and betting on matches is not allowed.'],
  ['Does the app touch Roblox?', 'No. It is an ordinary window that sits on top of the game. It does not read the memory of Roblox or change any of its files.'],
  ['Windows says it does not know the app. Why?', 'The installer is not signed with a paid certificate. Choose More info, then Run anyway.'],
  ['How do I get my first rank?', 'Play five ranked matches. Until then your profile says Not placed yet.'],
  ['Who will I be matched with?', 'The closest rank that is searching. The range grows while you wait, and after a minute anyone will do.'],
  ['What if someone leaves?', 'Leaving the server costs the round. Not coming back within 60 seconds loses the match. In 2v2 and 3v3 the rest of the team plays on.'],
  ['Can I play for fun?', 'Yes. Choose Unranked in the menu and your rank stays as it is.'],
] as const;

export const live = ({ status }: View): string =>
  status.state === 'online'
    ? `<b>${status.players} of ${status.maxPlayers}</b> players in the server${status.liveMatches ? `, <b>${status.liveMatches}</b> ${status.liveMatches === 1 ? 'match' : 'matches'} running` : ''}`
    : 'The server is empty right now';

const DISCORD_PATH =
  'M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z';
export const discordMark = `<svg class="dmark" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${DISCORD_PATH}"/></svg>`;

export const download = ({ base }: View, text = 'Download for Windows'): string => `<a class="go" href="${base}/download">${text}</a>`;
export const join = ({ links }: View, text = 'Join the Discord server'): string =>
  `<a class="go dc" href="${escape(links.discord ?? '#')}"${links.discord ? '' : ' data-nolink'}>${discordMark}${text}</a>`;

/** The wordmark in one colour, for coloured fields where the blue one would disappear. */
export const plainWordmark = `<svg class="word" viewBox="${BRAND.wordmark.viewBox}" role="img" aria-label="HARDPVP"><g fill="currentColor" transform="${BRAND.wordmark.transform}"><path d="${BRAND.wordmark.h}"/><path d="${BRAND.wordmark.path}"/></g></svg>`;
export const mark = `<svg class="mark" viewBox="${BRAND.mark.viewBox}" aria-hidden="true"><polygon fill="currentColor" points="${BRAND.mark.points}"/></svg>`;

export const faq = (open = 0): string =>
  questions.map(([q, a], i) => `<details${i < open ? ' open' : ''}><summary>${q}</summary><p>${a}</p></details>`).join('');

export const footer = ({ base, links }: View): string =>
  `<footer><nav aria-label="More">${links.dashboard ? `<a href="${base}/dashboard">Staff dashboard</a>` : ''}<a href="${base}/privacy">Privacy</a><a href="${base}/terms">Terms</a></nav><p>HARDPVP is a community project. It is not made or endorsed by Roblox or Police Roleplay Community.</p></footer>`;
