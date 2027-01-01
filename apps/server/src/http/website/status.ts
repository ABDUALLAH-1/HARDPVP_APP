import type { GameServerStatus, Links } from '@hardpvp/shared';
import { join } from './discord.ts';

/** The size of an ER:LC private server, for when it is empty and does not say. */
const PLACES = 40;

const count = (n: number, one: string, many: string): string => `<li><b>${n}</b>${n === 1 ? one : many}</li>`;

function words({ players, waiting, liveMatches, queueOpen, serverOpen }: GameServerStatus, places: number, discord: boolean): [title: string, text: string] {
  if (!serverOpen) return ['The server is closed', `Nobody can join right now. ${discord ? 'Watch Discord for when it opens.' : 'Come back later.'}`];
  if (!queueOpen) return [players ? 'The server is live' : 'The server is open', 'The queue is closed right now, so no new matches start.'];
  if (!players) return ['The server is open', `Nobody is in it right now. ${discord ? 'Ask for an opponent on Discord.' : 'Join and search, and be the first.'}`];
  if (players >= places)
    return ['The server is full', `${waiting ? `${waiting} ${waiting === 1 ? 'player is' : 'players are'} waiting for a place. ` : ''}Places come free all the time.`];
  return ['The server is live', liveMatches ? 'There is room for you. Open the app and press Join server.' : 'No match is running yet. Search and start the first one.'];
}

/** The state of the Game Server as a band: one slanted seat for every place in it. */
export function statusBand(status: GameServerStatus, links: Links): string {
  const { state, players, liveMatches, queued } = status;
  if (state === 'connecting')
    return '<div class="server lost"><div><h2>We are checking the server</h2><p>Reload the page in a moment to see who is playing.</p></div></div>';
  if (state === 'unreachable' || state === 'unconfigured')
    return `<div class="server lost"><div><h2>We cannot reach the server</h2><p>Matches may be paused. ${links.discord ? 'Ask on Discord what is going on.' : 'Try again in a few minutes.'}</p></div>${join(links, 'Check on Discord')}</div>`;

  const places = status.maxPlayers || PLACES;
  const [title, text] = words(status, places, links.discord !== null);
  const seats = Array.from({ length: places }, (_, i) => `<i${i < players ? ' class="in"' : ''}></i>`).join('');
  return `<div class="server${players ? '' : ' quiet'}"><div><h2>${title}</h2><p>${text}</p></div>
<div class="room"><div class="seats" aria-hidden="true">${seats}</div><p class="count"><b>${players}</b> of ${places} places taken</p></div>
${!status.serverOpen ? '' : players ? `<ul>${count(liveMatches, 'match running', 'matches running')}${count(queued, 'player searching', 'players searching')}</ul>` : join(links, 'Find an opponent')}</div>`;
}
