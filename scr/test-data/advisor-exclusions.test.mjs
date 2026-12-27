import assert from "node:assert/strict";
import { once } from "node:events";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
process.env.JWT_SECRET = "isolated-exclusion-test-secret";
process.env.GEMINI_API_KEY = "";
const mongo = await MongoMemoryServer.create({
  instance: { launchTimeout: 90000 },
});
let server;
try {
  await mongoose.connect(mongo.getUri());
  const { default: app } = await import("../server/dist/app.js");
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

  const catalog = mongoose.connection.db.collection("products");
  const ring = { category: "Nhẫn", visible: true, stock: 3, price: 475000 };
  await catalog.insertMany([
    { ...ring, name: "Nhẫn bạc", material: "Bạc", slug: "silver" },
    { ...ring, name: "Nhẫn bạc Ý", material: "Bạc 925", slug: "925" },
    { ...ring, name: "Nhẫn phối", material: "Vàng 10K / Bạc", slug: "mixed" },
    { ...ring, name: "Nhẫn vàng", material: "Vàng 10K", slug: "gold", price: 500000 },
  ]);
  const request = "Tìm nhẫn dưới 500k, không phải bạc.";
  const broad = await ask("Tìm trang sức dưới 500k, không phải bạc.");
  assert.deepEqual(broad.products, []);
  const raised = await ask("vậy 5tr", broad.conversationId);
  assert.equal(raised.intent.excludeMaterial, "Bạc");
  assert.equal(raised.intent.budgetMax, 5000000);
  assert.equal(raised.intent.category, undefined);
  assert.deepEqual(raised.products, []);
  assert.match(raised.answer, /5\.000\.000.*bạc.*nhẫn.*dây chuyền/i);
  const type = await ask("nhẫn", broad.conversationId);
  assert.equal(type.askingGender, true);
  assert.equal(type.intent.budgetMax, 5000000);
  const options = await ask("cả hai", broad.conversationId);
  assert.deepEqual(options.products.map(p => p.slug), ["gold"]);
  await catalog.updateOne({ slug: "gold" }, { $set: { price: 5785000, gender: "Nữ" } });
  const women = await ask("Tìm nhẫn nữ dưới 5tr không phải bạc");
  assert.deepEqual(women.products, []);
  const other = await ask("chất liệu khác, 5tr", women.conversationId);
  assert.deepEqual(other.products, []);
  assert.equal(other.intent.excludeMaterial, "Bạc");
  assert.match(other.answer, /chất liệu khác.*nhẫn nữ.*Vàng 10K.*5\.785\.000.*785\.000/);
  assert.notEqual(other.answer, women.answer);
  await catalog.updateOne({ slug: "gold" }, { $set: { price: 500000 } });
  const firstBudget = await ask("ngân sách 5 triệu");
  assert.deepEqual(firstBudget.products, []);
  assert.match(firstBudget.answer, /loại trang sức/);
  const none = await ask(request);
  assert.equal(none.intent.material, undefined);
  assert.equal(none.intent.excludeMaterial, "Bạc");
  assert.equal(none.intent.exclusiveMax, true);
  assert.deepEqual(none.products, []);
  assert.match(none.answer, /không có.*nhẫn.*500.000.*bạc/i);
  const silver = await ask("tìm nhẫn bạc dưới 500k");
  assert.equal(silver.products.length, 3);
  const corrected = await ask("không lấy bạc", silver.conversationId);
  assert.equal(corrected.intent.category, "Nhẫn");
  assert.equal(corrected.intent.budgetMax, 500000);
  assert.deepEqual(corrected.products, []);
  await catalog.updateOne({ slug: "gold" }, { $set: { price: 490000 } });
  for (const message of [request, "tim nhan duoi 500k ko phai bac", "tìm nhẫn dưới 500k trừ bạc"]) {
    const found = await ask(message);
    assert.deepEqual(found.products.map(p => p.slug), ["gold"], message);
  }
  const reset = await ask("tìm nhẫn bạc dưới 500k", none.conversationId);
  assert.equal(reset.intent.excludeMaterial, undefined);
  assert.equal(reset.products.length, 3);
  console.log("PASS material exclusion, strict budget and follow-up correction");
} finally {
  server?.close();
  await mongoose.disconnect();
  await mongo.stop();
}
