import mongoose, { Schema } from 'mongoose';

const banAppealSchema = new Schema(
  {
    guildId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    userTag: { type: String, default: '' },
    banReasonSnapshot: { type: String, default: '' },
    answers: { type: Schema.Types.Mixed, required: true },
    dmOnReview: { type: Boolean, default: true },
    autoRejoin: { type: Boolean, default: false },
    status: { type: String, enum: ['pending', 'accepted', 'denied'], default: 'pending', index: true },
    reviewedBy: { type: String, default: null },
    reviewerTag: { type: String, default: null },
    reviewComment: { type: String, default: '' },
    logMessageId: { type: String, default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'ban_appeals' }
);
banAppealSchema.index({ guildId: 1, status: 1, createdAt: -1 });
export const BanAppealModel = mongoose.models.BanAppeal || mongoose.model('BanAppeal', banAppealSchema);

const reportSchema = new Schema(
  {
    guildId: { type: String, required: true, index: true },
    targetType: { type: String, enum: ['message', 'user'], required: true },
    targetId: { type: String, required: true },
    channelId: { type: String, default: null },
    messageId: { type: String, default: null, index: true },
    messageExcerpt: { type: String, default: '' },
    reporters: {
      type: [
        {
          userId: String,
          reason: String,
          anonymous: Boolean,
          createdAt: Date,
        },
      ],
      default: [],
    },
    status: { type: String, enum: ['queued', 'forwarded', 'resolved', 'discarded'], default: 'queued' },
    queueMessageId: { type: String, default: null },
    autoDeleted: { type: Boolean, default: false },
    resolvedBy: { type: String, default: null },
  },
  { timestamps: true, collection: 'reports' }
);
export const ReportModel = mongoose.models.Report || mongoose.model('Report', reportSchema);
