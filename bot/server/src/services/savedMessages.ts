import { MessageFlags, type Guild, type TextChannel } from 'discord.js';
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
    const newLayout = rendered.flags === MessageFlags.IsComponentsV2;
    const hadNewLayout = Boolean(existing?.flags.has(MessageFlags.IsComponentsV2));
    if (existing && hadNewLayout && !newLayout) {
      // Discord cannot turn a Components V2 message back into an ordinary one, so it is posted again below.
      await existing.delete().catch(() => null);
    } else if (existing) {
      // Fields left out of an edit keep their old value, and Discord refuses the new layout next to old text or embeds.
      const cleared = hadNewLayout ? {} : { content: rendered.content ?? null, embeds: rendered.embeds ?? [] };
      await existing.edit({ ...rendered, ...cleared } as never);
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
