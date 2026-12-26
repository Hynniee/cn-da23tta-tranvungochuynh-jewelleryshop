import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 120 },
    type: {
      type: String,
      enum: ["voucher", "discount", "flash_sale"],
      required: true,
    },
    discoverable: { type: Boolean, default: false },
    code: { type: String, unique: true, sparse: true },
    discountType: { type: String, enum: ["percent", "amount"], required: true },
    value: { type: Number, required: true, min: 1 },
    tiers: [
      {
        _id: false,
        minSubtotal: { type: Number, required: true },
        value: { type: Number, required: true },
      },
    ],
    minSubtotal: { type: Number, default: 0, min: 0 },
    maxDiscount: { type: Number, default: 0, min: 0 },
    allProducts: { type: Boolean, default: false },
    productIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
    startsAt: { type: Date, required: true },
    endsAt: {
      type: Date,
      required(this: { newsletterSubscriber?: mongoose.Types.ObjectId }) {
        return !this.newsletterSubscriber;
      },
    },
    newsletterSubscriber: {
      type: mongoose.Schema.Types.ObjectId,
      unique: true,
      sparse: true,
    },
    active: { type: Boolean, default: true },
    newsletterPending: Boolean,
    membershipUser: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    membershipTier: String,
    mailDueAt: Date,
    mailSentAt: Date,
  },
  { timestamps: true },
);
schema.index({ active: 1, startsAt: 1, endsAt: 1 });
schema.index({ newsletterPending: 1, active: 1, startsAt: 1, endsAt: 1 });
schema.index(
  { membershipUser: 1, membershipTier: 1 },
  {
    unique: true,
    partialFilterExpression: { membershipUser: { $exists: true } },
  },
);
schema.index({ mailDueAt: 1 }, { sparse: true });
export default mongoose.model("Promotion", schema);
