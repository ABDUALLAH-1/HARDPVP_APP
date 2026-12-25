import type { GameLevel } from '@rockhard/shared';
import mongoose, { Schema } from 'mongoose';

/** What the bot gave a Player in one server. It only ever takes back roles that are written here. */
export interface PlayerRecordDoc {
  guildId: string;
  userId: string;
  linkedRoleId: string | null;
  levelRoleId: string | null;
  /** The highest Level that was seen, so going down and up again is not announced twice. */
  bestLevel: GameLevel | null;
}

const playerRecordSchema = new Schema<PlayerRecordDoc>(
  {
    guildId: { type: String, required: true },
    userId: { type: String, required: true },
    linkedRoleId: { type: String, default: null },
    levelRoleId: { type: String, default: null },
    bestLevel: { type: String, default: null },
  },
  { versionKey: false, collection: 'player_records' }
);
playerRecordSchema.index({ guildId: 1, userId: 1 }, { unique: true });
export const PlayerRecordModel =
  (mongoose.models.PlayerRecord as mongoose.Model<PlayerRecordDoc>) ||
  mongoose.model<PlayerRecordDoc>('PlayerRecord', playerRecordSchema);
