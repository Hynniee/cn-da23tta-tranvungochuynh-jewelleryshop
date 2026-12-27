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
  const { understatedGift } =
    await import("../server/dist/services/advisor-followup.js");
  const note = understatedGift(
    [
      { name: "Lắc tay vòng xoắn bạc Ý", category: "Lắc tay" },
      { name: "Bông tai Bạc đính đá hình ngôi sao", category: "Bông tai" },
    ],
    "ban nu kieu nhe nhang thanh lich a",
  );
  assert.match(note, /Lắc tay vòng xoắn bạc Ý/);
  assert.match(note, /Bông tai Bạc đính đá hình ngôi sao/);
  const linkSession = await ask("tìm nhẫn bạc dưới 1 triệu");
  const pair = await ask(
    "chọn giúp mình 2 mẫu để tặng bạn nữ",
    linkSession.conversationId,
  );
  assert.equal(pair.products.length, 2);
  const refined = await ask(
    "bạn nữ kiểu nhẹ nhàng, thanh lịch á",
    linkSession.conversationId,
  );
  assert.deepEqual(
    refined.products.map((p) => p._id),
    pair.products.map((p) => p._id),
  );
  assert.doesNotMatch(refined.answer, /tìm thêm/);
  const next = await ask("xem thêm", linkSession.conversationId);
  assert.ok(
    next.products.length &&
      next.products.every(
        (p) => !linkSession.products.some((x) => x._id === p._id),
      ),
  );
  const chosen = next.products[2];
  const sessions = mongoose.connection.db.collection("advisorsessions");
  const { compareResults, resultSummary } =
    await import("../server/dist/services/advisor-followup.js");
  const bracelets = [
    { name: "Lắc tay Vàng 10K", slug: "plain", price: 4410000, stone: "Không gắn đá" },
    { name: "Lắc đính đá CZ", slug: "cz", price: 25300000, salePrice: 16445000, stone: "Đá CZ" },
  ].map(p => ({ ...p, category: "Lắc tay", material: "Vàng 10K", visible: true, stock: 3 }));
  const { insertedIds } = await mongoose.connection.db.collection("products").insertMany(bracelets);
  const summaries = bracelets.map((p, i) => ({
    ...resultSummary(p), id: String(insertedIds[i]),
  }));
  assert.match(compareResults(summaries, "so sánh đi", { occasion: "Dự tiệc" }), /mình chọn Lắc đính đá CZ/);
  assert.match(compareResults([summaries[0], { ...summaries[1], priceVND: 4410000 }], "so sánh"), /cùng giá/);
  const comparison = await ask("chào bạn");
  await sessions.updateOne({ sessionId: comparison.conversationId }, {
    $set: { lastTopic: "catalog", lastResults: summaries.map(p => ({ ...p, priceVND: 1 })) },
  });
  const compared = await ask("so sánh đi", comparison.conversationId);
  assert.deepEqual(compared.products.map(p => p.slug), ["plain", "cz"]);
  assert.match(compared.answer, /12\.035\.000/);
  assert.match(compared.answer, /16\.445\.000/);
  assert.match(compared.answer, /đồng hồ/);
  await sessions.updateOne(
    { sessionId: linkSession.conversationId },
    {
      $set: { lastTopic: "chat" },
      $push: {
        turns: {
          role: "assistant",
          text: "Mình vote cho **" + chosen.name + "** nhé.",
        },
      },
    },
  );
  const where = await ask("đâu", linkSession.conversationId, "ring-13");
  assert.deepEqual(
    where.products.map((p) => p.slug),
    [chosen.slug],
  );
  const numbered = await ask("gửi link mẫu số 2", linkSession.conversationId);
  assert.deepEqual(
    numbered.products.map((p) => p.slug),
    [next.products[1].slug],
  );
  const repeat = await ask("link đâu", linkSession.conversationId);
  assert.deepEqual(
    repeat.products.map((p) => p.slug),
    [next.products[1].slug],
  );
  console.log(
    "PASS product links from previous answers, ordinal requests and repeated requests",
  );
} finally {
  server?.close();
  await mongoose.disconnect();
  await mongo.stop();
}
