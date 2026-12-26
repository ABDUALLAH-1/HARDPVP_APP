import { AUTO_REPLY_TRIGGERS, AutoReplySchema } from '@rockhard/shared';
import { EmbedBuilder } from 'discord.js';
import { describe, expect, it } from 'vitest';
import { buildBotEmbed, toReplyBody } from '../bot/commands/helpers.js';
import { matchesAutoReplyRule, type AutoReplyEventContext } from '../bot/plugins/autoReply.js';
import { resolveLogChannelId } from '../bot/plugins/logging.js';

describe('Auto Reply triggers', () => {
  const rule = (type: string, value = '') =>
    ({ id: 'r', name: 'r', enabled: true, triggers: [{ type, value, wildcard: false }] }) as never;

  const HAPPENS: Record<string, [value: string, ctx: AutoReplyEventContext]> = {
    text: ['hi', { eventType: 'message', content: 'hi' }],
    pin: ['', { eventType: 'pin' }],
    boost: ['', { eventType: 'boost' }],
    boost_level_1: ['', { eventType: 'boost', boostTier: 1 }],
    boost_level_2: ['', { eventType: 'boost', boostTier: 2 }],
    boost_level_3: ['', { eventType: 'boost', boostTier: 3 }],
    discord_invite: ['', { eventType: 'message', content: 'discord.gg/abc' }],
    spotify_invite: ['', { eventType: 'message', content: 'https://open.spotify.com/x' }],
    poll: ['', { eventType: 'message', hasPoll: true }],
    sticker: ['', { eventType: 'message', hasSticker: true }],
    specific_sticker: ['5', { eventType: 'message', stickerIds: ['5'] }],
    custom_emoji: ['', { eventType: 'message', customEmojiIds: ['7'] }],
    specific_emoji: ['7', { eventType: 'message', customEmojiIds: ['7'] }],
    image: ['', { eventType: 'message', hasImage: true }],
    video: ['', { eventType: 'message', hasVideo: true }],
    file: ['', { eventType: 'message', hasFile: true }],
  };

  it('every trigger offered on the dashboard is covered here', () => {
    expect(AUTO_REPLY_TRIGGERS.map((t) => t.type).sort()).toEqual(Object.keys(HAPPENS).sort());
  });

  it.each(Object.entries(HAPPENS))('%s can be saved and reacts', (type, [value, ctx]) => {
    const saved = AutoReplySchema.safeParse({
      name: 'r',
      triggers: [{ type, value, wildcard: false }],
      responseType: 'reaction',
    });
    expect(saved.success).toBe(true);
    expect(matchesAutoReplyRule(rule(type, value), ctx)).toBe(true);
    expect(matchesAutoReplyRule(rule(type, value), { eventType: 'message', content: 'nothing' })).toBe(false);
  });
});

describe('"respond with embeds"', () => {
  const cfg = (on: boolean) => ({ core: { respondWithEmbeds: on } }) as never;

  it('turns plain replies into embeds', () => {
    const body = toReplyBody('Warned.', cfg(true));
    expect(body.content).toBeUndefined();
    expect((body.embeds![0] as EmbedBuilder).data.description).toBe('Warned.');
  });
  it('leaves them as text when off', () => {
    expect(toReplyBody('Warned.', cfg(false))).toMatchObject({ content: 'Warned.' });
  });
  it('never pings anyone', () => {
    expect(toReplyBody('@everyone', cfg(false)).allowedMentions).toEqual({ parse: [] });
    expect(toReplyBody('@everyone', cfg(true)).allowedMentions).toEqual({ parse: [] });
  });
});

describe('colors and log routing', () => {
  it('a mistyped color falls back instead of breaking the message', () => {
    expect(buildBotEmbed('t', 'd', '#12').data.color).toBe(0x5de0e6);
    expect(buildBotEmbed('t', 'd', '#ff0000').data.color).toBe(0xff0000);
  });

  it('events go to the default channel again once separate channels are switched off', () => {
    const cfg = (separateEvents: boolean) =>
      ({
        logging: {
          separateEvents,
          defaultChannelId: 'main',
          ignoredChannels: [],
          privateChannelLogs: [],
          events: { memberJoin: { enabled: true, channelId: 'joins' } },
        },
      }) as never;
    expect(resolveLogChannelId(cfg(true), 'memberJoin')).toBe('joins');
    expect(resolveLogChannelId(cfg(false), 'memberJoin')).toBe('main');
  });
});
