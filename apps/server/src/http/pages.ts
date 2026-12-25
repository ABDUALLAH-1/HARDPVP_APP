import { BRAND } from '@hardpvp/brand';
import type { GameServerStatus, Links } from '@hardpvp/shared';

export const wordmark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND.wordmark.viewBox}" role="img" aria-label="HARDPVP"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="23200" x2="0" y2="0"><stop offset=".25" stop-color="${BRAND.ice}"/><stop offset=".85" stop-color="${BRAND.deep}"/></linearGradient><linearGradient id="h"><stop stop-color="${BRAND.deep}"/><stop offset="1" stop-color="${BRAND.ice}"/></linearGradient></defs><g transform="${BRAND.wordmark.transform}"><path fill="url(#h)" d="${BRAND.wordmark.h}"/><path fill="url(#g)" d="${BRAND.wordmark.path}"/></g></svg>`;
const favicon = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 -100 1620 1620"><polygon fill="${BRAND.ice}" points="${BRAND.mark.points}"/></svg>`,
)}`;

const layout = (title: string, body: string): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="Ranked 1v1, 2v2 and 3v3 fights in one ER:LC private server.">
<link rel="icon" href="${favicon}"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Saira:ital,wdth,wght@0,75..125,400..800;1,75..125,400..800&display=swap">
<style>
*{box-sizing:border-box}
body{margin:0;position:relative;background:#000;color:#fff;font:400 17px/1.6 Saira,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:${BRAND.ice}}
a:focus-visible{outline:3px solid #fff;outline-offset:4px}
.wrap{max-width:1080px;margin:0 auto;padding:0 24px}
.hero{min-height:82vh;display:grid;align-content:center;gap:36px;padding:48px 0}
.hero svg{width:min(760px,100%);height:auto;display:block}
.scenery{position:absolute;z-index:-1;inset:0;overflow:hidden}
.scenery svg{position:absolute;top:-8vh;left:max(36vw,300px);height:112vh;opacity:.2}
.hero p{margin:0;font-size:clamp(19px,2.4vw,25px);max-width:32em;line-height:1.45}
.go{display:inline-block;justify-self:start;padding:18px clamp(36px,8vw,58px);white-space:nowrap;color:#000;background:#fff;font-weight:750;font-stretch:118%;font-size:19px;text-decoration:none;clip-path:polygon(24px 0,100% 0,calc(100% - 24px) 100%,0 100%)}
.go:hover{background:${BRAND.ice}}
.now{color:rgba(255,255,255,.7)}
.now b{color:#fff;font-variant-numeric:tabular-nums}
ol{list-style:none;margin:0;padding:72px 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:48px;border-top:1px solid rgba(255,255,255,.16)}
ol h2{font-size:23px;font-weight:700;line-height:1.25;margin:0 0 8px}
ol p{margin:0;color:rgba(255,255,255,.72)}
footer{padding:28px 0 48px;color:rgba(255,255,255,.62);font-size:15px;border-top:1px solid rgba(255,255,255,.16)}
footer a{margin-right:20px}
article{max-width:68ch;padding:64px 0}
article svg{width:220px;height:auto}
article h1{font-size:38px;line-height:1.15;font-weight:750;margin:40px 0 8px}
article h2{font-size:21px;margin:36px 0 6px}
article p,article li{color:rgba(255,255,255,.8)}
</style></head><body>${body}</body></html>`;

const footer = (links: Links): string =>
  `<footer><div class="wrap">${links.discord ? `<a href="${escape(links.discord)}">Discord server</a>` : ''}${links.dashboard ? '<a href="/dashboard">Staff dashboard</a>' : ''}<a href="/privacy">Privacy</a><a href="/terms">Terms</a><p>HARDPVP is a community project. It is not made or endorsed by Roblox or Police Roleplay Community.</p></div></footer>`;

export function page(status: GameServerStatus, links: Links): string {
  const live =
    status.state === 'online'
      ? `<b>${status.players} of ${status.maxPlayers}</b> players are in the server${status.liveMatches ? `, with <b>${status.liveMatches}</b> ${status.liveMatches === 1 ? 'match' : 'matches'} running` : ''}.`
      : 'The server is empty right now.';
  return layout(
    'HARDPVP',
    `<div class="scenery" aria-hidden="true"><svg viewBox="${BRAND.mark.viewBox}"><linearGradient id="s"><stop stop-color="${BRAND.deep}"/><stop offset="1" stop-color="${BRAND.ice}"/></linearGradient><polygon points="${BRAND.mark.points}" fill="url(#s)"/></svg></div>
<main class="wrap"><section class="hero">${wordmark}
<p>Ranked 1v1, 2v2 and 3v3 fights in one ER:LC private server. The app finds your opponent, takes you both to the map and keeps the score.</p>
<a class="go" href="/download">Download for Windows</a><div class="now">${live}</div></section>
<ol><li><h2>Install and sign in</h2><p>Sign in with Discord and link your Roblox account once.</p></li>
<li><h2>Join the server</h2><p>Press Join in the app. The overlay starts by itself when Roblox opens.</p></li>
<li><h2>Press F1</h2><p>Pick your modes and search. Your first five ranked matches decide your rank.</p></li></ol></main>${footer(links)}`,
  );
}

export const noticePage = (title: string, message: string): string =>
  layout('HARDPVP', `<main class="wrap"><article>${wordmark}<h1>${escape(title)}</h1><p>${escape(message)}</p></article></main>`);

export const resultPage = (message: string): string => noticePage('Sign-in did not finish', message);

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export const privacyPage = (links: Links): string =>
  layout(
    'Privacy | HARDPVP',
    `<main class="wrap"><article><a href="/">${wordmark}</a><h1>Privacy</h1><p>What the HARDPVP app and server know about you, and why.</p>
<h2>What we keep</h2><ul>
<li>From Discord: your user id, display name and avatar. The app does not read your messages, servers or email.</li>
<li>From Roblox: your user id, username, display name and avatar.</li>
<li>From playing: your matches, kills, deaths and rank, the short text on your profile, your friends list, and any ban or queue delay.</li></ul>
<h2>RockHard Bot on our Discord server</h2><p>The bot helps the staff of the HARDPVP Discord server. It works only there.</p><ul>
<li>It reads messages in that server to stop spam, scams and harmful links. To show staff what was deleted or edited, it keeps a copy of messages for 5 days.</li>
<li>It keeps warnings and other punishments with their reasons, your answers in forms and ban appeals, your suggestions and reports, who invited you, and who opened and closed a ticket. The conversation of a closed ticket is saved as a file in a staff channel and sent to you.</li>
<li>If you play in the app with the same Discord account, it gives you roles for that and for your rank, and can change your name in that server to your Roblox name. It shows your rank to anyone there who asks for it.</li>
<li>If you sign in to the dashboard, it keeps your Discord id, name and avatar until the sign-in ends.</li></ul>
<h2>What we use but do not keep</h2><ul>
<li>Your position in the private server, to run matches and to decide who is close enough to hear you.</li>
<li>Your voice. It is passed on live by LiveKit and never recorded.</li></ul>
<h2>What other players see</h2><p>Your Roblox name and avatar, your player number, rank, statistics, match history and profile text. Your friends also see whether you are online.</p>
<h2>How long</h2><p>Kill records are deleted after 30 days and staff logs after 90. Your account stays until you ask for it to be removed.</p>
<h2>Who else is involved</h2><p>We never sell data. It is processed by the services that run HARDPVP: Awtad Labs (hosting), MongoDB Atlas (database), LiveKit (voice), Discord and Roblox (sign-in) and the ER:LC API.</p>
<h2>Removing your data</h2><p>Ask the staff on the HARDPVP Discord server. We delete your account, or tell you if a ban means we have to keep part of it. You can also remove HARDPVP from the connected apps in your Discord and Roblox settings.</p></article></main>${footer(links)}`,
  );

export const termsPage = (links: Links): string =>
  layout(
    'Terms | HARDPVP',
    `<main class="wrap"><article><a href="/">${wordmark}</a><h1>Terms of use</h1><p>By using the HARDPVP app and private server you agree to these rules.</p>
<h2>Who can play</h2><p>You need your own Discord and Roblox accounts, you must be old enough for both services where you live, and one person uses one HARDPVP account.</p>
<h2>Play fair</h2><p>No cheats, exploits or altered versions of the app. No agreed results to move ranks. No harassment, hate or threats, by voice or text. The Roblox and ER:LC rules apply here too.</p>
<h2>What staff can do</h2><p>Staff can cancel matches, change results, correct ranks and remove or ban players who break these rules.</p>
<h2>No money</h2><p>HARDPVP is free. Ranks and statistics have no cash value, and betting on matches is not allowed.</p>
<h2>As it is</h2><p>The app depends on Roblox, ER:LC and other services that can change or stop at any time. We do our best to keep it running but cannot promise that it always will, and we are not liable for lost progress.</p>
<h2>Not official</h2><p>HARDPVP is a community project. It is not made or endorsed by Roblox or Police Roleplay Community.</p></article></main>${footer(links)}`,
  );

let cached: { url: string; at: number } | null = null;
/** The newest installer on GitHub, or the release page when there is none yet. */
export async function downloadUrl(repo: string): Promise<string> {
  if (cached && Date.now() - cached.at < 600_000) return cached.url;
  const fallback = `https://github.com/${repo}/releases`;
  try {
    const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'hardpvp' },
      signal: AbortSignal.timeout(5_000),
    });
    const release = (await response.json()) as { assets?: { name: string; browser_download_url: string }[] };
    const url = release.assets?.find((a) => a.name.endsWith('.exe'))?.browser_download_url;
    if (!url) return fallback;
    cached = { url, at: Date.now() };
    return url;
  } catch {
    return fallback;
  }
}
