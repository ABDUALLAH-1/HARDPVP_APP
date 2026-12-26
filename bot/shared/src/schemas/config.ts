import { z } from 'zod';
import { AUTO_REPLY_TRIGGERS } from '../constants/autoReply.js';
import { APPEAL_QUESTION_TYPES } from '../constants/forms.js';
import { DISCORD_LIMITS, BOT_BRAND } from '../constants/limits.js';

const urlString = z.string().max(DISCORD_LIMITS.EMBED_MAX_URL).url().or(z.literal(''));

export const EmbedFieldSchema = z.object({
  name: z.string().min(1).max(DISCORD_LIMITS.EMBED_MAX_FIELD_NAME),
  value: z.string().min(1).max(DISCORD_LIMITS.EMBED_MAX_FIELD_VALUE),
  inline: z.boolean().optional(),
});

export const EmbedPayloadSchema = z.object({
  title: z.string().max(DISCORD_LIMITS.EMBED_MAX_TITLE).optional(),
  titleUrl: urlString.optional(),
  description: z.string().max(DISCORD_LIMITS.EMBED_MAX_DESCRIPTION).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  authorName: z.string().max(DISCORD_LIMITS.EMBED_MAX_AUTHOR_NAME).optional(),
  authorUrl: urlString.optional(),
  authorIconUrl: urlString.optional(),
  thumbnailUrl: urlString.optional(),
  imageUrl: urlString.optional(),
  footerText: z.string().max(DISCORD_LIMITS.EMBED_MAX_FOOTER_TEXT).optional(),
  footerIconUrl: urlString.optional(),
  timestamp: z.boolean().optional(),
  fields: z.array(EmbedFieldSchema).max(DISCORD_LIMITS.EMBED_MAX_FIELDS).optional(),
});

export const ComponentsV2ButtonSchema = z.object({
  kind: z.enum(['link', 'interaction']),
  label: z.string().max(DISCORD_LIMITS.BUTTON_MAX_LABEL).optional(),
  emoji: z.string().max(128).optional(),
  style: z.enum(['blurple', 'grey', 'green', 'red']).optional(),
  url: z.string().max(DISCORD_LIMITS.BUTTON_MAX_URL).optional(),
  interactionId: z.string().optional(),
});

export const ComponentsV2TextDisplaySchema = z.object({
  type: z.literal('text_display'),
  content: z.string().max(DISCORD_LIMITS.COMPONENTS_V2_MAX_TEXT_CHARS),
});

export const ComponentsV2SectionSchema = z.object({
  type: z.literal('section'),
  texts: z.array(z.string()).min(1).max(DISCORD_LIMITS.COMPONENTS_V2_MAX_TEXTS_PER_SECTION),
  accessory: z
    .union([
      z.object({
        kind: z.literal('thumbnail'),
        url: z.string().max(DISCORD_LIMITS.MEDIA_MAX_URL),
        alt: z.string().max(DISCORD_LIMITS.IMAGE_MAX_ALT).optional(),
        spoiler: z.boolean().optional(),
      }),
      z.object({
        kind: z.literal('button'),
        button: ComponentsV2ButtonSchema,
      }),
    ])
    .optional(),
});

export const ComponentsV2MediaGallerySchema = z.object({
  type: z.literal('media_gallery'),
  items: z
    .array(
      z.object({
        url: z.string().max(DISCORD_LIMITS.MEDIA_MAX_URL),
        alt: z.string().max(DISCORD_LIMITS.IMAGE_MAX_ALT).optional(),
        spoiler: z.boolean().optional(),
      })
    )
    .min(1)
    .max(DISCORD_LIMITS.COMPONENTS_V2_MAX_GALLERY_ITEMS),
});

export const ComponentsV2SeparatorSchema = z.object({
  type: z.literal('separator'),
  divider: z.boolean(),
  spacing: z.enum(['small', 'large']),
});

export const ComponentsV2ButtonRowSchema = z.object({
  type: z.literal('button_row'),
  buttons: z.array(ComponentsV2ButtonSchema).min(1).max(DISCORD_LIMITS.COMPONENTS_V2_MAX_BUTTONS_PER_ROW),
});

const InnerBlockSchema = z.discriminatedUnion('type', [
  ComponentsV2TextDisplaySchema,
  ComponentsV2SectionSchema,
  ComponentsV2MediaGallerySchema,
  ComponentsV2SeparatorSchema,
  ComponentsV2ButtonRowSchema,
]);

export const ComponentsV2BlockSchema = z.discriminatedUnion('type', [
  ComponentsV2TextDisplaySchema,
  ComponentsV2SectionSchema,
  ComponentsV2MediaGallerySchema,
  ComponentsV2SeparatorSchema,
  ComponentsV2ButtonRowSchema,
  z.object({
    type: z.literal('container'),
    accentColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional(),
    spoiler: z.boolean().optional(),
    items: z.array(InnerBlockSchema),
  }),
]);

export const ComponentsV2MessageSchema = z.array(ComponentsV2BlockSchema);

export const MessagePayloadSchema = z.object({
  mode: z.enum(['text', 'embed', 'components_v2']).default('text'),
  content: z.string().max(2000).optional(),
  embed: EmbedPayloadSchema.optional(),
  componentsV2: ComponentsV2MessageSchema.optional(),
  allowMentions: z.boolean().default(false),
  stickerId: z.string().optional(),
  interactionButton: z
    .object({
      label: z.string().min(1).max(DISCORD_LIMITS.BUTTON_MAX_LABEL),
      emoji: z.string().optional(),
      style: z.enum(['blurple', 'grey', 'green', 'red']).default('blurple'),
    })
    .optional(),
});

export const GuildCoreSettingsSchema = z.object({
  prefix: z.string().min(1).max(10).default(BOT_BRAND.DEFAULT_PREFIX),
  enablePrefixCommands: z.boolean().default(true),
  ignoredChannels: z.array(z.string()).default([]),
  ignoredRoles: z.array(z.string()).default([]),
  restrictToMods: z.boolean().default(false),
  restrictSayToMods: z.boolean().default(true),
  useDiscordReply: z.boolean().default(false),
  respondWithEmbeds: z.boolean().default(false),
  language: z.enum(['en', 'ar']).default('ar'),
  botProfile: z
    .object({
      nickname: z.string().max(32).default(''),
      avatarUrl: z.string().max(2048).default(''),
      bannerUrl: z.string().max(2048).default(''),
      bio: z.string().max(190).default(''),
    })
    .default({ nickname: '', avatarUrl: '', bannerUrl: '', bio: '' }),
});

export const CustomCommandSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(32)
    .regex(/^[\p{L}\p{M}\p{N}_-]+$/u),
  description: z.string().max(200).default(''),
  usages: z.array(z.string()).default([]),
  examples: z.array(z.string()).default([]),
  categoryId: z.string().nullable().default(null),
  enabled: z.boolean().default(true),
  response: MessagePayloadSchema,
  responseChannelId: z.string().nullable().default(null),
  deleteAfterSec: z.number().int().min(0).max(1200).nullable().default(null),
  requiredArgs: z.number().int().min(0).max(20).default(0),
  trigger: z.enum(['typed', 'slash', 'both']).default('typed'),
  allowMentions: z.boolean().default(false),
  deleteTrigger: z.boolean().default(false),
  suppressCommandOutput: z.boolean().default(false),
  permissions: z
    .object({
      requiredChannels: z.array(z.string()).default([]),
      requiredRoles: z.array(z.string()).default([]),
      ignoredChannels: z.array(z.string()).default([]),
      ignoredRoles: z.array(z.string()).default([]),
    })
    .default({ requiredChannels: [], requiredRoles: [], ignoredChannels: [], ignoredRoles: [] }),
  cooldown: z
    .object({
      seconds: z.number().int().min(0).max(86400).default(0),
      type: z.enum(['user', 'global']).default('user'),
      message: z.string().max(1000).default(''),
    })
    .default({ seconds: 0, type: 'user', message: '' }),
});

export const AutoReplyTriggerSchema = z.object({
  type: z.enum(AUTO_REPLY_TRIGGERS.map((t) => t.type)),
  value: z.string().max(500).default(''),
  wildcard: z.boolean().default(false),
});

export const AutoReplySchema = z.object({
  name: z.string().min(1).max(100),
  enabled: z.boolean().default(true),
  triggers: z.array(AutoReplyTriggerSchema).min(1).max(DISCORD_LIMITS.AUTO_REPLY_MAX_TRIGGERS),
  responseType: z.enum(['message', 'reaction']),
  reactions: z.array(z.string()).max(DISCORD_LIMITS.AUTO_REPLY_MAX_REACTIONS).default([]),
  message: MessagePayloadSchema.optional(),
  responseChannelId: z.string().nullable().default(null),
  deleteAfterSec: z.number().int().min(0).max(1200).nullable().default(null),
  useReply: z.boolean().default(false),
  deleteTrigger: z.boolean().default(false),
  allowMentions: z.boolean().default(false),
  permissions: z
    .object({
      requiredChannels: z.array(z.string()).default([]),
      requiredRoles: z.array(z.string()).default([]),
      ignoredChannels: z.array(z.string()).default([]),
      ignoredRoles: z.array(z.string()).default([]),
    })
    .default({ requiredChannels: [], requiredRoles: [], ignoredChannels: [], ignoredRoles: [] }),
});

export const BanAppealConfigSchema = z.object({
  enabled: z.boolean().default(false),
  vanitySlug: z.string().max(64).optional(),
  logChannelId: z.string().optional(),
  turnaroundMode: z.enum(['manual', 'automatic']).default('manual'),
  turnaroundDays: z.number().int().min(1).max(365).default(3),
  alertRoles: z.array(z.string()).default([]),
  bannedReasonSnippets: z.array(z.string()).default([]),
  allowTempAppeals: z.boolean().default(false),
  minTempBanDays: z.number().int().min(0).max(365).default(0),
  allowMultipleAppeals: z.boolean().default(false),
  appealCooldownDays: z.number().int().min(0).max(365).default(7),
  appearance: z
    .object({
      bannerUrl: urlString.optional(),
      title: z.string().max(200).optional(),
      description: z.string().max(2000).optional(),
      submitLabel: z.string().max(80).optional(),
      accentColor: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .optional(),
    })
    .default({}),
  questions: z
    .array(
      z.object({
        id: z.string().min(1),
        type: z.enum(APPEAL_QUESTION_TYPES.map((t) => t.type)),
        title: z.string().min(1).max(500),
        description: z.string().max(1000).optional(),
        required: z.boolean().optional(),
        minLength: z.number().int().min(0).max(2000).optional(),
        maxLength: z.number().int().min(1).max(2000).optional(),
        options: z.array(z.string()).max(25).optional(),
        allowMultiple: z.boolean().optional(),
        scaleMin: z.number().int().min(0).max(10).optional(),
        scaleMax: z.number().int().min(1).max(10).optional(),
        scaleMinLabel: z.string().max(64).optional(),
        scaleMaxLabel: z.string().max(64).optional(),
      })
    )
    .max(50)
    .default([]),
});

export const AutoPurgeSchema = z
  .array(
    z.strictObject({
      id: z.string().regex(/^[\w-]{1,40}$/),
      channelId: z
        .string()
        .regex(/^\d{17,21}$/)
        .nullable()
        .optional(),
      everyHours: z.number().int().min(1).max(168),
    })
  )
  .max(10);
