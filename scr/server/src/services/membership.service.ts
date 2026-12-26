import { storage } from "../showcase-storage.js";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import type { RequestHandler } from "express";
import type { AuthRequest } from "../middleware/auth.js";
import User from "../models/User.js";
import Order from "../models/Order.js";
import Promotion from "../models/Promotion.js";
import { mailConfigured, createMailTransport } from "./mail.service.js";

import {
  membershipProgram,
  membershipPoints,
  pointValue,
} from "./membership-program.js";
const canMail = (u: { isTest?: boolean | null; email: string }) =>
  !u.isTest &&
  /^[^\s,;<>@]+@[^\s,;<>@]+\.[a-z]{2,}$/i.test(u.email) &&
  !/\.(invalid|test|example|localhost)$/i.test(u.email);

async function membershipStatus(id: string) {
  if (!mongoose.isObjectIdOrHexString(id)) return null;
  const [user] = await User.aggregate([
    { $match: { _id: new mongoose.Types.ObjectId(id), role: "customer" } },
    { $project: { isTest: "$" + storage.flag, email: 1 } },
    ...membershipPoints,
  ]);
  if (!user) return null;
  const { tiers } = await membershipProgram();
  const points: number = user.points;
  const earned = tiers.filter((t) => t.points <= points);
  return { user, points, tiers, current: earned[earned.length - 1], next: tiers[earned.length] ?? null };
}

async function syncMembership(id: string) {
  const status = await membershipStatus(id);
  if (!status) return null;
  const { user, points, tiers, current: t, next } = status;
  const now = new Date();
  await Promotion.init();
  const existing = await Promotion.distinct("membershipTier", {
    membershipUser: user._id,
  });
  // A jump earns just the highest tier. Never backfill skipped tiers on downgrade.
  if (!tiers.some((tier) => tier.points >= t.points && existing.includes(tier.id))) {
    const key = { membershipUser: user._id, membershipTier: t.id };
    try {
      const result = await Promotion.updateOne(
        key,
        {
          $setOnInsert: {
            ...key,
            type: "voucher",
            name: "Quà hạng " + t.name,
            code: "MIRA-" + randomBytes(7).toString("hex").toUpperCase(),
            discountType: "percent",
            value: t.percent,
            maxDiscount: t.cap,
            allProducts: true,
            startsAt: now,
            endsAt: new Date(now.getTime() + 30 * 86400000),
            ...(canMail(user) ? { mailDueAt: now } : {}),
          },
        },
        { upsert: true },
      );
      if (result.upsertedCount && canMail(user)) void deliverMembershipMail();
    } catch (error) {
      if (!(
        error instanceof mongoose.mongo.MongoServerError &&
        error.code === 11000 &&
        (await Promotion.exists(key))
      ))
        throw error;
    }
  }
  return {
    points,
    pointValue,
    tiers,
    current: t,
    next,
    emailEnabled: canMail(user),
  };
}

export async function refreshMembership(id: string) {
  try {
    await syncMembership(id);
  } catch {
    console.warn(
      "Chưa đồng bộ được hạng thành viên. Sẽ thử lại khi mở tài khoản.",
    );
  }
}

export const membership: RequestHandler = async (req: AuthRequest, res) => {
  const id = req.user!.id;
  const summary = await syncMembership(id);
  res.set("Cache-Control", "private, no-store");
  if (!summary) return res.json(null);
  const vouchers = await Promotion.find({ membershipUser: id, active: true })
    .sort({ value: -1 })
    .lean();
  const used = await Order.distinct("newsletterVoucher", {
    newsletterVoucher: { $in: vouchers.map((v) => String(v._id)) },
  });
  res.json({
    ...summary,
    vouchers: vouchers.map((v) => ({
      code: v.code,
      name: v.name,
      percent: v.value,
      cap: v.maxDiscount,
      endsAt: v.endsAt,
      used: used.includes(String(v._id)),
      expired: Number(v.endsAt) <= Date.now(),
      sent: !!v.mailSentAt,
    })),
  });
};

export async function deliverMembershipMail() {
  if (!mailConfigured() || mongoose.connection.readyState !== 1) return;
  try {
    const transport = createMailTransport();
    for (let i = 0; i < 10; i++) {
      const now = new Date();
      // Claim one message across API workers. A failed delivery becomes eligible again after five minutes.
      const voucher = await Promotion.findOneAndUpdate(
        {
          membershipUser: { $exists: true },
          mailDueAt: { $lte: now },
          mailSentAt: null,
          active: true,
          endsAt: { $gt: now },
        },
        { $set: { mailDueAt: new Date(now.getTime() + 300000) } },
        { new: true },
      ).lean();
      if (!voucher) break;
      // Recheck older queued emails and retries against the live tier before sending.
      const status = await membershipStatus(String(voucher.membershipUser));
      if (
        !status ||
        status.current.id !== voucher.membershipTier ||
        !canMail(status.user) ||
        (await Order.exists({ newsletterVoucher: String(voucher._id) }))
      ) {
        await Promotion.updateOne(
          { _id: voucher._id },
          { $unset: { mailDueAt: 1 } },
        );
        continue;
      }
      const expiry = voucher.endsAt!.toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
      });
      const info = await transport.sendMail({
        from: process.env.MAIL_FROM,
        to: { name: "", address: status.user.email },
        subject: "MIRA Jewelry · " + voucher.name,
        text: [
          "Chúc mừng bạn nhận " + voucher.name + " từ MIRA Jewelry!",
          "Mã " +
            voucher.code +
            " giảm " +
            voucher.value +
            "%, tối đa " +
            voucher.maxDiscount.toLocaleString("vi-VN") +
            "₫.",
          "Đăng nhập đúng tài khoản và chọn mã khi thanh toán. Mã dùng một lần trước " +
            expiry +
            " (giờ Việt Nam).",
          "Bạn có thể xem lại mã tại Tài khoản → Hạng thành viên.",
        ].join("\n\n"),
      });
      if (info.accepted.length)
        await Promotion.updateOne(
          { _id: voucher._id },
          { $set: { mailSentAt: new Date() }, $unset: { mailDueAt: 1 } },
        );
    }
  } catch {
    console.warn("Chưa gửi được email hạng thành viên. Hệ thống sẽ thử lại.");
  }
}
