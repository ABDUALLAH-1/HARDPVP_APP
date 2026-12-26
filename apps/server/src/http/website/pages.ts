import { BRAND } from '@hardpvp/brand';
import type { Links } from '@hardpvp/shared';

export const wordmark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND.wordmark.viewBox}" role="img" aria-label="HARDPVP"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="23200" x2="0" y2="0"><stop offset=".25" stop-color="${BRAND.ice}"/><stop offset=".85" stop-color="${BRAND.deep}"/></linearGradient><linearGradient id="h"><stop stop-color="${BRAND.deep}"/><stop offset="1" stop-color="${BRAND.ice}"/></linearGradient></defs><g transform="${BRAND.wordmark.transform}"><path fill="url(#h)" d="${BRAND.wordmark.h}"/><path fill="url(#g)" d="${BRAND.wordmark.path}"/></g></svg>`;
const favicon = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 -100 1620 1620"><polygon fill="${BRAND.ice}" points="${BRAND.mark.points}"/></svg>`,
)}`;

const ABOUT =
  'Try hard in ER:LC. Ranked 1v1, 2v2 and 3v3 fights in one private server, with a free app that finds your opponent and keeps the score.';

/** What every page has in its head, whatever it looks like. */
export const documentOf = (title: string, head: string, body: string, about = ABOUT): string => `<!doctype html>
<html lang="en" style="--deep:${BRAND.deep};--ice:${BRAND.ice}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="${about}">
<link rel="icon" href="${favicon}"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Saira:ital,wdth,wght@0,75..125,400..800;1,75..125,400..800&display=swap">
${head}</head><body>${body}</body></html>`;

/** A short page that says one thing, like a sign-in that failed. */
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
article p{color:rgba(255,255,255,.8)}
footer{padding-top:28px;padding-bottom:48px;color:rgba(255,255,255,.7);font-size:15px;border-top:1px solid rgba(255,255,255,.18)}
footer nav{display:flex;flex-wrap:wrap;gap:8px 24px}
</style>`,
    body,
  );

export const footer = (links: Links): string =>
  `<footer><nav aria-label="More">${links.discord ? `<a href="${escape(links.discord)}">Discord server</a>` : ''}${links.dashboard ? '<a href="/dashboard">Staff dashboard</a>' : ''}<a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/delete-data">Delete your data</a></nav><p>HARDPVP is a community project. It is not made or endorsed by Roblox or Police Roleplay Community.</p></footer>`;

export const noticePage = (title: string, message: string): string =>
  layout('HARDPVP', `<main><article>${wordmark}<h1>${escape(title)}</h1><p>${escape(message)}</p></article></main>`);

export const resultPage = (message: string): string => noticePage('Sign-in did not finish', message);

export const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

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
