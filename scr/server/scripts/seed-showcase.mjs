import { storage } from "../dist/showcase-storage.js";
import { showcaseDelivery } from "./showcase-delivery.mjs";
import { showcaseOrderCode } from "../dist/services/admin-showcase.js";
import mongoose from "mongoose";
import dns from "node:dns";
import dotenv from "dotenv";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { catalogProduct } from "../dist/services/product-data.service.js";
import { inventoryInput } from "../dist/services/inventory.service.js";
dotenv.config({ path: "scr/server/.env", quiet: true });
if (process.env.MONGO_DNS_SERVERS)
  dns.promises.setServers(
    process.env.MONGO_DNS_SERVERS.split(",").map((s) => s.trim()),
  );
const names = [
  "Minh Anh",
  "Thảo Vy",
  "Hoàng Nam",
  "Khánh Linh",
  "Bảo Ngọc",
  "Hải Đăng",
  "Ngọc Ánh",
  "Tuấn Kiệt",
  "Mai Phương",
  "Trúc Quỳnh",
  "Quang Minh",
  "Thanh Hà",
  "Nhật Hạ",
  "Đức Huy",
  "Thu Trang",
  "Phương Nhi",
  "Hà My",
  "Thanh Tùng",
  "An Nhiên",
  "Gia Hân",
  "Đình Khang",
  "Thùy Dương",
  "Ngọc Diệp",
  "Hồng Nhung",
];
const comments = [
  [
    "Nhẫn",
    "Mình đo tay theo bảng rồi chọn ni 12. Đeo vừa, phần mặt nhẫn nhìn gọn hơn mình hình dung.",
  ],
  [
    "Bông tai",
    "Mình thích nhất là lúc vén tóc lên, đôi này nổi bật vừa đủ. Mong shop thêm ảnh đeo nghiêng để dễ hình dung kích thước.",
  ],
  [
    "Dây chuyền",
    "Mình chọn chiều dài 45 cm để tặng chị gái. Dây nằm vừa dưới xương quai xanh, rất hợp với áo cổ tròn.",
  ],
  [
    "Lắc tay",
    "Mình hay đeo cùng đồng hồ nên chọn mẫu này cho tay còn lại. Lắc lên tay nhẹ và dễ phối.",
  ],
  [
    "Nhẫn cưới",
    "Hai đứa mình thích thiết kế đơn giản để đeo hằng ngày. Bảng đo cỡ giúp tụi mình chọn nhanh hơn.",
  ],
  [
    "Mặt dây chuyền",
    "Mình phối với sợi dây mảnh có sẵn ở nhà. Mặt hơi nhỏ so với tưởng tượng nhưng lên cổ khá xinh.",
  ],
  [
    "Vòng tay",
    "Mình mua làm quà sinh nhật cho mẹ. Mẹ thích vì đeo đi làm hay đi tiệc đều hợp.",
  ],
  [
    "Bông tai",
    "Mình chọn đôi này để đi tiệc, phối với váy đen và búi tóc thấp. Nhìn sáng mặt mà không cần thêm vòng cổ.",
  ],
  [
    "Nhẫn",
    "Mình thích đeo riêng chiếc này ở ngón giữa hơn là phối nhiều nhẫn. Mong shop có thêm hình trên tay thật.",
  ],
  [
    "Mặt dây chuyền",
    "Mình thích phần mặt nhất khi đi cùng dây trơn. Mẫu này nhìn rõ nét hơn khi mặc áo tối màu.",
  ],
  [
    "Lắc tay",
    "Cổ tay mình nhỏ nên hơi lo lúc chọn cỡ. Đo lại theo hướng dẫn thì đeo vừa, không bị trượt xuống bàn tay.",
  ],
  [
    "Dây chuyền",
    "Mình chọn mẫu này cho dịp kỷ niệm. Phần dây lên cổ trông thanh, hộp quà cũng vừa ý.",
  ],
];
function inventory(p) {
  const ring = p.category.startsWith("Nhẫn");
  const max =
    p.category === "Nhẫn cưới"
      ? 22
      : p.price >= 30000000
        ? 4
        : p.price >= 15000000
          ? 8
          : p.price >= 8000000
            ? 12
            : 18;
  const stock = randomInt(Math.ceil(max * 0.45), max + 1);
  if (!p.sizes.length) return { stock, sizeStocks: [] };
  const rows = p.sizes.map((size) => ({ size, stock: 0 }));
  const pool = rows.flatMap((r, i) =>
    Array(
      ring
        ? [1, 1, 2, 4, 6, 8, 9, 9, 8, 6, 5, 4, 3, 2, 1][i] || 1
        : [2, 5, 7, 4, 2][i] || 1,
    ).fill(r),
  );
  for (let i = 0; i < stock; i++) {
    const eligible = pool.filter(
      (r) => r.stock < Math.ceil(stock / rows.length) + 2,
    );
    eligible[randomInt(eligible.length)].stock++;
  }
  return inventoryInput({
    category: p.category,
    sizes: p.sizes,
    sizeStocks: rows,
  });
}
try {
  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 15000,
  });
  const db = mongoose.connection.db;
  assert.equal(db.databaseName, "mira_jewelry");
  const products = db.collection("products");
  const raw = await products
    .find({ visible: { $ne: false } })
    .sort({ _id: 1 })
    .toArray();
  assert.equal(raw.length, 200);
  const catalog = raw.map(catalogProduct);
  const changes = [];
  for (const [i, p] of catalog.entries()) {
    if (p.stock !== 0 || p.sizeStocks.some((s) => s.stock > 0)) continue;
    const { stock, sizeStocks } = inventory(p);
    const before = raw[i];
    changes.push({
      id: p._id,
      before: { stock: before.stock, sizeStocks: before.sizeStocks },
      after: { stock, sizeStocks },
    });
  }
  const chosen = comments.map(
    ([c], i) => catalog.filter((p) => p.category === c)[i < 7 ? 0 : 1],
  );
  assert(chosen.every(Boolean));
  if (!process.argv.includes("--apply")) {
    console.log("Preview", changes.length, names.length, chosen.length);
  } else {
    if (changes.length) {
      await fs.mkdir(".local-data", { recursive: true });
      const backup = ".local-data/stock-200-" + Date.now() + ".json";
      await fs.writeFile(backup, JSON.stringify(changes, null, 2), {
        flag: "wx",
      });
      console.log("Backup", backup);
      const result = await products.bulkWrite(
        changes.map(({ id, before, after }) => ({
          updateOne: {
            filter: {
              _id: id,
              visible: { $ne: false },
              stock: 0,
              sizeStocks: before.sizeStocks ?? { $exists: false },
            },
            update: { $set: after },
          },
        })),
      );
      console.log("Stock", result.modifiedCount);
      assert.equal(result.modifiedCount, changes.length);
    }
    const stamp = new Date();
    const customers = names.map((name, i) => ({
      _id: "showcase-user-" + i,
      name,
      email:
        name
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replaceAll("đ", "d")
          .replace(/[^a-z0-9]/g, "") + "@gmail.com",
      role: "customer",
      [storage.flag]: true,
      createdAt: new Date(+stamp - 100 * 86400000),
    }));
    const orders = [],
      reviews = [];
    for (const [i, p] of chosen.entries()) {
      const count = [16, 14, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2][i];
      for (let j = 0; j < count; j++) {
        const user = customers[(i * 5 + j) % customers.length];
        const quantity = j === 2 && i % 3 === 1 ? 2 : 1;
        const createdAt = new Date(+stamp - (i + j * 3 + 2) * 86400000);
        const order = {
          _id: "showcase-order-" + p._id + "-" + j,
          user: user._id,
          customer: showcaseDelivery(user._id),
          [storage.flag]: true,
          orderCode: showcaseOrderCode("showcase-order-" + p._id + "-" + j),
          status: "completed",
          paymentStatus: "PAID",
          createdAt,
          items: [
            {
              product: p._id,
              name: p.name,
              quantity,
              price: p.price,
              size: p.sizes[Math.floor(p.sizes.length / 2)] || "",
            },
          ],
          total: p.price * quantity,
        };
        orders.push(order);
        if (!j)
          reviews.push({
            _id: "showcase-review-" + p._id,
            product: p._id,
            user: user._id,
            order: order._id,
            comment: comments[i][1],
            rating: [1, 5, 8].includes(i) ? 4 : 5,
            [storage.flag]: true,
            createdAt: new Date(+createdAt + 86400000),
          });
      }
    }
    for (const [name, docs] of [
      [storage.profiles, customers],
      [storage.orders, orders],
      [storage.reviews, reviews],
    ]) {
      const result = await db.collection(name).bulkWrite(
        docs.map((doc) => ({
          updateOne: {
            filter: { _id: doc._id },
            update: { $setOnInsert: doc },
            upsert: true,
          },
        })),
      );
      console.log(name, result.upsertedCount, result.matchedCount);
    }
    const checked = await products.find({ visible: { $ne: false } }).toArray();
    assert(
      checked.every(
        (p) =>
          p.stock > 0 &&
          (!p.sizeStocks?.length ||
            p.sizeStocks.reduce((sum, r) => sum + r.stock, 0) === p.stock),
      ),
    );
    console.log(
      "Verified",
      checked.length,
      checked.reduce((n, p) => n + p.stock, 0),
    );
  }
} finally {
  await mongoose.disconnect();
}
