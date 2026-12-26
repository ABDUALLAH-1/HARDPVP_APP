import { MessageFlags } from 'discord.js';
import { describe, expect, it } from 'vitest';
import { publishSavedMessage } from '../services/savedMessages.js';

const V2 = { mode: 'components_v2', componentsV2: [{ type: 'text_display', content: 'Link your account' }] };
const EMBED = { mode: 'embed', embed: { title: 'Link your account' } };
const TEXT = { mode: 'text', content: 'Link your account' };

/** Publishes `payload` over a message that is already in the channel. */
async function publish(payload: object, postedAsV2: boolean) {
  const calls = { edits: [] as unknown[], sent: [] as unknown[], deleted: 0 };
  const existing = {
    id: 'old',
    flags: { has: () => postedAsV2 },
    edit: async (body: unknown) => void calls.edits.push(body),
    delete: async () => void calls.deleted++,
  };
  const channel = {
    guildId: 'g',
    isTextBased: () => true,
    isDMBased: () => false,
    messages: { fetch: async () => existing },
    send: async (body: unknown) => (calls.sent.push(body), { id: 'new' }),
  };
  const guild = { id: 'g', name: 'HARDPVP', memberCount: 5, channels: { fetch: async () => channel } };
  const doc = {
    channelId: 'c',
    publishedChannelId: 'c',
    publishedMessageId: 'old',
    hasUnpublishedChanges: true,
    payload,
    save: async () => null,
  };
  const result = await publishSavedMessage(guild as never, doc as never);
  return { ...calls, result, doc };
}

describe('publishing a saved message again', () => {
  it('clears the old embeds when the message changes to Components V2', async () => {
    const { edits, result, doc } = await publish(V2, false);
    expect(edits).toMatchObject([{ flags: MessageFlags.IsComponentsV2, content: null, embeds: [] }]);
    expect(result).toEqual({ messageId: 'old', edited: true });
    expect(doc.hasUnpublishedChanges).toBe(false);
  });

  it('clears what an ordinary message no longer has', async () => {
    const { edits } = await publish(TEXT, false);
    expect(edits).toMatchObject([{ content: 'Link your account', embeds: [] }]);
  });

  it('posts again when Components V2 changes back to an ordinary message', async () => {
    const { edits, sent, deleted, result, doc } = await publish(EMBED, true);
    expect(edits).toEqual([]);
    expect(deleted).toBe(1);
    expect(sent).toHaveLength(1);
    expect(result).toEqual({ messageId: 'new', edited: false });
    expect(doc.publishedMessageId).toBe('new');
  });

  it('edits a Components V2 message without the fields it cannot have', async () => {
    const { edits } = await publish(V2, true);
    expect(edits[0]).not.toHaveProperty('content');
    expect(edits[0]).not.toHaveProperty('embeds');
  });
});
