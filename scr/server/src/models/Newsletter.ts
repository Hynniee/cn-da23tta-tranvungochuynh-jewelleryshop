import mongoose from "mongoose";

const subscriberSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  active: { type: Boolean, required: true },
  subscribedAt: { type: Date, required: true },
  unsubscribeToken: { type: String, required: true, unique: true },
  welcomeVoucherNextAt: Date,
  welcomeVoucherClaim: String,
  welcomeVoucherAttempts: Number,
});
subscriberSchema.index({ active: 1, _id: 1 });
subscriberSchema.index({ active: 1, welcomeVoucherNextAt: 1 });

const campaignSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  subject: { type: String, required: true },
  message: { type: String, required: true },
  createdAt: { type: Date, required: true, default: Date.now, index: true },
  status: {
    type: String,
    enum: ["pending", "sending", "sent", "interrupted", "expired"],
    default: "pending",
    required: true,
  },
  attempted: { type: Number, default: 0, required: true },
  sent: { type: Number, default: 0, required: true },
  failed: { type: Number, default: 0, required: true },
  lastSubscriberId: mongoose.Schema.Types.ObjectId,
  lease: String,
  leaseUntil: Date,
  promotionId: mongoose.Schema.Types.ObjectId,
  retryAfter: Date,
});
campaignSchema.index({ promotionId: 1, status: 1, retryAfter: 1 });

export const NewsletterSubscriber = mongoose.model(
  "NewsletterSubscriber",
  subscriberSchema,
);
export const NewsletterCampaign = mongoose.model(
  "NewsletterCampaign",
  campaignSchema,
);
