import { BRAND } from '@hardpvp/brand';
import type { Links } from '@hardpvp/shared';

export const wordmark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND.wordmark.viewBox}" role="img" aria-label="HARDPVP"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="23200" x2="0" y2="0"><stop offset=".25" stop-color="${BRAND.ice}"/><stop offset=".85" stop-color="${BRAND.deep}"/></linearGradient><linearGradient id="h"><stop stop-color="${BRAND.deep}"/><stop offset="1" stop-color="${BRAND.ice}"/></linearGradient></defs><g transform="${BRAND.wordmark.transform}"><path fill="url(#h)" d="${BRAND.wordmark.h}"/><path fill="url(#g)" d="${BRAND.wordmark.path}"/></g></svg>`;
const favicon = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 -100 1620 1620"><polygon fill="${BRAND.ice}" points="${BRAND.mark.points}"/></svg>`,
)}`;

/** What every page has in its head, whatever it looks like. */
export const documentOf = (title: string, head: string, body: string): string => `<!doctype html>
<html lang="en" style="--deep:${BRAND.deep};--ice:${BRAND.ice}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="Try hard in ER:LC. Ranked 1v1, 2v2 and 3v3 fights in one private server, with a free app that finds your opponent and keeps the score.">
<link rel="icon" href="${favicon}"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Saira:ital,wdth,wght@0,75..125,400..800;1,75..125,400..800&display=swap">
${head}</head><body>${body}</body></html>`;

/** A page to read, like the terms. */
const layout = (title: string, body: string): string =>
  documentOf(
    title,
    `<style>
*{box-sizing:border-box}
body{margin:0;background:#000;color:#fff;font:400 17px/1.6 Saira,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:var(--ice)}
a:focus-visible{outline:3px solid #fff;outline-offset:4px}
main,footer{padding:0 max(24px,calc((100% - 1032px)/2))}
article{max-width:68ch;padding:64px 0}
article svg{width:220px;height:auto}
article h1{font-size:38px;line-height:1.15;font-weight:750;margin:40px 0 8px}
article h2{font-size:21px;margin:36px 0 6px}
article p,article li{color:rgba(255,255,255,.8)}
footer{padding-top:28px;padding-bottom:48px;color:rgba(255,255,255,.7);font-size:15px;border-top:1px solid rgba(255,255,255,.18)}
footer nav{display:flex;flex-wrap:wrap;gap:8px 24px}
</style>`,
    body,
  );

export const footer = (links: Links): string =>
  `<footer><nav aria-label="More">${links.discord ? `<a href="${escape(links.discord)}">Discord server</a>` : ''}${links.dashboard ? '<a href="/dashboard">Staff dashboard</a>' : ''}<a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav><p>HARDPVP is a community project. It is not made or endorsed by Roblox or Police Roleplay Community.</p></footer>`;

export const noticePage = (title: string, message: string): string =>
  layout('HARDPVP', `<main><article>${wordmark}<h1>${escape(title)}</h1><p>${escape(message)}</p></article></main>`);

export const resultPage = (message: string): string => noticePage('Sign-in did not finish', message);

export const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export const privacyPage = (links: Links): string =>
  layout(
    'Privacy | HARDPVP',
    `<main><article><a href="/">${wordmark}</a><h1>Privacy</h1><p>What the HARDPVP app and server know about you, and why.</p>
<h2>What we keep</h2><ul>
<li>From Discord: your user id, display name and avatar. The app does not read your messages, servers or email.</li>
<li>From Roblox: your user id, username, display name and avatar.</li>
<li>From playing: your matches, kills, deaths and rank, the short text on your profile, your friends list, and any ban or queue delay.</li></ul>
<h2>RockHard Bot on our Discord server</h2><p>The bot helps the staff of the HARDPVP Discord server. It works only there.</p><ul>
<li>It reads messages in that server to answer commands. It does not keep a copy of them.</li>
<li>When you use a command, it keeps your Discord id and name, the command, and the start of what you wrote after it. It also keeps which changes staff made on the dashboard. Only staff see these lists, and they stay until we remove them.</li>
<li>If the trap channel for hacked accounts is on and you write in it, the bot deletes your messages of the last day and removes you from the server. It shows staff your name and the message.</li>
<li>If you play in the app with the same Discord account, it gives you roles for that and for your rank, and can change your name in that server to your Roblox name. It keeps which of these roles it gave you and the highest rank you reached. It shows your rank to anyone there who asks for it.</li>
<li>If you sign in to the dashboard, it keeps your Discord id, name and avatar until the sign-in ends. The language you choose there stays saved.</li></ul>
<h2>What we use but do not keep</h2><ul>
<li>Your position in the private server, to run matches and to decide who is close enough to hear you.</li>
<li>Your voice. It is passed on live by LiveKit and never recorded.</li></ul>
<h2>What other players see</h2><p>Your Roblox name and avatar, your player number, rank, statistics, match history and profile text. Your friends also see whether you are online.</p>
<h2>How long</h2><p>Kill records are deleted after 30 days and the staff logs of the app after 90. Your account stays until you ask for it to be removed.</p>
<h2>Who else is involved</h2><p>We never sell data. It is processed by the services that run HARDPVP: Awtad Labs (hosting), MongoDB Atlas (database), LiveKit (voice), Discord and Roblox (sign-in) and the ER:LC API.</p>
<h2>Removing your data</h2><p>Ask the staff on the HARDPVP Discord server. We delete your account, or tell you if a ban means we have to keep part of it. You can also remove HARDPVP from the connected apps in your Discord and Roblox settings.</p></article></main>${footer(links)}`,
  );

export const termsPage = (links: Links): string =>
  layout(
    'Terms | HARDPVP',
    `<main><article><a href="/">${wordmark}</a><h1>Terms of use</h1><p>By using the HARDPVP app and private server you agree to these rules.</p>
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
