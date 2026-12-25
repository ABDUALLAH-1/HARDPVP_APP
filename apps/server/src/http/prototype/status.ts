// PROTOTYPE, throwaway. The state of the game server as a band under the poster: one slanted seat for every place in it.
import type { GameServerStatus } from '@hardpvp/shared';
import { join, type View } from './facts.ts';

export const css = `
.st{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1.5fr) auto;gap:20px clamp(28px,4.5vw,76px);align-items:center;min-height:148px;padding:26px var(--edge);background:#fff;color:#000}
.va .st h2{display:flex;align-items:center;gap:14px;font-size:clamp(25px,2.1vw,32px);line-height:1.1;font-weight:760;font-stretch:112%}
.st h2::before{content:"";flex:none;width:23px;height:23px;background:#004aad;clip-path:polygon(11px 0,100% 0,calc(100% - 11px) 100%,0 100%)}
.st.quiet h2::before{background:#a9bbd3}.st.lost h2::before{background:#000}
.st p{margin:8px 0 0;font-size:17px;line-height:1.45;color:#2b3442}
.st .seats{display:flex;height:46px;margin-right:16px}
.st .seats i{flex:1;margin-right:-14px;background:#d3dce8;clip-path:polygon(17px 0,100% 0,calc(100% - 17px) 100%,0 100%)}
.st .seats i.in{background:#004aad}
.st .count{margin:10px 0 0;color:#000}.st .count b{font-weight:760}
.st ul{list-style:none;margin:0;padding:0;display:grid;gap:6px;font-size:18px;white-space:nowrap}
.st li b{display:inline-block;min-width:1.5em;font-size:26px;line-height:1.1;font-weight:780}
.st .dc{background:#004aad;color:#fff}.st .dc:hover,.st .dc:focus-visible{background:#000;color:#fff}
.st.lost{grid-template-columns:minmax(0,1fr) auto}
@media(max-width:1100px){.st{grid-template-columns:minmax(0,1fr) auto}.st .room{grid-row:2;grid-column:1/-1}}
@media(max-width:640px){.st,.st.lost{grid-template-columns:minmax(0,1fr);padding-top:30px;padding-bottom:32px}.st .room{grid-row:auto}.st .go{justify-self:start}.st ul{display:flex;flex-wrap:wrap;gap:6px 28px}.st li b{min-width:0;margin-right:7px}
.st .seats{margin-right:9px;height:38px}.st .seats i{margin-right:-7px;clip-path:polygon(9px 0,100% 0,calc(100% - 9px) 100%,0 100%)}}
`;

const count = (n: number, one: string, many: string): string => `<li><b>${n}</b>${n === 1 ? one : many}</li>`;

export function board(status: GameServerStatus, view: View): string {
  const { players, maxPlayers, waiting, liveMatches, queued } = status;
  if (status.state !== 'online' && status.state !== 'empty')
    return `<div class="st lost"><div><h2>We cannot reach the server</h2><p>Matches may be paused. Ask on Discord what is going on.</p></div>${join(view, 'Check on Discord')}</div>`;

  const full = players >= maxPlayers;
  const [title, text] = !players
    ? ['The server is open', 'Nobody is in it right now. Ask for an opponent on Discord.']
    : full
      ? ['The server is full', `${waiting ? `${waiting} ${waiting === 1 ? 'player is' : 'players are'} waiting for a place. ` : ''}Places come free all the time.`]
      : liveMatches
        ? ['The server is live', 'There is room for you. Open the app and press Join server.']
        : ['The server is live', 'No match is running yet. Search and start the first one.'];
  const seats = Array.from({ length: maxPlayers }, (_, i) => `<i${i < players ? ' class="in"' : ''}></i>`).join('');
  return `<div class="st${players ? '' : ' quiet'}"><div><h2>${title}</h2><p>${text}</p></div>
<div class="room"><div class="seats" aria-hidden="true">${seats}</div><p class="count"><b>${players}</b> of ${maxPlayers} places taken</p></div>
${players ? `<ul>${count(liveMatches, 'match running', 'matches running')}${count(queued, 'player searching', 'players searching')}</ul>` : join(view, 'Find an opponent')}</div>`;
}
