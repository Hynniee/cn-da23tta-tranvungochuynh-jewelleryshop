import Order from "../models/Order.js";
import type { RequestHandler } from "express";
import Promotion from "../models/Promotion.js";
import Product from "../models/Product.js";
import {
  discountAmount,
  promotionInput,
  PromotionError,
  quoteOrder,
} from "../services/promotion.service.js";
import { audit } from "../services/audit.service.js";
import type { AuthRequest } from "../middleware/auth.js";
import { deliverPromotionNewsletters } from "../services/promotion-newsletter.service.js";

export const available: RequestHandler = async (req: AuthRequest, res) => {
  const now = new Date();
  const rows = await Promotion.find({
    type: "voucher",
    discoverable: true,
    active: true,
    newsletterSubscriber: { $exists: false },
    membershipUser: { $exists: false },
    startsAt: { $lte: now },
    endsAt: { $gt: now },
  })
    .select("code name value discountType minSubtotal maxDiscount tiers endsAt")
    .sort({ minSubtotal: 1, endsAt: 1 })
    .lean();
  res.set("Cache-Control", "private, no-store");
  if (req.user?.role === "customer") {
    const used = await Order.distinct("newsletterVoucher", {
      user: req.user.id,
      newsletterVoucher: { $exists: true },
    });
    const own = await Promotion.find({
      membershipUser: req.user.id,
      active: true,
      startsAt: { $lte: now },
      endsAt: { $gt: now },
    })
      .select(
        "code name value discountType minSubtotal maxDiscount tiers endsAt",
      )
      .lean();
    rows.unshift(...own.filter((v) => !used.includes(String(v._id))));
  }
  // Preview only. quoteOrder reloads prices and eligibility before checkout.
  const amount = Number(req.query.subtotal);
  if (!Number.isSafeInteger(amount) || amount < 0) return res.json(rows);
  const ranked = rows
    .map((row) => ({
      ...row,
      saving: amount >= row.minSubtotal ? discountAmount(amount, row) : 0,
    }))
    .sort(
      (a, b) =>
        b.saving - a.saving ||
        a.minSubtotal - b.minSubtotal ||
        Number(a.endsAt) - Number(b.endsAt),
    );
  const page = Math.max(
    1,
    Math.min(Number.parseInt(String(req.query.page)) || 1, 100000),
  );
  const start = (page - 1) * 6;
  res.json({ rows: ranked.slice(start, start + 6), total: ranked.length });
};
export const list: RequestHandler = async (_req, res) =>
  res.json(
    await Promotion.find({
      newsletterSubscriber: { $exists: false },
      membershipUser: { $exists: false },
    })
      .sort({ createdAt: -1 })
      .lean(),
  );
async function checkedInput(body: any) {
  const value = promotionInput(body);
  if (
    value.productIds.length &&
    (await Product.countDocuments({ _id: { $in: value.productIds } })) !==
      value.productIds.length
  )
    throw new PromotionError("Có sản phẩm áp dụng không còn tồn tại");
  return value;
}
export const create: RequestHandler = async (req: AuthRequest, res) => {
  const promotion = await Promotion.create({
    ...(await checkedInput(req.body)),
    newsletterPending: process.env.ENABLE_NEWSLETTER === "true",
  });
  await audit(
    req.user?.id,
    "CREATE_PROMOTION",
    "Promotion",
    String(promotion._id),
    null,
    promotion,
    req.ip,
  );
  res.status(201).json(promotion);
  if (promotion.active) void deliverPromotionNewsletters();
};
export const update: RequestHandler = async (req: AuthRequest, res) => {
  const input = await checkedInput(req.body);
  const before = await Promotion.findOne({
    _id: req.params.id,
    newsletterSubscriber: { $exists: false },
    membershipUser: { $exists: false },
  }).lean();
  if (!before)
    return res.status(404).json({ message: "Không tìm thấy chương trình" });
  const value = await Promotion.findByIdAndUpdate(
    req.params.id,
    {
      $set: {
        ...input,
        ...(!before.active && input.active
          ? { newsletterPending: process.env.ENABLE_NEWSLETTER === "true" }
          : {}),
      },
      ...(input.type !== "voucher" ? { $unset: { code: 1 } } : {}),
    },
    { new: true, runValidators: true },
  );
  await audit(
    req.user?.id,
    "UPDATE_PROMOTION",
    "Promotion",
    String(req.params.id),
    before,
    value,
    req.ip,
  );
  res.json(value);
  if (value?.active) void deliverPromotionNewsletters();
};
export const toggle: RequestHandler = async (req: AuthRequest, res) => {
  if (typeof req.body.active !== "boolean")
    throw new PromotionError("Trạng thái không hợp lệ");
  const before = await Promotion.findOne({
    _id: req.params.id,
    newsletterSubscriber: { $exists: false },
    membershipUser: { $exists: false },
  }).lean();
  if (!before)
    return res.status(404).json({ message: "Không tìm thấy chương trình" });
  const value = await Promotion.findByIdAndUpdate(
    req.params.id,
    {
      $set: {
        active: req.body.active,
        ...(!before.active && req.body.active
          ? { newsletterPending: process.env.ENABLE_NEWSLETTER === "true" }
          : {}),
      },
    },
    { new: true },
  );
  await audit(
    req.user?.id,
    "TOGGLE_PROMOTION",
    "Promotion",
    String(req.params.id),
    before,
    value,
    req.ip,
  );
  res.json(value);
  if (value?.active) void deliverPromotionNewsletters();
};
export const quote: RequestHandler = async (req: AuthRequest, res) =>
  res.json(
    await quoteOrder(
      req.body.items,
      req.body.voucherCode,
      new Date(),
      "primaryPreferred",
      req.user?.id,
    ),
  );
