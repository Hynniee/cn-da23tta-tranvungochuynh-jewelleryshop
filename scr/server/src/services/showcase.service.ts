import { storage } from "../showcase-storage.js";
import mongoose from "mongoose";
import Order from "../models/Order.js";
import Review from "../models/Review.js";
import { catalogProduct } from "./product-data.service.js";

// Showcase data lives outside the operational order, account and review collections.
export async function salesRanking(product?: mongoose.Types.ObjectId) {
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
      $match: {
        "items.product": product ?? { $ne: null },
        "items.quantity": { $gt: 0 },
      },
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
    { $sort: { quantity: -1, _id: 1 } },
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

export async function ratingStats(product?: mongoose.Types.ObjectId) {
  const match = { hidden: { $ne: true }, ...(product ? { product } : {}) };
  return Review.aggregate([
    { $match: match },
    { $project: { product: 1, rating: 1, sample: { $literal: 0 } } },
    {
      $unionWith: {
        coll: storage.reviews,
        pipeline: [
          { $match: { ...match, [storage.flag]: true } },
          { $project: { product: 1, rating: 1, sample: { $literal: 1 } } },
        ],
      },
    },
    {
      $group: {
        _id: "$product",
        average: { $avg: "$rating" },
        total: { $sum: 1 },
        samples: { $sum: "$sample" },
      },
    },
  ]);
}

export async function storefrontStats(product?: mongoose.Types.ObjectId) {
  const [sales, ratings] = await Promise.all([
    salesRanking(product),
    ratingStats(product),
  ]);
  const byProduct = new Map(sales.map((row) => [row.product, row]));
  const byRating = new Map(ratings.map((row) => [String(row._id), row]));
  return (item: { _id: mongoose.Types.ObjectId; rating?: number | null }) => {
    const id = String(item._id);
    const sale = byProduct.get(id);
    const reviews = byRating.get(id);
    return {
      sold: sale?.quantity ?? 0,
      rating: reviews?.average ?? item.rating ?? 0,
      reviewCount: reviews?.total ?? 0,
      hasDemoStats: !!(sale?.showcaseOrders || reviews?.samples),
    };
  };
}
