import { storage } from "../showcase-storage.js";
import mongoose from "mongoose";
import type { RequestHandler } from "express";
import type { AuthRequest } from "../middleware/auth.js";
import User from "../models/User.js";
import Order from "../models/Order.js";
import Promotion from "../models/Promotion.js";
import { audit } from "./audit.service.js";

const defaults = [
  { id: "bronze", name: "Đồng", points: 0, percent: 2, cap: 100000 },
  { id: "silver", name: "Bạc", points: 500, percent: 3, cap: 300000 },
  { id: "gold", name: "Vàng", points: 2000, percent: 5, cap: 600000 },
  { id: "diamond", name: "Kim cương", points: 5000, percent: 8, cap: 1000000 },
];
const Program = mongoose.model(
  "MembershipProgram",
  new mongoose.Schema(
    {
      _id: String,
      revision: { type: Number, required: true },
      tiers: [
        {
          _id: false,
          id: { type: String, required: true },
          name: { type: String, required: true },
          points: { type: Number, required: true },
          percent: { type: Number, required: true },
          cap: { type: Number, required: true },
        },
      ],
    },
    { timestamps: true },
  ),
);
export const pointValue = 10000;
const paidOrders = [
  { $match: { status: "completed", paymentStatus: "PAID" } },
  {
    $group: {
      _id: "$user",
      amount: {
        $sum: {
          $max: [
            0,
            { $subtract: ["$total", { $ifNull: ["$shippingFee", 0] }] },
          ],
        },
      },
    },
  },
];
// Both views join by account ID. Never credit test orders by email or display name.
export const membershipPoints: mongoose.PipelineStage[] = [
  {
    $lookup: {
      from: Order.collection.name,
      localField: "_id",
      foreignField: "user",
      pipeline: paidOrders,
      as: "paid",
    },
  },
  {
    $lookup: {
      from: storage.profiles,
      localField: "_id",
      foreignField: "accountId",
      pipeline: [
        { $match: { [storage.flag]: true } },
        { $project: { _id: 1 } },
      ],
      as: "profiles",
    },
  },
  {
    $lookup: {
      from: storage.orders,
      localField: "profiles._id",
      foreignField: "user",
      pipeline: [
        { $match: { [storage.flag]: true, user: { $ne: null } } },
        ...paidOrders,
      ],
      as: "testPaid",
    },
  },
  {
    $set: {
      points: {
        $floor: {
          $divide: [
            {
              $add: [
                { $sum: "$paid.amount" },
                {
                  $cond: [
                    { $eq: ["$isTest", true] },
                    { $sum: "$testPaid.amount" },
                    0,
                  ],
                },
              ],
            },
            pointValue,
          ],
        },
      },
    },
  },
  { $unset: ["paid", "profiles", "testPaid"] },
];
export async function membershipProgram() {
  const row = await Program.findById("main").lean();
  return row
    ? { revision: row.revision, tiers: row.tiers }
    : { revision: 0, tiers: defaults };
}

export const updateProgram: RequestHandler = async (req: AuthRequest, res) => {
  const input = req.body?.tiers;
  const before = await membershipProgram();
  const conflict = () =>
    res.status(409).json({
      message: "Cấu hình đã thay đổi. Hãy tải lại trang trước khi sửa.",
    });
  if (req.body?.revision !== before.revision) return conflict();
  const valid = (n: unknown, max: number, min = 1) =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= min && n <= max;
  if (
    !Array.isArray(input) ||
    input.length !== defaults.length ||
    !defaults.every((tier, i) => {
      const t = input[i];
      return (
        t?.id === tier.id &&
        valid(t.points, 100000000, 0) &&
        (i === 0 ? t.points === 0 : t.points > input[i - 1].points) &&
        valid(t.percent, 100) &&
        valid(t.cap, 1000000000)
      );
    })
  )
    return res.status(400).json({
      message:
        "Mốc điểm phải tăng dần từ 0. Mức giảm từ 1 đến 100%, hạn mức từ 1 đến 1.000.000.000₫. Hãy nhập số nguyên.",
    });
  const tiers = defaults.map(({ id, name }, i) => ({
    id,
    name,
    points: input[i].points,
    percent: input[i].percent,
    cap: input[i].cap,
  }));
  try {
    const result = await Program.updateOne(
      { _id: "main", revision: before.revision },
      { $set: { tiers }, $inc: { revision: 1 } },
      { upsert: before.revision === 0 },
    );
    if (!result.modifiedCount && !result.upsertedCount) return conflict();
  } catch (e) {
    if (e instanceof mongoose.mongo.MongoServerError && e.code === 11000)
      return conflict();
    throw e;
  }
  const after = { tiers, revision: before.revision + 1 };
  await audit(
    req.user!.id,
    "UPDATE_MEMBERSHIP_PROGRAM",
    "MembershipProgram",
    "main",
    before,
    after,
    req.ip,
  );
  res.json(after);
};

export const listMembers: RequestHandler = async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const { tiers, revision } = await membershipProgram();
  const pageSize = 10;
  const page = Number(req.query.page || 1);
  const tier = String(req.query.tier || "");
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 100000 ||
    (tier && !tiers.some((t) => t.id === tier))
  )
    return res.status(400).json({ message: "Trang hoặc hạng không hợp lệ" });
  const search = String(req.query.search || "")
    .trim()
    .slice(0, 100)
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const [result] = await User.aggregate([
    { $match: { role: "customer" } },
    {
      $project: {
        name: 1,
        email: { $ifNull: ["$" + storage.login, "$email"] },
        phone: 1,
        isTest: "$" + storage.flag,
      },
    },
    ...(search
      ? [
          {
            $match: {
              $or: ["name", "email", "phone"].map((k) => ({
                [k]: { $regex: search, $options: "i" },
              })),
            },
          },
        ]
      : []),
    ...membershipPoints,
    {
      $set: {
        tier: {
          $switch: {
            branches: [...tiers].reverse().map((t) => ({
              case: { $gte: ["$points", t.points] },
              then: t.id,
            })),
            default: tiers[0].id,
          },
        },
      },
    },
    {
      $facet: {
        counts: [{ $group: { _id: "$tier", count: { $sum: 1 } } }],
        members: [
          ...(tier ? [{ $match: { tier } }] : []),
          { $sort: { points: -1, _id: 1 } },
          { $skip: (page - 1) * pageSize },
          { $limit: pageSize },
          { $unset: "isTest" },
        ],
      },
    },
  ]);
  const members = result.members;
  const vouchers = await Promotion.find({
    membershipUser: { $in: members.map((m: { _id: unknown }) => m._id) },
    active: true,
  })
    .select(
      "membershipUser membershipTier value maxDiscount endsAt mailSentAt mailDueAt",
    )
    .lean();
  const used = new Set(
    await Order.distinct("newsletterVoucher", {
      newsletterVoucher: { $in: vouchers.map((v) => String(v._id)) },
    }),
  );
  const counts = Object.fromEntries(
    result.counts.map((c: { _id: string; count: number }) => [c._id, c.count]),
  );
  res.json({
    tiers,
    revision,
    pointValue,
    counts,
    pageSize,
    members: members.map((m: { _id: unknown }) => ({
      ...m,
      vouchers: vouchers
        .filter((v) => String(v.membershipUser) === String(m._id))
        .map((v) => ({
          tier: v.membershipTier,
          percent: v.value,
          cap: v.maxDiscount,
          endsAt: v.endsAt,
          used: used.has(String(v._id)),
          sent: !!v.mailSentAt,
          queued: !!v.mailDueAt,
        })),
    })),
  });
};
