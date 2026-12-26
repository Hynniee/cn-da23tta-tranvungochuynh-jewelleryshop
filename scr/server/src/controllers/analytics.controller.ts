import Product from "../models/Product.js";
import {
  customerCount as countCustomers,
  withShowcaseOrders,
} from "../services/admin-showcase.js";
import type { RequestHandler } from "express";
import type { PipelineStage } from "mongoose";
import Behavior from "../models/Behavior.js";
import RecommendationLog from "../models/RecommendationLog.js";
import AIConversation from "../models/AIConversation.js";
import Order from "../models/Order.js";
import { unresolvedPaymentMismatches } from "../services/payment-status.service.js";

const dayMs = 86_400_000;
const vietnamOffset = 7 * 3_600_000;
const periods = ["today", "week", "month", "7", "30", "90"] as const;
type Period = (typeof periods)[number];

function retailWindow(period: Period, now: Date) {
  const local = new Date(now.getTime() + vietnamOffset);
  const today = Math.floor(local.getTime() / dayMs) * dayMs - vietnamOffset;
  const days =
    period === "today"
      ? 1
      : period === "week"
        ? ((local.getUTCDay() + 6) % 7) + 1
        : period === "month"
          ? local.getUTCDate()
          : Number(period);
  const end = today + dayMs;
  return { days, start: end - days * dayMs, end };
}

const retailDay = {
  $dateToString: {
    format: "%Y-%m-%d",
    date: "$createdAt",
    timezone: "Asia/Ho_Chi_Minh",
  },
};

const retailPaid = {
  $and: [
    { $eq: ["$paymentStatus", "PAID"] },
    { $ne: ["$status", "cancelled"] },
  ],
};

const merchandiseRevenue = {
  $max: [
    0,
    {
      $subtract: [
        {
          $ifNull: [
            "$subtotal",
            {
              $subtract: [
                { $ifNull: ["$total", 0] },
                { $ifNull: ["$shippingFee", 0] },
              ],
            },
          ],
        },
        {
          $cond: [
            { $isNumber: "$subtotal" },
            { $ifNull: ["$discountTotal", 0] },
            0,
          ],
        },
      ],
    },
  ],
};

type RetailDay = {
  _id: string;
  revenue: number;
  orders: number;
  paidOrders: number;
  units: number;
};
type CustomerDay = { _id: string; single: number; repeat: number };
type RetailProduct = {
  _id: string;
  name: string;
  image?: string;
  quantity: number;
  orders: number;
  revenue: number;
};

function retailSeries(
  start: number,
  days: number,
  rows: RetailDay[],
  customers: CustomerDay[] = [],
) {
  const byDay = new Map(rows.map((row) => [row._id, row]));
  const spending = new Map(customers.map((row) => [row._id, row]));
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(start + index * dayMs + vietnamOffset)
      .toISOString()
      .slice(0, 10);
    const row = byDay.get(date);
    return {
      date,
      revenue: row?.revenue ?? 0,
      orders: row?.orders ?? 0,
      paidOrders: row?.paidOrders ?? 0,
      units: row?.units ?? 0,
      average: row?.paidOrders ? row.revenue / row.paidOrders : 0,
      single: spending.get(date)?.single ?? 0,
      repeat: spending.get(date)?.repeat ?? 0,
    };
  });
}

export const getRetailAnalytics: RequestHandler = async (req, res) => {
  const period = req.query.period ?? "30";
  const compare = req.query.compare ?? "0";
  if (
    !periods.includes(period as Period) ||
    (compare !== "0" && compare !== "1")
  ) {
    return res.status(400).json({ message: "Kỳ báo cáo không hợp lệ" });
  }

  const { days, start, end } = retailWindow(period as Period, new Date());
  const previousStart = start - days * dayMs;
  const current: PipelineStage.Match = {
    $match: { createdAt: { $gte: new Date(start) } },
  };
  const daily: PipelineStage.FacetPipelineStage[] = [
    {
      $group: {
        _id: retailDay,
        orders: { $sum: 1 },
        paidOrders: { $sum: { $cond: [retailPaid, 1, 0] } },
        revenue: { $sum: { $cond: [retailPaid, merchandiseRevenue, 0] } },
        units: {
          $sum: { $cond: [retailPaid, { $sum: "$items.quantity" }, 0] },
        },
      },
    },
  ];
  const topProducts = (
    sort: "revenue" | "quantity" | "orders",
  ): PipelineStage.FacetPipelineStage[] => [
    current,
    { $match: { paymentStatus: "PAID", status: { $ne: "cancelled" } } },
    { $unwind: "$items" },
    {
      $match: { "items.product": { $ne: null }, "items.quantity": { $gt: 0 } },
    },
    { $sort: { createdAt: 1, _id: 1 } },
    {
      $group: {
        _id: "$items.product",
        name: { $last: "$items.name" },
        image: { $last: "$items.image" },
        orderIds: { $addToSet: "$_id" },
        quantity: { $sum: "$items.quantity" },
        revenue: { $sum: { $multiply: ["$items.quantity", "$items.price"] } },
      },
    },
    { $set: { orders: { $size: "$orderIds" } } },
    { $unset: "orderIds" },
    {
      $sort:
        sort === "orders"
          ? { orders: -1, quantity: -1, _id: 1 }
          : { [sort]: -1, _id: 1 },
    },
    { $limit: 5 },
  ];

  const [[report], [inventory]] = await Promise.all([
    Order.aggregate<{
      daily: RetailDay[];
      customers: CustomerDay[];
      byRevenue: RetailProduct[];
      byQuantity: RetailProduct[];
      byOrders: RetailProduct[];
    }>([
      ...withShowcaseOrders(req.query.includeShowcase === "1"),
      {
        $match: {
          createdAt: {
            $gte: new Date(compare === "1" ? previousStart : start),
            $lt: new Date(end),
          },
        },
      },
      {
        $facet: {
          daily,
          customers: [
            current,
            {
              $match: {
                paymentStatus: "PAID",
                status: { $ne: "cancelled" },
                user: { $ne: null },
              },
            },
            {
              $group: {
                _id: { user: "$user", date: retailDay },
                count: { $sum: 1 },
                revenue: { $sum: merchandiseRevenue },
              },
            },
            {
              $group: {
                _id: "$_id.user",
                count: { $sum: "$count" },
                days: { $push: { date: "$_id.date", revenue: "$revenue" } },
              },
            },
            { $unwind: "$days" },
            {
              $group: {
                _id: "$days.date",
                single: {
                  $sum: { $cond: [{ $eq: ["$count", 1] }, "$days.revenue", 0] },
                },
                repeat: {
                  $sum: { $cond: [{ $gt: ["$count", 1] }, "$days.revenue", 0] },
                },
              },
            },
          ],
          byRevenue: topProducts("revenue"),
          byQuantity: topProducts("quantity"),
          byOrders: topProducts("orders"),
        },
      },
    ]),
    Product.aggregate<{ units: number; value: number }>([
      {
        $group: {
          _id: null,
          units: { $sum: "$stock" },
          value: {
            $sum: {
              $multiply: [
                { $ifNull: ["$stock", 0] },
                { $ifNull: ["$price", 0] },
              ],
            },
          },
        },
      },
      { $project: { _id: 0, units: 1, value: 1 } },
    ]),
  ]);
  res.json({
    current: retailSeries(start, days, report.daily, report.customers),
    previous:
      compare === "1" ? retailSeries(previousStart, days, report.daily) : [],
    bestSellers: {
      revenue: report.byRevenue,
      quantity: report.byQuantity,
      orders: report.byOrders,
    },
    inventory: inventory ?? { units: 0, value: 0 },
  });
};

export const getAnalytics: RequestHandler = async (req, res) => {
  const include = req.query.includeShowcase === "1";
  const source = withShowcaseOrders(include);
  const [events, recs, ai, mismatch] = await Promise.all([
    Behavior.countDocuments(),
    RecommendationLog.countDocuments(),
    AIConversation.countDocuments(),
    unresolvedPaymentMismatches(),
  ]);
  const clicks = await RecommendationLog.countDocuments({
      clickedProduct: { $exists: true },
    }),
    carts = await RecommendationLog.countDocuments({ addedToCart: true }),
    purchases = await RecommendationLog.countDocuments({ purchased: true });
  const [
    orderSummary,
    statusCounts,
    monthlyRevenue,
    bestSellers,
    stockSummary,
    customerCount,
  ] = await Promise.all([
    Order.aggregate([
      ...source,
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          paid: {
            $sum: { $cond: [{ $eq: ["$paymentStatus", "PAID"] }, 1, 0] },
          },
          revenue: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$paymentStatus", "PAID"] },
                    { $ne: ["$status", "cancelled"] },
                  ],
                },
                "$total",
                0,
              ],
            },
          },
          revenueOrders: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$paymentStatus", "PAID"] },
                    { $ne: ["$status", "cancelled"] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
    Order.aggregate([
      ...source,
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Order.aggregate([
      ...source,
      { $match: { paymentStatus: "PAID", status: { $ne: "cancelled" } } },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m",
              date: "$createdAt",
              timezone: "Asia/Ho_Chi_Minh",
            },
          },
          revenue: { $sum: "$total" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: -1 } },
      { $limit: 12 },
    ]),
    Order.aggregate([
      ...source,
      { $match: { status: "completed", paymentStatus: { $ne: "REFUNDED" } } },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.product",
          name: { $last: "$items.name" },
          orderIds: { $addToSet: "$_id" },
          quantity: { $sum: "$items.quantity" },
          revenue: { $sum: { $multiply: ["$items.price", "$items.quantity"] } },
        },
      },
      { $set: { orders: { $size: "$orderIds" } } },
      { $unset: "orderIds" },
      { $sort: { orders: -1, quantity: -1, _id: 1 } },
      { $limit: 5 },
    ]),
    Product.aggregate([
      {
        $group: {
          _id: null,
          products: { $sum: 1 },
          units: { $sum: "$stock" },
          lowStock: { $sum: { $cond: [{ $lte: ["$stock", 5] }, 1, 0] } },
          soldOut: { $sum: { $cond: [{ $lte: ["$stock", 0] }, 1, 0] } },
        },
      },
    ]),
    countCustomers(include),
  ]);
  const summary = orderSummary[0] || {
    totalOrders: 0,
    revenue: 0,
    revenueOrders: 0,
  };
  res.json({
    commerce: {
      ...summary,
      averageOrderValue: summary.revenueOrders
        ? summary.revenue / summary.revenueOrders
        : 0,
      statusCounts,
      monthlyRevenue,
      bestSellers,
      inventory: stockSummary[0] || {
        products: 0,
        units: 0,
        lowStock: 0,
        soldOut: 0,
      },
      customerCount,
    },
    events,
    recommendations: recs,
    aiConversations: ai,
    paidOrders: summary.paid ?? 0,
    paymentMismatches: mismatch,
    recommendationCTR: recs ? clicks / recs : 0,
    recommendationCartRate: recs ? carts / recs : 0,
    recommendationPurchaseRate: recs ? purchases / recs : 0,
  });
};
