import { ladderOf, otherTeam, type Ladder, type MatchKind, type MatchView } from '@hardpvp/shared';
import { useEffect, useMemo } from 'react';
import { live } from '../net/live.ts';
import { platform, type Activity } from '../platform.ts';
import { usePreferences } from '../preferences.ts';
import { useApp } from '../state.ts';

const KIND: Record<MatchKind, string> = { ranked: 'Ranked', casual: 'Unranked', friendly: 'Friendly', event: 'Event', war: 'Gang war', practice: 'Practice', private: 'Private' };

/** What the Match looks like to somebody who reads it on Discord. */
function matchLine(m: MatchView): string {
  if (m.practice) return `Practice, ${m.mode}`;
  const name = `${KIND[m.kind]} ${m.mode}`;
  if (m.round === 0) return `${name}, getting ready`;
  return `${name}, Round ${m.round}, ${m.score[m.yourTeam]}:${m.score[otherTeam(m.yourTeam)]}`;
}

/**
 * Keeps the Discord profile up to date while the Player is in the Game Server.
 * The texts are English in both languages, because everybody on Discord reads them.
 */
export function useDiscordActivity(): void {
  const { discordActivity } = usePreferences();
  const me = useApp((s) => s.me);
  const match = useApp((s) => s.match);
  const queue = useApp((s) => s.queue);
  const links = useApp((s) => s.links);
  const joinUrl = useApp((s) => s.server?.joinUrl ?? null);
  const since = me?.inServerSince ?? null;
  // Discord counts by the clock of this computer, and ours is the one of the server.
  const start = useMemo(() => (since === null ? null : since - live.now() + Date.now()), [since]);

  const app = links?.discordApp ?? null;
  let activity: Activity | null = null;
  if (discordActivity && me?.card && links && start !== null) {
    const mode = match?.mode ?? queue?.modes[0];
    const { ranks } = me.card;
    const ladder: Ladder = mode ? ladderOf(mode) : ranks.solo.level || !ranks.team.level ? 'solo' : 'team';
    const rank = ranks[ladder];
    const site = links.website.replace(/\/$/, '');
    activity = {
      details: match ? matchLine(match) : queue ? 'Searching for a Match' : 'In the Hub',
      state: rank.level ? `${rank.label} in ${ladder === 'solo' ? '1v1' : '2v2 and 3v3'}` : 'Not placed yet',
      start,
      image: `${site}/site/rank-${rank.level ?? 'none'}${rank.tier ? `-${rank.tier}` : ''}.png`,
      imageText: rank.level ? rank.label : 'HARDPVP',
      buttons: [...(joinUrl ? [{ label: 'Join server', url: joinUrl }] : []), { label: 'Website', url: site }],
    };
  }
  const sent = JSON.stringify(activity);
  useEffect(() => {
    // A profile without the activity is nothing to interrupt a Player for.
    if (app) platform.setActivity(app, JSON.parse(sent) as Activity | null).catch(() => {});
  }, [app, sent]);
}
