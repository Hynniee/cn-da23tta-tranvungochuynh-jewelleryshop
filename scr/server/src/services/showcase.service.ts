import { storage } from "../showcase-storage.js";
import mongoose from "mongoose";
import Order from "../models/Order.js";
import Review from "../models/Review.js";
import { catalogProduct } from "./product-data.service.js";

// Showcase data lives outside the operational order, account and review collections.
export async function salesRanking() {
  return Order.aggregate([
    { $match: { status: "completed", paymentStatus: { $ne: "REFUNDED" } } },
    { $project: { items: 1, isTest: { $literal: false } } },
    {
      $unionWith: {
        coll: storage.orders,
        pipeline: [
          {
            $match: {
              [storage.flag]: true,
              status: "completed",
              paymentStatus: { $ne: "REFUNDED" },
            },
          },
          { $project: { items: 1, isTest: { $literal: true } } },
        ],
      },
    },
    { $unwind: "$items" },
    {
      $match: { "items.product": { $ne: null }, "items.quantity": { $gt: 0 } },
    },
    {
      $group: {
        _id: { product: "$items.product", order: "$_id" },
        units: { $sum: "$items.quantity" },
        isTest: { $first: "$isTest" },
      },
    },
    {
      $group: {
        _id: "$_id.product",
        orders: { $sum: 1 },
        quantity: { $sum: "$units" },
        showcaseOrders: { $sum: { $cond: ["$isTest", 1, 0] } },
      },
    },
    {
      $lookup: {
        from: "products",
        localField: "_id",
        foreignField: "_id",
        as: "product",
      },
    },
    { $unwind: "$product" },
    { $match: { "product.visible": { $ne: false } } },
    { $sort: { orders: -1, quantity: -1, _id: 1 } },
    {
      $project: {
        _id: 0,
        product: { $toString: "$_id" },
        orders: 1,
        quantity: 1,
        showcaseOrders: 1,
      },
    },
  ]);
}

export async function sampleReviews(product?: mongoose.Types.ObjectId) {
  return mongoose.connection
    .collection(storage.reviews)
    .aggregate([
      {
        $match: {
          [storage.flag]: true,
          hidden: { $ne: true },
          ...(product ? { product } : {}),
        },
      },
      { $sort: { createdAt: -1, _id: -1 } },
      {
        $lookup: {
          from: storage.profiles,
          localField: "user",
          foreignField: "_id",
          as: "author",
        },
      },
      { $unwind: "$author" },
      {
        $lookup: {
          from: "products",
          localField: "product",
          foreignField: "_id",
          as: "item",
        },
      },
      { $unwind: "$item" },
      { $match: { "item.visible": { $ne: false } } },
      { $limit: 3 },
      {
        $project: {
          name: "$author.name",
          rating: 1,
          comment: 1,
          createdAt: 1,
          isTest: "$" + storage.flag,
          "item.name": 1,
          "item.slug": 1,
          "item._id": 1,
        },
      },
    ])
    .toArray();
}

export async function storefrontReviews() {
  const [real, samples] = await Promise.all([
    Review.find({ hidden: { $ne: true } })
      .sort({ createdAt: -1, _id: -1 })
      .limit(12)
      .populate("user", "name")
      .populate("product", "name slug visible")
      .lean(),
    sampleReviews(),
  ]);
  const rows = real.flatMap((review) => {
    const item = review.product as unknown as {
      name: string;
      slug?: string;
      visible?: boolean;
    };
    if (!item || item.visible === false) return [];
    return [
      {
        ...review,
        item,
        name:
          (review.user as unknown as { name: string } | null)?.name ||
          "Khách hàng MIRA",
        isTest: false,
      },
    ];
  });
  return [...rows, ...samples].slice(0, 3).map((r) => ({
    id: String(r._id),
    name: r.name,
    comment: r.comment,
    rating: r.rating,
    isTest: r.isTest,
    product: { name: r.item.name, slug: catalogProduct(r.item).slug },
  }));
}
