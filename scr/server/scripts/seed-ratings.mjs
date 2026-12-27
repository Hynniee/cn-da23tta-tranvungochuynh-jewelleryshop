import { createHash } from "node:crypto";
import mongoose from "mongoose";
import dns from "node:dns";
import dotenv from "dotenv";
import assert from "node:assert/strict";
import { storage as s } from "../dist/showcase-storage.js";
import { showcaseOrderCode } from "../dist/services/admin-showcase.js";
import { catalogProduct } from "../dist/services/product-data.service.js";
import { showcaseDelivery } from "./showcase-delivery.mjs";

dotenv.config({ path: new URL("../.env", import.meta.url), quiet: true });
if (process.env.MONGO_DNS_SERVERS)
  dns.promises.setServers(
    process.env.MONGO_DNS_SERVERS.split(",").map((x) => x.trim()),
  );
try {
  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 15000,
  });
  const db = mongoose.connection.db;
  assert.equal(db.databaseName, "mira_jewelry");
  const accounts = await db
    .collection("users")
    .distinct("_id", { [s.flag]: true, role: "customer" });
  const users = await db
    .collection(s.profiles)
    .find({ [s.flag]: true, accountId: { $in: accounts } })
    .sort({ _id: 1 })
    .toArray();
  assert(users.length >= 3, "Cần tài khoản demo đã liên kết");
  const batch = "rating-2026-12";
  const prior = await db
    .collection(s.reviews)
    .distinct("product", { [s.flag]: true, batch: { $ne: batch } });
  const real = await db.collection("reviews").distinct("product");
  const products = await db
    .collection("products")
    .find({ visible: { $ne: false }, _id: { $nin: [...prior, ...real] } })
    .sort({ _id: 1 })
    .toArray();
  const comments = [
    "Kiểu dáng gọn, mình đeo đi làm cả ngày vẫn thấy thoải mái.",
    "Màu lên nhẹ hơn mình nghĩ một chút. Hộp đựng rất chắc chắn.",
    "Mình mua làm quà, người nhận thích nhất phần hoàn thiện ở các cạnh.",
    "Thiết kế dễ phối với áo sơ mi. Mình muốn xem thêm ảnh chụp cận cảnh.",
    "Đeo riêng rất xinh, nhất là dưới ánh sáng tự nhiên.",
    "Mẫu này hợp với đồ tối màu. Mình mong có thêm lựa chọn màu kim loại.",
    "Mình đã thử phối cùng món trang sức cũ ở nhà, hai món rất hợp nhau.",
    "Nhìn trực tiếp nhỏ hơn mình hình dung, nhưng khá vừa với phong cách hằng ngày.",
  ];
  const orders = [],
    reviews = [],
    counts = new Map();
  for (const raw of products) {
    const p = catalogProduct(raw);
    const index = counts.get(p.category) || 0;
    if (index >= 2) continue;
    counts.set(p.category, index + 1);
    const i = orders.length / 2;
    for (let j = 0; j < 2; j++) {
      const user = users[(i * 2 + j) % users.length];
      const id = batch + "-" + p._id + "-" + j;
      const createdAt = new Date(Date.now() - (i + 3 + j) * 86400000);
      const price = p.salePrice ?? p.price,
        quantity = j === 1 && i % 5 === 0 ? 2 : 1;
      orders.push({
        _id: id,
        batch,
        user: user._id,
        customer: showcaseDelivery(user._id),
        [s.flag]: true,
        orderCode: showcaseOrderCode(id),
        status: "completed",
        paymentStatus: "PAID",
        createdAt,
        items: [
          {
            product: p._id,
            name: p.name,
            price,
            quantity,
            size: p.sizes[Math.floor(p.sizes.length / 2)] || "",
          },
        ],
        total: price * quantity,
      });
      const rating = j === 0 || i % 3 === 0 ? 5 : 4;
      reviews.push({
        _id: "showcase-review-" + createHash("sha256").update(id).digest("hex").slice(0,24),
        batch,
        user: user._id,
        order: id,
        product: p._id,
        rating,
        comment: comments[((i + j) % 4) * 2 + (rating === 4 ? 1 : 0)],
        [s.flag]: true,
        createdAt: new Date(+createdAt + 86400000),
      });
    }
  }
  console.log({
    accounts: users.length,
    products: orders.length / 2,
    orders: orders.length,
    reviews: reviews.length,
  });
  if (process.argv.includes("--apply")) {
    await mongoose.connection.transaction(async (session) => {
      for (const [name, rows] of [
        [s.orders, orders],
        [s.reviews, reviews],
      ]) {
        const result = await db.collection(name).bulkWrite(
          rows.map((doc) => ({
            updateOne: {
              filter: { _id: doc._id, batch, [s.flag]: true, user: doc.user },
              update: { $setOnInsert: doc },
              upsert: true,
            },
          })),
          { session },
        );
        console.log(name, result.upsertedCount);
      }
    });
  }
} finally {
  await mongoose.disconnect();
}
