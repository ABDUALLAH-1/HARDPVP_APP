import { BRAND } from '@hardpvp/brand';
import { rules, type GameServerStatus, type Links } from '@hardpvp/shared';
import { climb } from './climb.ts';
import { discordMark, join } from './discord.ts';
import { fileUrl } from './files.ts';
import { documentOf, footer } from './pages.ts';
import { statusBand } from './status.ts';

const FEW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const word = (n: number): string => FEW[n] ?? String(n);

const steps = () => [
  { shot: 'menu.jpg', title: 'Press F1 and search', text: 'The menu opens over Roblox. Pick 1v1, 2v2 or 3v3, alone or with a party. You can close it and keep playing while it searches.' },
  { shot: 'vote.jpg', title: 'Both sides pick a map', text: 'Three maps are offered. Each side picks one, and one of the two is drawn. You play the whole match on it.' },
  { shot: 'countdown.jpg', title: 'You are taken there', text: 'Everyone is healed and moved to their side of the map. When the countdown ends, fight.' },
  { shot: 'round.jpg', title: 'Fight round by round', text: 'A round ends when a whole side is down. The app counts it and brings everyone back for the next one.' },
  { shot: 'result.jpg', title: `First to ${word(rules.roundsToWin)} ${rules.roundsToWin === 1 ? 'win' : 'wins'}`, text: `A match is best of ${rules.roundsToWin * 2 - 1} with no time limit. You see kills, deaths and the best player at the end.` },
  { shot: 'new-level.jpg', title: 'Your rank moves', text: 'A win fills a bar and a loss empties one. Fill them all and you move up.' },
];

const onDiscord = [
  ['Your rank is your role', 'RockHard Bot gives you the role of your level and changes it when you climb.'],
  ['New levels are announced', 'Reach Gold and the whole server sees it. Going down stays quiet.'],
  ['Both ranks with one command', 'Type /profile to show your 1v1 rank and your team rank.'],
  ['Staff who answer', 'Open a ticket for help, to report a player or to appeal a ban.'],
];

const needs = ['A Windows PC', 'Roblox with ER:LC', 'A Discord account to sign in with'];

/** What players ask before they install, answered from how the app works. */
const questions = () => [
  ['Can Roblox ban me for using it?', 'HARDPVP is a separate window that sits on top of the game. It does not inject anything into Roblox, read its memory or change its files. HARDPVP is not made by Roblox, so we cannot speak for them.'],
  ['Windows shows a warning when I install it. Is that normal?', 'Yes. The installer is not signed with a paid certificate, so Windows does not know it yet. Choose More info, then Run anyway. Only download it from this website.'],
  ['Does it work on a phone, Mac or console?', 'No. The app needs a Windows PC, and so does everyone you fight.'],
  ['Do I need my own private server?', 'No. All matches are played in the HARDPVP server. Press Join server in the app and Roblox opens there.'],
  ['How do I get my first rank?', `Play ${word(rules.placementMatches)} ranked ${rules.placementMatches === 1 ? 'match' : 'matches'}, in 1v1 or with a team. Each has its own rank, and until then you are not placed yet.`],
  ['What happens if my game crashes?', `You lose that round and have ${rules.returnSeconds} seconds to come back. After that you lose the match. In 2v2 and 3v3 your team plays on.`],
];

const { viewBox, transform, h, path } = BRAND.wordmark;
/** In one color, because the blue one would disappear on the poster. */
const plainWordmark = `<svg class="word" viewBox="${viewBox}" role="img" aria-label="HARDPVP"><g fill="currentColor" transform="${transform}"><path d="${h}"/><path d="${path}"/></g></svg>`;
const download = '<a class="go" href="/download">Download for Windows</a>';

const discordSection = (links: Links): string => `<section class="club" id="discord">${discordMark}<div><h2>Meet your next opponent on Discord</h2>
<p>Find teammates, show your rank and talk to the staff. The app signs you in with the same account.</p>${join(links)}</div>
<dl>${onDiscord.map(([title, text]) => `<div><dt>${title}</dt><dd>${text}</dd></div>`).join('')}</dl></section>`;

export const homePage = (status: GameServerStatus, links: Links): string =>
  documentOf(
    'HARDPVP | Try hard in ER:LC',
    `<link rel="stylesheet" href="${fileUrl('home.css')}"><script type="module" src="${fileUrl('home.js')}"></script>`,
    `<header class="top">${plainWordmark}<nav aria-label="On this page"><a href="#ranks">Ranks</a><a href="#match">How a match goes</a><a href="#questions">Questions</a>${links.discord ? '<a class="keep" href="#discord">Discord</a>' : ''}</nav></header>
<main>
<section class="hero"><div class="say"><h1>TRY HARD<br>IN ER:LC</h1>
<p>HARDPVP finds you an opponent, takes you both to the map, counts the rounds and keeps your rank. It is a free app that opens over Roblox.</p>
<div class="acts">${download}${join(links)}</div></div>
<div class="squad">${[['p2', 'two.webp', 'TESTER 2'], ['p3', 'three.webp', 'TESTER 3'], ['p1', 'one.webp', 'TESTER 1']].map(([place, file, name]) => `<figure class="${place}"><img src="${fileUrl(file!)}" alt=""><figcaption>${name}</figcaption></figure>`).join('')}</div></section>
<section aria-label="The server right now">${statusBand(status, links)}</section>
<section class="ranks" id="ranks"><header><h2>Seven levels to climb</h2><p>A win fills a bar and a loss empties one. Play better than your rank, and you climb twice as fast. These are the real rules, for 1v1 and for teams.</p></header>
${climb()}</section>
<section class="match" id="match"><h2>One match, start to finish</h2><p>You never type a command or keep score. This is what you see on screen.</p>
<div class="play"><div class="screen" aria-hidden="true">${steps().map(({ shot }, i) => `<img src="${fileUrl(shot)}" alt=""${i ? '' : ' class="on"'} loading="lazy">`).join('')}</div>
<ol class="steps">${steps().map(({ shot, title, text }, i) => `<li${i ? '' : ' class="on"'}><img src="${fileUrl(shot)}" alt="" loading="lazy"><h3>${title}</h3><p>${text}</p></li>`).join('')}</ol></div></section>
${links.discord ? discordSection(links) : ''}
<section class="ask" id="questions"><div><h2>Before you start</h2><ul>${needs.map((need) => `<li>${need}</li>`).join('')}</ul>${download}</div>
<div>${questions().map(([question, answer], i) => `<details${i ? '' : ' open'}><summary>${question}</summary><p>${answer}</p></details>`).join('')}</div></section>
</main>${footer(links)}`,
  );
