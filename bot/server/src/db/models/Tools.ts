import mongoose, { Schema } from 'mongoose';

export interface AfkDoc {
  guildId: string;
  userId: string;
  reason: string;
  since: Date;
}
const afkSchema = new Schema<AfkDoc>(
  {
    guildId: { type: String, required: true },
    userId: { type: String, required: true },
    reason: { type: String, default: '' },
    since: { type: Date, required: true },
  },
  { versionKey: false, collection: 'afk_members' }
);
afkSchema.index({ guildId: 1, userId: 1 }, { unique: true });
export const AfkModel = (mongoose.models.Afk as mongoose.Model<AfkDoc>) || mongoose.model<AfkDoc>('Afk', afkSchema);

/** When each channel was last purged, so a restart does not purge early. */
export interface AutoPurgeDoc {
  guildId: string;
  channelId: string;
  lastRunAt: Date;
}
const autoPurgeSchema = new Schema<AutoPurgeDoc>(
  {
    guildId: { type: String, required: true },
    channelId: { type: String, required: true },
    lastRunAt: { type: Date, required: true },
  },
  { versionKey: false, collection: 'auto_purge_states' }
);
autoPurgeSchema.index({ guildId: 1, channelId: 1 }, { unique: true });
export const AutoPurgeModel =
  (mongoose.models.AutoPurge as mongoose.Model<AutoPurgeDoc>) ||
  mongoose.model<AutoPurgeDoc>('AutoPurge', autoPurgeSchema);
