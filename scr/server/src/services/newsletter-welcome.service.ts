import { randomBytes, randomUUID } from "node:crypto";
import mongoose, { type Types } from "mongoose";
import { NewsletterSubscriber } from "../models/Newsletter.js";
import Promotion from "../models/Promotion.js";
import { createMailTransport } from "./mail.service.js";
import {
  newsletterOrigin,
  newsletterUnsubscribeUrl,
} from "./newsletter.service.js";

const welcomeDiscount = 200_000;
let delivering = false;

async function welcomeVoucher(subscriberId: Types.ObjectId) {
  const filter = { newsletterSubscriber: subscriberId };
  try {
    return await Promotion.findOneAndUpdate(
      filter,
      {
        $setOnInsert: {
          name: "Voucher chào mừng nhận tin MIRA",
          type: "voucher",
          code: `MIRA-${randomBytes(12).toString("hex").toUpperCase()}`,
          discountType: "amount",
          value: welcomeDiscount,
          allProducts: true,
          startsAt: new Date(),
          active: true,
        },
      },
      { upsert: true, new: true },
    );
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === 11000))
      throw error;
    const existing = await Promotion.findOne(filter).read("primary");
    if (!existing) throw error;
    return existing;
  }
}

export async function deliverWelcomeVouchers() {
  if (process.env.ENABLE_NEWSLETTER !== "true") return;
  const origin = newsletterOrigin();
  if (!origin || delivering || mongoose.connection.readyState !== 1) return;
  delivering = true;
  try {
    await Promotion.init();
    const transport = createMailTransport();
    try {
      for (let index = 0; index < 20; index++) {
        const claim = randomUUID();
        const now = new Date();
        const subscriber = await NewsletterSubscriber.findOneAndUpdate(
          { active: true, welcomeVoucherNextAt: { $lte: now } },
          {
            $set: {
              welcomeVoucherClaim: claim,
              welcomeVoucherNextAt: new Date(now.getTime() + 10 * 60_000),
            },
            $inc: { welcomeVoucherAttempts: 1 },
          },
          { sort: { welcomeVoucherNextAt: 1 }, new: true },
        );
        if (!subscriber) return;

        const owner = { _id: subscriber._id, welcomeVoucherClaim: claim };
        try {
          const voucher = await welcomeVoucher(subscriber._id);
          const amount = `${welcomeDiscount.toLocaleString("vi-VN")}₫`;
          const unsubscribe = newsletterUnsubscribeUrl(
            origin,
            subscriber.unsubscribeToken,
          );
          const email = await transport.sendMail({
            from: process.env.MAIL_FROM,
            to: { address: subscriber.email, name: "" },
            subject: `MIRA tặng bạn voucher ${amount}`,
            text: `Cảm ơn bạn đã đăng ký nhận tin từ MIRA Jewelry!\n\nMã voucher giảm ${amount}: ${voucher.code}\n\nNhập mã ở giỏ hàng MIRA: ${new URL("/cart", origin).href}\nMã dùng một lần và giảm tối đa bằng tiền hàng.\n\nHủy đăng ký nhận tin: ${unsubscribe}`,
          });
          if (!email.accepted.length)
            throw new Error("SMTP rejected recipient");
          await NewsletterSubscriber.updateOne(owner, {
            $unset: {
              welcomeVoucherNextAt: 1,
              welcomeVoucherClaim: 1,
              welcomeVoucherAttempts: 1,
            },
          });
        } catch {
          const delay = Math.min(
            24 * 60,
            15 * 2 ** Math.min(subscriber.welcomeVoucherAttempts ?? 1, 7),
          );
          await NewsletterSubscriber.updateOne(owner, {
            $set: {
              welcomeVoucherNextAt: new Date(Date.now() + delay * 60_000),
            },
            $unset: { welcomeVoucherClaim: 1 },
          });
        }
      }
    } finally {
      transport.close();
    }
  } catch {
    console.warn("Newsletter welcome voucher delivery will retry");
  } finally {
    delivering = false;
  }
}
