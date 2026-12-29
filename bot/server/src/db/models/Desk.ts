import mongoose, { Schema } from 'mongoose';

/** A role the bot gave for as long as something lasts, like a Shift. It only ever takes back roles that are written here. */
export interface GivenRoleDoc {
  guildId: string;
  userId: string;
  roleId: string;
}
const givenRoleSchema = new Schema<GivenRoleDoc>(
  {
    guildId: { type: String, required: true },
    userId: { type: String, required: true },
    roleId: { type: String, required: true },
  },
  { versionKey: false, collection: 'given_roles' }
);
givenRoleSchema.index({ guildId: 1, userId: 1, roleId: 1 }, { unique: true });
export const GivenRoleModel =
  (mongoose.models.GivenRole as mongoose.Model<GivenRoleDoc>) ||
  mongoose.model<GivenRoleDoc>('GivenRole', givenRoleSchema);
