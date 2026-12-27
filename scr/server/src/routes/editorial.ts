import { Cover } from "./uploads.js";
import { guides } from "../data/journal.js";
import { storage } from "../showcase-storage.js";
import { Router } from "express";
import mongoose from "mongoose";
import Review from "../models/Review.js";
import { auth, admin } from "../middleware/auth.js";
import {
  requireDatabase,
  requireWritableDatabase,
} from "../middleware/database.js";
const Post = mongoose.model(
  "BlogPost",
  new mongoose.Schema(
    {
      title: { type: String, required: true, maxlength: 150 },
      body: { type: String, required: true, maxlength: 20000 },
      published: Boolean,
      guideId: { type: String, unique: true, sparse: true },
      cover: { type: String, default: "atelier" },
    },
    { timestamps: true },
  ),
);
const Banner = mongoose.model(
  "StorefrontBanner",
  new mongoose.Schema(
    {
      _id: String,
      title: String,
      accent: String,
      description: String,
      image: String,
      destination: String,
    },
    { timestamps: true },
  ),
);
const router = Router();
router.use(requireDatabase);
async function journalPosts(publicOnly = false) {
  const rows = await Post.find().sort({ updatedAt: -1 }).lean();
  const original = guides.map((guide) => {
    const override = rows.find((row) => row.guideId === guide._id);
    return { ...guide, published: true, ...override, _id: guide._id };
  });
  return [...rows.filter((row) => !row.guideId), ...original].filter(
    (row) => !publicOnly || row.published,
  );
}
router.get("/blog", async (_, res) => res.json(await journalPosts(true)));
router.get("/banner", async (_, res) =>
  res.json((await Banner.findById("home").lean()) || {}),
);
router.use(auth, admin);
router.put("/banner", requireWritableDatabase, async (req, res) => {
  const { title, accent, description, image, destination } = req.body;
  if (
    ![title, accent, description].every(
      (v) => typeof v === "string" && v.trim(),
    ) ||
    title.length > 26 ||
    accent.length > 26 ||
    description.length > 140 ||
    typeof image !== "string" ||
    !(
      image === "/editorial/hero.jpg" ||
      /^\/api\/uploads\/products\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(image)
    ) ||
    ![
      "/products",
      "/shop?promotion=active",
      "/shop?collection=cuoi",
      "/shop?collection=vang",
      "/shop?collection=bac",
    ].includes(destination)
  )
    return res
      .status(400)
      .json({ message: "Vui lòng kiểm tra tiêu đề, ảnh và đường dẫn." });
  res.json(
    await Banner.findByIdAndUpdate(
      "home",
      {
        $set: {
          title: title.trim(),
          accent: accent.trim(),
          description: description.trim(),
          image,
          destination,
        },
      },
      { upsert: true, new: true },
    ),
  );
});
router.get("/posts", async (_, res) => res.json(await journalPosts()));
router.patch(
  "/posts/:id/visibility",
  requireWritableDatabase,
  async (req, res) => {
    const { published } = req.body ?? {};
    if (typeof published !== "boolean")
      return res
        .status(400)
        .json({ message: "Trạng thái bài viết không hợp lệ" });
    const id = req.params.id;
    const guide = guides.find((g) => g._id === id);
    if (guide) {
      await Post.updateOne(
        { guideId: id },
        {
          $set: { published },
          $setOnInsert: {
            title: guide.title,
            body: guide.body,
            cover: guide.cover,
          },
        },
        { upsert: true },
      );
    } else {
      if (!mongoose.isObjectIdOrHexString(id)) return res.sendStatus(400);
      const result = await Post.updateOne({ _id: id }, { $set: { published } });
      if (!result.matchedCount)
        return res.status(404).json({ message: "Không tìm thấy bài viết" });
    }
    res.json({ _id: id, published });
  },
);
router.post("/posts", requireWritableDatabase, async (req, res) => {
  const { _id, title, body, published } = req.body;
  const guide = guides.find((g) => g._id === _id);
  if (
    typeof title !== "string" ||
    typeof body !== "string" ||
    !title.trim() ||
    !body.trim() ||
    title.length > 150 ||
    body.length > 20000 ||
    typeof published !== "boolean" ||
    (_id && !guide && !mongoose.isObjectIdOrHexString(_id))
  )
    return res
      .status(400)
      .json({ message: "Kiểm tra tiêu đề và nội dung bài viết" });
  const custom =
    typeof req.body.cover === "string" &&
    /^\/api\/uploads\/covers\/[0-9a-f]{24}$/.test(req.body.cover);
  if (custom && !(await Cover.exists({ _id: req.body.cover.split("/").pop() })))
    return res.status(400).json({ message: "Không tìm thấy ảnh bìa." });
  const cover =
    custom ||
    guides.some((g) => g.cover === req.body.cover) ||
    ["atelier", "rings", "necklaces", "earrings", "bracelets", "hero"].includes(
      req.body.cover,
    )
      ? req.body.cover
      : "atelier";
  const data = { cover, title: title.trim(), body: body.trim(), published };
  if (guide) {
    await Post.updateOne(
      { guideId: guide._id },
      { $set: data },
      { upsert: true },
    );
    return res.json({ ...guide, ...data });
  }
  const post = _id
    ? await Post.findByIdAndUpdate(_id, data, { new: true })
    : await Post.create(data);
  if (!post) return res.sendStatus(404);
  res.json(post);
});
router.get("/reviews", async (req, res) => {
  const page = Math.max(
    1,
    Math.min(100000, Number.parseInt(String(req.query.page)) || 1),
  );
  const pageSize = 10;
  const query = Review.aggregate();
  if (req.query.includeShowcase === "1")
    query.append({
      $unionWith: {
        coll: storage.reviews,
        pipeline: [
          { $match: { [storage.flag]: true } },
          {
            $lookup: {
              from: storage.profiles,
              localField: "user",
              foreignField: "_id",
              as: "profiles",
            },
          },
          { $set: { profile: { $first: "$profiles" } } },
          { $set: { user: { $ifNull: ["$profile.accountId", "$user"] } } },
        ],
      },
    });
  const [result] = await query.facet({
    count: [{ $count: "total" }],
    rows: [
      { $sort: { createdAt: -1, _id: -1 } },
      { $skip: (page - 1) * pageSize },
      { $limit: pageSize },
      {
        $lookup: {
          from: "products",
          localField: "product",
          foreignField: "_id",
          as: "products",
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "user",
          foreignField: "_id",
          as: "authors",
        },
      },
      {
        $project: {
          comment: 1,
          rating: 1,
          createdAt: 1,
          hidden: 1,
          isTest: "$" + storage.flag,
          product: { name: { $first: "$products.name" } },
          user: {
            name: { $ifNull: [{ $first: "$authors.name" }, "$profile.name"] },
          },
        },
      },
    ],
  });
  const total = result.count[0]?.total || 0;
  const pages = Math.ceil(total / pageSize);
  res.json({ rows: result.rows, total, pages, more: page < pages });
});
router.patch("/reviews/:id", requireWritableDatabase, async (req, res) => {
  if (
    typeof req.body.hidden === "boolean" &&
    typeof req.params.id === "string" &&
    /^showcase-review-[a-f0-9]{24}$/i.test(req.params.id)
  ) {
    const result = await mongoose.connection
      .collection<{ _id: string; hidden?: boolean }>(storage.reviews)
      .updateOne(
        { _id: req.params.id, [storage.flag]: true },
        { $set: { hidden: req.body.hidden } },
      );
    if (!result.matchedCount) return res.sendStatus(404);
    return res.json({ _id: req.params.id, hidden: req.body.hidden });
  }
  if (
    typeof req.body.hidden !== "boolean" ||
    !mongoose.isObjectIdOrHexString(req.params.id)
  )
    return res.sendStatus(400);
  const result = await Review.findByIdAndUpdate(
    req.params.id,
    { hidden: req.body.hidden },
    { new: true },
  );
  if (!result) return res.sendStatus(404);
  res.json(result);
});
export default router;
