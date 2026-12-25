import type { Guild, TextChannel } from 'discord.js';
import type { MessagePayload } from '@rockhard/shared';
import { SavedMessageModel } from '../db/models/Automation.js';
import { renderMessagePayload } from './messageRenderer.js';

type SavedMessage = InstanceType<typeof SavedMessageModel>;

/** Posts a message of the Message Builder, or edits the one it posted before. Null when its channel is gone. */
export async function publishSavedMessage(
  guild: Guild,
  doc: SavedMessage
): Promise<{ messageId: string; edited: boolean } | null> {
  const ch = await guild.channels.fetch(doc.channelId).catch(() => null);
  if (!ch || !ch.isTextBased() || ch.isDMBased() || ch.guildId !== guild.id) return null;
  const payload = { ...(doc.payload as MessagePayload), allowMentions: Boolean(doc.allowMentions) };
  const rendered = await renderMessagePayload(payload, {
    scope: 'message_builder',
    guild: { id: guild.id, name: guild.name, memberCount: guild.memberCount },
  });

  if (doc.publishedMessageId && doc.publishedChannelId === doc.channelId) {
    const existing = await (ch as TextChannel).messages.fetch(doc.publishedMessageId).catch(() => null);
    if (existing) {
      await existing.edit(rendered as never);
      doc.hasUnpublishedChanges = false;
      await doc.save();
      return { messageId: existing.id, edited: true };
    }
  }

  const sent = await (ch as TextChannel).send(rendered);
  doc.publishedChannelId = doc.channelId;
  doc.publishedMessageId = sent.id;
  doc.hasUnpublishedChanges = false;
  await doc.save();
  return { messageId: sent.id, edited: false };
}
