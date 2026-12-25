import mongoose, { Schema } from 'mongoose';

export interface CardBackgroundDoc {
  _id: mongoose.Types.ObjectId;
  guildId: string;
  /** A JPEG in exactly the size of a card. */
  data: Buffer;
  createdAt: Date;
}

const cardBackgroundSchema = new Schema<CardBackgroundDoc>(
  { guildId: { type: String, required: true, index: true }, data: { type: Buffer, required: true } },
  { versionKey: false, timestamps: { createdAt: true, updatedAt: false }, collection: 'card_backgrounds' }
);
export const CardBackgroundModel =
  (mongoose.models.CardBackground as mongoose.Model<CardBackgroundDoc>) ||
  mongoose.model<CardBackgroundDoc>('CardBackground', cardBackgroundSchema);
