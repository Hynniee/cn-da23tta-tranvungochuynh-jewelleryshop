import assert from "node:assert/strict";
import { once } from "node:events";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

process.env.GEMINI_API_KEY = "";
const mongo = await MongoMemoryServer.create();
let server;
try {
  await mongoose.connect(mongo.getUri());
  const { default: app } = await import("../server/dist/app.js");
  const { default: Product } = await import("../server/dist/models/Product.js");
  const { default: Session } =
    await import("../server/dist/models/AdvisorSession.js");
  const products = await Product.insertMany(
    ["Nhẫn A", "Nhẫn B", "Nhẫn ẩn", "Nhẫn bạc", "Dây chuyền"].map(
      (name, i) => ({
        name,
        slug: "qa-" + i,
        category: i === 4 ? "Dây chuyền" : "Nhẫn",
        material: i === 3 ? "Bạc" : "Vàng 18K",
        visible: i !== 2,
        price: (i + 1) * 1000000,
        stock: 5,
      }),
    ),
  );
  const [a, b, hidden, silver, chain] = products.map((p) => String(p._id));
  const session = await Session.create({
    sessionId: crypto.randomUUID(),
    expiresAt: new Date(Date.now() + 60000),
    turns: [
      { role: "user", text: "So sánh giúp mình mấy mẫu nhẫn vàng" },
      { role: "assistant", text: "Bạn muốn so sánh mẫu nào?" },
    ],
  });
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  async function ask(message, cartProductIds) {
    const r = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/assistant",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          cartProductIds,
          channel: "chat",
          conversationId: session.sessionId,
        }),
      },
    );
    const data = await r.json();
    assert.equal(r.status, 200, data.message);
    return data;
  }
  const reply = await ask("trong giỏ hàng á", [
    b,
    a,
    a,
    hidden,
    silver,
    chain,
    "invalid",
  ]);
  assert.deepEqual(
    reply.products.map((p) => p._id),
    [b, a],
  );
  assert.match(reply.answer, /Nhẫn A/);
  assert.match(reply.answer, /Nhẫn B/);
  assert.match(reply.answer, /1\.000\.000/);
  assert.equal(reply.cartContext, true);
  assert.deepEqual(
    (await ask("Xem giỏ hàng", [chain])).products.map((p) => p._id),
    [chain],
  );
  assert.match((await ask("Trong giỏ", [hidden])).answer, /chưa tìm thấy/);
  assert.match((await ask("Giỏ hàng", [])).answer, /đang trống/);
  assert.equal((await ask("hi", undefined)).cartContext, undefined);
  console.log(
    "PASS: cart comparison, filtering, refresh, hidden items, empty cart and unrelated chat",
  );
} finally {
  server?.close();
  await mongoose.disconnect();
  await mongo.stop();
}
