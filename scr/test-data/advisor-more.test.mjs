import assert from "node:assert/strict";
import { once } from "node:events";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
process.env.JWT_SECRET = "isolated-more-results-test-secret";
process.env.GEMINI_API_KEY = "";
const mongo = await MongoMemoryServer.create({
  instance: { launchTimeout: 90000 },
});
let server;
try {
  await mongoose.connect(mongo.getUri());
  const { default: app } = await import("../server/dist/app.js");
  const { asksForMore } =
    await import("../server/dist/services/advisor-message.js");
  for (const text of [
    "còn mẫu nào hong",
    "còn mẫu khác không?",
    "con mau nao nua ko",
    "cho t xem thêm vài mẫu",
    "còn mẫu nào khác nữa hông shop ơi",
    "mẫu khác đi",
    "còn nữa khum",
  ])
    assert.ok(asksForMore(text), text);
  for (const text of [
    "hi",
    "còn màu nào hong",
    "còn size nào",
    "mẫu nào ok hơn",
    "không cần thêm mẫu",
  ])
    assert.ok(!asksForMore(text), text);
  const products = Array.from({ length: 15 }, (_, i) => ({
    name: "Nhẫn bạc " + i,
    slug: "ring-" + i,
    category: i === 14 ? "Dây chuyền" : "Nhẫn",
    material: "Bạc 925",
    price: i === 13 ? 5000000 : 500000 + i,
    stock: i === 12 ? 0 : 2,
    visible: i !== 11,
  }));
  await mongoose.connection.db.collection("products").insertMany(products);
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const ask = async (message, conversationId, productSlug) => {
    const r = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/assistant",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          conversationId,
          channel: "chat",
          productSlug,
        }),
      },
    );
    const data = await r.json();
    assert.equal(r.status, 200, JSON.stringify(data));
    return data;
  };
  const specific = await ask("tv cho t sp này", undefined, "ring-13");
  assert.deepEqual(
    specific.products.map((p) => p.slug),
    ["ring-13"],
  );
  const broad = await ask(
    "tui cần tư vấn sp dưới 2tr",
    specific.conversationId,
    "ring-13",
  );
  assert.equal(broad.intent.category, undefined);
  assert.equal(broad.intent.material, undefined);
  assert.equal(broad.products.length, 5);
  assert.ok(broad.products.every((p) => p.price < 2000000));
  assert.ok(broad.products.some((p) => p.category === "Dây chuyền"));
  const general = await ask(
    "tư vấn cách học tiếng Anh",
    broad.conversationId,
    "ring-13",
  );
  assert.equal(general.products.length, 0);
  assert.doesNotMatch(general.answer, /Nhẫn bạc/);
  const start = await ask("tui cần tư vấn sp dưới 2tr", undefined, "ring-13");
  const next = await ask("còn k", start.conversationId, "ring-13");
  assert.equal(next.products.length, 5);
  assert.ok(
    next.products.every(
      (p) => p.price < 2000000 && !start.products.some((x) => x._id === p._id),
    ),
  );
  const picked = await ask("đại đi", start.conversationId, "ring-13");
  assert.equal(picked.products.length, 1);
  assert.ok(next.products.some((p) => p._id === picked.products[0]._id));
  assert.ok(picked.answer.includes(picked.products[0].name));
  assert.deepEqual(picked.missingCriteria, []);
  const afterPick = await ask("còn ko", start.conversationId);
  assert.equal(afterPick.products.length, 2);
  const first = await ask("tìm nhẫn bạc dưới 1 triệu");
  const id = first.conversationId;
  assert.equal(first.products.length, 5);
  assert.equal((await ask("hi", id)).products.length, 0);
  // Simulate an active conversation created before the seenIds field existed.
  await mongoose.connection.db
    .collection("advisorsessions")
    .updateOne({ sessionId: id }, { $unset: { seenIds: 1 } });
  const second = await ask("còn mẫu nào hong", id);
  const third = await ask("con mau khac nua ko", id);
  const all = [...first.products, ...second.products, ...third.products];
  assert.equal(all.length, 11);
  assert.equal(new Set(all.map((p) => p._id)).size, 11);
  assert.ok(
    all.every(
      (p) =>
        p.category === "Nhẫn" &&
        p.price <= 1000000 &&
        p.stock > 0 &&
        p.visible !== false,
    ),
  );
  const end = await ask("xem thêm", id);
  assert.equal(end.products.length, 0);
  assert.match(end.answer, /gửi hết/);
  const detail = await ask("còn mẫu nào hong", undefined, "ring-0");
  assert.equal(detail.products.length, 5);
  assert.ok(
    detail.products.every((p) => p.slug !== "ring-0" && p.category === "Nhẫn"),
  );
  assert.equal((await ask("còn mẫu nào hong")).products.length, 5);
  const catalog = mongoose.connection.db.collection("products");
  await catalog.insertMany(
    Array.from({ length: 8 }, (_, i) => ({
      name: "Charm " + i,
      slug: "charm-" + i,
      category: "Charm",
      material: "Vàng",
      price: i === 7 ? 2000000 : 1500000 + i,
      stock: 1,
    })),
  );
  const other = await ask("vậy sp khác, dưới 2tr thì sao", id, "ring-0");
  const any = await ask("sản phẩm bất kì", id, "ring-0");
  const mixed = [...other.products, ...any.products];
  assert.equal(mixed.length, 8);
  assert.equal(new Set(mixed.map((p) => p._id)).size, 8);
  assert.ok(mixed.every((p) => p.category !== "Nhẫn" && p.price < 2000000));
  assert.equal(other.intent.category, undefined);
  assert.equal(any.intent.material, undefined);
  assert.equal(any.intent.budgetMax, 2000000);
  assert.equal(any.intent.exclusiveMax, true);
  assert.equal(new Set(other.products.map((p) => p.category)).size, 2);
  const exhausted = await ask("xem thêm", id, "ring-0");
  assert.equal(exhausted.intent.category, undefined);
  assert.equal(exhausted.products.length, 0);
  await catalog.updateMany({}, { $set: { visible: false } });
  const ring = { category: "Nhẫn", material: "Bạc", stock: 2, visible: true };
  await catalog.insertMany([
    { ...ring, name: "Nhẫn A", slug: "a", price: 475000 },
    { ...ring, name: "Nhẫn B", slug: "b", price: 1295000 },
    { ...ring, name: "Nhẫn C", slug: "c", price: 690000, stock: 0 },
    {
      ...ring,
      name: "Dây vàng",
      slug: "gold",
      category: "Dây chuyền",
      material: "Vàng 14K",
      price: 19000000,
    },
    {
      ...ring,
      name: "Dây sát trần",
      slug: "ceiling",
      category: "Dây chuyền",
      price: 20000000,
    },
  ]);
  const query = "so sánh các nhẫn bạc dưới 1 triệu giùm t";
  const one = await ask(query, id, "b");
  assert.deepEqual(
    one.products.map((p) => p.slug),
    ["a"],
  );
  assert.match(one.answer, /Chỉ có 1 mẫu/);
  assert.doesNotMatch(one.answer, /Nhẫn B|1.295.000/);
  const chain = await ask(
    "so sánh các sản phẩm dây chuyền dưới 20 triệu đang có tại cửa hàng",
    id,
    "b",
  );
  assert.deepEqual(
    chain.products.map((p) => p.slug),
    ["gold"],
  );
  assert.doesNotMatch(chain.answer, /Nhẫn/);
  const allSilver = "so sánh các nhẫn bạc";
  assert.equal((await ask(allSilver, id)).products.length, 2);
  await catalog.insertOne({
    ...ring,
    name: "Nhẫn D",
    slug: "d",
    price: 890000,
  });
  const added = await ask(allSilver, id);
  assert.equal(added.products.length, 3);
  assert.ok(
    added.products.every(
      (p, i, a) =>
        p.score >= 0 && p.score <= 100 && (!i || a[i - 1].score >= p.score),
    ),
  );
  assert.equal((await ask(query, id)).products.length, 2);
  assert.equal(
    (await ask("so sánh nhẫn bạc dưới 1tr3", id)).products.length,
    3,
  );
  assert.equal(
    (await ask("so sánh nhẫn bạc dưới 475.000đ", id)).products.length,
    0,
  );
  console.log(
    "PASS fresh comparisons, price limits, single result, live additions and ranking",
  );
  console.log(
    "PASS chat follow-up, no duplicates, budget, visibility, stock, exhaustion, product page and fresh chat",
  );
} finally {
  server?.close();
  await mongoose.disconnect();
  await mongo.stop();
}
