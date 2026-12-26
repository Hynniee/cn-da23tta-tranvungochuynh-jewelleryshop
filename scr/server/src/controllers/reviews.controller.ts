import { storage } from "../showcase-storage.js";
import { sampleReviews } from "../services/showcase.service.js";
import type { RequestHandler } from "express";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import {
  catalogProduct,
  productLookup,
} from "../services/product-data.service.js";
import Order from "../models/Order.js";
import Review from "../models/Review.js";
import { AuthRequest } from "../middleware/auth.js";

const slugOf = (req: AuthRequest) => String(req.params.slug);

const purchased = (user: string, product: mongoose.Types.ObjectId) =>
  Order.findOne({
    user,
    "items.product": product,
    status: "completed",
    paymentStatus: { $ne: "REFUNDED" },
  })
    .select("_id")
    .lean();

export const listReviews: RequestHandler = async (req: AuthRequest, res) => {
  const product = await Product.findOne(productLookup(slugOf(req)))
    .select("_id")
    .lean();
  if (!product)
    return res.status(404).json({ message: "Không tìm thấy sản phẩm" });
  const match = { product: product._id, hidden: { $ne: true } };
  const stats = await Review.aggregate([
    { $match: match },
    { $group: { _id: null, total: { $sum: 1 }, average: { $avg: "$rating" } } },
  ]);
  const total = stats[0]?.total || 0;
  const pages = Math.max(1, Math.ceil(total / 10));
  const requestedPage = Number(req.query.page);
  const page = Math.min(
    pages,
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1,
  );
  const [reviews, existing, order, samples] = await Promise.all([
    Review.find(match)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * 10)
      .limit(10)
      .populate("user", "name")
      .lean(),
    req.user
      ? Review.exists({ product: product._id, user: req.user.id })
      : null,
    req.user ? purchased(req.user.id, product._id) : null,
    page === 1 ? sampleReviews(product._id) : [],
  ]);
  // Public responses expose only the review author's name, never user/order identifiers.
  res.set("Cache-Control", "private, no-store").json({
    samples: samples.map(
      ({ _id, name, comment, rating, createdAt, isTest }) => ({
        _id,
        name,
        comment,
        rating,
        createdAt,
        isTest,
      }),
    ),
    reviews: reviews.map((review) => ({
      _id: review._id,
      name:
        (review.user as unknown as { name?: string } | null)?.name ||
        "Khách hàng MIRA",
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
    })),
    total,
    average: stats[0]?.average || 0,
    page,
    pages,
    canReview: !!order && !existing,
    hasReviewed: !!existing,
  });
};

export const createReview: RequestHandler = async (req: AuthRequest, res) => {
  const { rating, comment } = req.body;
  if (
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5 ||
    typeof comment !== "string" ||
    !comment.trim() ||
    comment.trim().length > 2000
  )
    return res.status(400).json({
      message: "Chọn từ 1 đến 5 sao và nhập nội dung từ 1 đến 2.000 ký tự",
    });
  const product = await Product.findOne(productLookup(slugOf(req)))
    .select("_id")
    .lean();
  if (!product)
    return res.status(404).json({ message: "Không tìm thấy sản phẩm" });
  const order = await purchased(req.user!.id, product._id);
  if (!order)
    return res.status(403).json({
      message: "Bạn chỉ được đánh giá sản phẩm trong đơn hàng đã hoàn tất",
    });
  try {
    const review = await Review.create({
      product: product._id,
      user: req.user!.id,
      order: order._id,
      rating,
      comment: comment.trim(),
    });
    return res.status(201).json({ _id: review._id });
  } catch (error) {
    if ((error as { code?: number }).code === 11000)
      return res.status(409).json({ message: "Bạn đã đánh giá sản phẩm này" });
    throw error;
  }
};

export const myReviews: RequestHandler = async (req: AuthRequest, res) => {
  const user = new mongoose.Types.ObjectId(req.user!.id);
  const db = mongoose.connection;
  const [profile, real] = await Promise.all([
    db
      .collection(storage.profiles)
      .findOne(
        { accountId: user, [storage.flag]: true },
        { projection: { _id: 1 } },
      ),
    Review.find({ user })
      .select("product rating comment createdAt hidden")
      .lean(),
  ]);
  const samples = profile
    ? await db
        .collection(storage.reviews)
        .find({ user: profile._id, [storage.flag]: true })
        .toArray()
    : [];
  const rows = [...real, ...samples];
  const products = await Product.find({
    _id: { $in: rows.map((r) => r.product) },
    visible: { $ne: false },
  })
    .select("name slug")
    .lean();
  const byId = new Map(products.map((p) => [String(p._id), catalogProduct(p)]));
  res.set("Cache-Control", "private, no-store").json(
    rows
      .sort((a, b) => Number(b.createdAt) - Number(a.createdAt))
      .map((r) => {
        const p = byId.get(String(r.product));
        return {
          id: String(r._id),
          rating: r.rating,
          comment: r.comment,
          createdAt: r.createdAt,
          hidden: !!r.hidden,
          product: p ? { name: p.name, slug: p.slug } : null,
        };
      }),
  );
};
