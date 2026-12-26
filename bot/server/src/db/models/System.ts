import mongoose, { Schema } from 'mongoose';

const scheduledTaskSchema = new Schema(
  {
    kind: { type: String, enum: ['guild_data_delete'], required: true },
    guildId: { type: String, default: null, index: true },
    targetId: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, default: () => ({}) },
    executeAt: { type: Date, required: true, index: true },
    status: { type: String, enum: ['pending', 'done', 'failed_perms', 'cancelled'], default: 'pending', index: true },
    attempts: { type: Number, default: 0 },
    lastError: { type: String, default: null },
  },
  { timestamps: true, collection: 'scheduled_tasks' }
);
export const ScheduledTaskModel = mongoose.models.ScheduledTask || mongoose.model('ScheduledTask', scheduledTaskSchema);

const usageLogSchema = new Schema(
  {
    guildId: { type: String, required: true, index: true },
    kind: { type: String, enum: ['dashboard', 'command'], required: true },
    actorId: { type: String, required: true },
    actorTag: { type: String, required: true },
    summary: { type: String, required: true },
    dangerous: { type: Boolean, default: false },
    createdAt: { type: Date, default: () => new Date() },
  },
  { collection: 'usage_logs' }
);
usageLogSchema.index({ guildId: 1, kind: 1, createdAt: -1 });
export const UsageLogModel = mongoose.models.UsageLog || mongoose.model('UsageLog', usageLogSchema);

const userSessionSchema = new Schema(
  {
    _id: { type: String, required: true },
    userId: { type: String, required: true, index: true },
    username: { type: String, required: true },
    globalName: { type: String, default: '' },
    avatar: { type: String, default: null },
    accessToken: { type: String, required: true },
    refreshToken: { type: String, default: '' },
    scopes: { type: [String], default: [] },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, collection: 'user_sessions' }
);
userSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const UserSessionModel = mongoose.models.UserSession || mongoose.model('UserSession', userSessionSchema);

const userPreferenceSchema = new Schema(
  {
    _id: { type: String, required: true },
    // Unset until they choose: the dashboard then follows their browser.
    language: { type: String, enum: ['en', 'ar'] },
  },
  { timestamps: true, collection: 'user_preferences' }
);
export const UserPreferenceModel =
  mongoose.models.UserPreference || mongoose.model('UserPreference', userPreferenceSchema);
