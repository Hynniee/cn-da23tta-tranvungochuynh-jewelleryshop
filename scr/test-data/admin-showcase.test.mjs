process.env.SHOWCASE_STORAGE_PREFIX = "showcase";
import assert from "node:assert/strict";
import { once } from "node:events";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcryptjs";
process.env.JWT_SECRET = "isolated-showcase-test-secret-for-admin";
let mongo, server;
try {
  mongo = await MongoMemoryServer.create({
    instance: { launchTimeout: 90000 },
  });
  await mongoose.connect(mongo.getUri());
  const { default: app } = await import("../server/dist/app.js");
  const db = mongoose.connection.db;
  const admin = { email: "admin@catalog.invalid", password: "isolated-test" };
  const user = new mongoose.Types.ObjectId(),
    product = new mongoose.Types.ObjectId(),
    createdAt = new Date();
  await db.collection("users").insertMany([
    {
      name: "Admin",
      email: admin.email,
      password: await bcrypt.hash(admin.password, 4),
      role: "admin",
    },
    {
      _id: user,
      name: "A",
      role: "customer",
      showcase: true,
      email: "a@example.invalid",
      showcaseLogin: "an@example.invalid",
      password: await bcrypt.hash("test-user-pass", 4),
    },
  ]);
  await db.collection("products").insertOne({
    _id: product,
    name: "Nhẫn",
    stock: 4,
    price: 120000,
    slug: "test-ring",
  });
  await db.collection("showcase_users").insertMany([
    { _id: "showcase-user-1", accountId: user, showcase: true, name: "A" },
    { _id: "showcase-user-2", showcase: true, name: "B" },
  ]);
  await db.collection("showcase_orders").insertOne({
    customer: { phone: "0001234567", address: "12 Hoa Mai" },
    _id: "catalog-order",
    orderCode: "TEST-123-0",
    user: "showcase-user-1",
    showcase: true,
    status: "completed",
    paymentStatus: "PAID",
    total: 240000,
    createdAt,
    items: [{ product, quantity: 2, price: 120000, name: "Nhẫn" }],
  });
  const id = "showcase-review-" + product;
  await db.collection("showcase_reviews").insertOne({
    _id: id,
    user: "showcase-user-1",
    product,
    showcase: true,
    comment: "Vừa tay",
    rating: 5,
    createdAt,
  });
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port + "/api";
  let token = "";
  async function api(path, body, method = "GET") {
    const r = await fetch(origin + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
    assert.equal(r.status, 200, path + " " + r.status);
    return r.json();
  }
  const login = await api(
    "/auth/login",
    { email: "an@example.invalid", password: "test-user-pass" },
    "POST",
  );
  token = login.token;
  assert.equal(login.user.email, "an@example.invalid");
  const profile = await api("/auth/me");
  assert.equal(profile.email, "an@example.invalid");
  assert.equal(profile.showcaseLogin, undefined);
  assert.equal(profile.showcase, undefined);
  assert.equal((await api("/auth/me/membership")).points, 24);
  assert.equal((await api("/auth/me/reviews")).length, 1);
  token = (await api("/auth/login", admin, "POST")).token;
  const created = await api(
    "/editorial/posts",
    {
      title: "Bài kiểm thử",
      body: "Nội dung gốc",
      cover: "rings",
      published: true,
    },
    "POST",
  );
  const guide = (await api("/editorial/blog")).find((row) => row.topic);
  for (const post of [created, guide]) {
    for (const published of [false, true]) {
      await api(
        "/editorial/posts/" + post._id + "/visibility",
        { published },
        "PATCH",
      );
      const publicRows = await api("/editorial/blog");
      assert.equal(
        publicRows.some((row) => row._id === post._id),
        published,
      );
      const saved = (await api("/editorial/posts")).find(
        (row) => row._id === post._id,
      );
      assert.equal(saved.published, published);
      assert.equal(saved.body, post.body);
      assert.equal(saved.cover, post.cover);
    }
  }
  for (const featured of [true, false]) {
    const saved = await api(
      "/products/admin/feature-all",
      { featured },
      "POST",
    );
    assert.equal(saved.featured, featured);
    assert.equal((await api("/products/admin/all"))[0].featured, featured);
  }
  assert.equal((await api("/analytics")).commerce.revenue, 0);
  const full = (await api("/analytics?includeShowcase=1")).commerce;
  assert.equal(full.revenue, 240000);
  assert.equal(full.customerCount, 2);
  assert.equal(full.totalOrders, 1);
  assert.equal(
    (await api("/analytics/retail?includeShowcase=1&period=7")).current.at(-1)
      .revenue,
    240000,
  );
  const [order] = await api("/orders?includeShowcase=1");
  assert.equal(order.customer.name, "A");
  assert.equal(order.customer.phone, "0001234567");
  assert.equal(order.customer.address, "12 Hoa Mai");
  assert.match(order.orderCode, /^MIRA[A-F0-9]{16}$/);
  assert.equal(
    (await api("/customers/" + user + "?includeShowcase=1")).orders[0]
      .orderCode,
    order.orderCode,
  );
  assert.equal((await api("/orders")).length, 0);
  const customers = await api("/customers?includeShowcase=1");
  assert.equal(customers.total, 2);
  assert.equal(customers.customers.find((c) => c.name === "A").spent, 240000);
  assert.equal(
    (await api("/customers/" + user + "?includeShowcase=1")).orders.length,
    1,
  );
  assert.equal(
    (await api("/customers/showcase-user-2?includeShowcase=1")).customer.name,
    "B",
  );
  assert.equal(
    (await api("/editorial/reviews?includeShowcase=1")).rows[0].user.name,
    "A",
  );
  for (const hidden of [true, false]) {
    await api("/editorial/reviews/" + id, { hidden }, "PATCH");
    assert.equal(
      (await api("/products/home-highlights")).reviews.length,
      hidden ? 0 : 1,
    );
    assert.equal(
      (await api("/products/test-ring/reviews")).samples.length,
      hidden ? 0 : 1,
    );
  }
  console.log(
    "PASS: admin totals, filters, customer identity, order history and review visibility",
  );
} finally {
  server?.closeAllConnections();
  server?.close();
  await mongoose.disconnect();
  await mongo?.stop();
}
