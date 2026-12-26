import { storage } from "../showcase-storage.js";
import mongoose from "mongoose";
const savedAddress = new mongoose.Schema({
  _id: { type: String, required: true },
  label: String,
  name: { type: String, required: true },
  phone: { type: String, required: true },
  provinceCode: String,
  provinceName: String,
  wardCode: String,
  wardName: String,
  addressLine: String,
  address: String,
});
const schema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },

    password: {
      type: String,
      required(this: { googleSubject?: string }) {
        return !this.googleSubject;
      },
    },
    googleSubject: { type: String, unique: true, sparse: true, select: false },
    favorites: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
    locked: {type:Boolean,default:false},
    sessionVersion: { type: Number, default: 0 },
    resetHash: { type: String, select: false },
    resetUntil: { type: Date, select: false },
    resetAttempts: { type: Number, select: false },
    claimCode: { type: String, select: false },
    claimExpiry: { type: Date, select: false },
    privacyPolicyAcceptedAt: { type: Date, select: false },
    phone: String,
    address: String,
    addresses: { type: [savedAddress], default: [] },
    defaultAddressId: String,
    birthday: String,
    gender: String,
    customerNotificationsSeenAt: Date,
    appointmentNotificationsSeenAt: Date,
    role: {
      type: String,
      enum: ["customer", "staff", "product_manager", "manager", "admin"],
      default: "customer",
    },
  },
  { timestamps: true },
);
schema.add({ [storage.flag]: Boolean, [storage.login]: String });
schema.set("toJSON", {
  transform(doc, ret) {
    const loginEmail = doc.get(storage.login);
    if (doc.get(storage.flag) && loginEmail) ret.email = loginEmail;
    Reflect.deleteProperty(ret, storage.flag);
    Reflect.deleteProperty(ret, storage.login);
    return ret;
  },
});
export default mongoose.model("User", schema);
