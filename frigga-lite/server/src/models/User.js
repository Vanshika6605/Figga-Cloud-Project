import mongoose from 'mongoose';

/**
 * Mongoose schema for application users and their daily cloud budget settings.
 */
const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    dailyBudgetCents: {
      type: Number,
      default: 12000,
      min: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

/**
 * User model representing an authenticated account owner.
 */
export const User = mongoose.model('User', userSchema);
