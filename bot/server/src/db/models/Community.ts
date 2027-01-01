import mongoose, { Schema } from 'mongoose';
import type { BroadcastAudience, DmKind, SuggestionStatus } from '@rockhard/shared';

/** What the status message and the session of one server are at. */
export interface StatusStateDoc {
  guildId: string;
  channelId: string | null;
  messageId: string | null;
  sessionOn: boolean;
  vote: { voters: string[]; endsAt: number } | null;
}
const statusState = new Schema<StatusStateDoc>(
  {
    guildId: { type: String, required: true, unique: true },
    channelId: { type: String, default: null },
    messageId: { type: String, default: null },
    sessionOn: { type: Boolean, default: false },
    vote: { type: Schema.Types.Mixed, default: null },
  },
  { versionKey: false, collection: 'status_states' }
);

/** What a member asked to be told by DM. */
export interface SubscriptionDoc {
  guildId: string;
  userId: string;
  kinds: DmKind[];
  /** When each kind was last sent to them. */
  sentAt: Partial<Record<DmKind, number>>;
}
const subscription = new Schema<SubscriptionDoc>(
  {
    guildId: { type: String, required: true },
    userId: { type: String, required: true },
    kinds: { type: [String], default: [] },
    sentAt: { type: Schema.Types.Mixed, default: () => ({}) },
  },
  { versionKey: false, minimize: false, collection: 'subscriptions' }
);
subscription.index({ guildId: 1, userId: 1 }, { unique: true });

export interface SuggestionDoc {
  guildId: string;
  messageId: string;
  authorId: string;
  title: string;
  text: string;
  up: string[];
  down: string[];
  status: SuggestionStatus | null;
  reason: string;
  decidedBy: string | null;
  createdAt: Date;
}
const suggestion = new Schema<SuggestionDoc>(
  {
    guildId: { type: String, required: true },
    messageId: { type: String, required: true, unique: true },
    authorId: { type: String, required: true },
    title: { type: String, required: true },
    text: { type: String, default: '' },
    up: { type: [String], default: [] },
    down: { type: [String], default: [] },
    status: { type: String, default: null },
    reason: { type: String, default: '' },
    decidedBy: { type: String, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false, collection: 'suggestions' }
);
suggestion.index({ guildId: 1, authorId: 1, createdAt: -1 });

/** Where the message with the Suggest button stands. */
export interface PanelDoc {
  guildId: string;
  channelId: string;
  messageId: string;
  /** What it says, so it is edited only when that changes. */
  shown: string;
}
const panel = new Schema<PanelDoc>(
  {
    guildId: { type: String, required: true, unique: true },
    channelId: { type: String, required: true },
    messageId: { type: String, required: true },
    shown: { type: String, default: '' },
  },
  { versionKey: false, collection: 'suggestion_panels' }
);

/** A member who gets no broadcasts: they stopped them, or their DMs are closed. */
export interface BroadcastOptOutDoc {
  guildId: string;
  userId: string;
}
const broadcastOptOut = new Schema<BroadcastOptOutDoc>(
  { guildId: { type: String, required: true }, userId: { type: String, required: true } },
  { versionKey: false, collection: 'broadcast_opt_outs' }
);
broadcastOptOut.index({ guildId: 1, userId: 1 }, { unique: true });

export interface BroadcastDoc {
  guildId: string;
  authorId: string;
  audience: BroadcastAudience;
  text: string;
  status: 'draft' | 'sending' | 'done' | 'stopped';
  /** Who is still to get it. */
  pending: string[];
  total: number;
  sent: number;
  failed: number;
  createdAt: Date;
}
const broadcast = new Schema<BroadcastDoc>(
  {
    guildId: { type: String, required: true },
    authorId: { type: String, required: true },
    audience: { type: String, required: true },
    text: { type: String, required: true },
    status: { type: String, default: 'draft' },
    pending: { type: [String], default: [] },
    total: { type: Number, default: 0 },
    sent: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false, collection: 'broadcasts' }
);
// The database refuses a second one that is sending, also when two staff press Send at once.
broadcast.index({ guildId: 1 }, { unique: true, partialFilterExpression: { status: 'sending' } });

const model = <T>(name: string, schema: Schema<T>): mongoose.Model<T> =>
  (mongoose.models[name] as mongoose.Model<T>) || mongoose.model<T>(name, schema);

export const StatusStateModel = model('StatusState', statusState);
export const SubscriptionModel = model('Subscription', subscription);
export const SuggestionModel = model('Suggestion', suggestion);
export const BroadcastOptOutModel = model('BroadcastOptOut', broadcastOptOut);
export const BroadcastModel = model('Broadcast', broadcast);
export const PanelModel = model('SuggestionPanel', panel);
