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
  const guardy = "Dây tay đính đá CZ vàng 18K Guardy";
  await Product.updateOne(
    { _id: chain },
    {
      $set: {
        name: guardy,
        category: "Lắc tay",
        material: "Vàng 18K",
        stone: "CZ",
        stock: 7,
        sizes: ["16 cm", "17 cm"],
        sizeStocks: [
          { size: "16 cm", stock: 7 },
          { size: "17 cm", stock: 0 },
        ],
      },
    },
  );
  await ask("Xem giỏ hàng", [a, chain]);
  await Product.updateOne({ _id: a }, { $set: { stock: 3 } });
  const inventory = await ask("Mỗi loại còn bao nhiêu sản phẩm");
  assert.match(inventory.answer, /Nhẫn A: còn 3 sản phẩm/);
  assert.match(inventory.answer, /Guardy: còn 7 sản phẩm/);
  assert.doesNotMatch(inventory.answer, /ngân sách|tiết kiệm|₫/);
  const style = await ask("Mình nên phối đồ thế nào với " + guardy + "?");
  assert.match(style.answer, /Guardy/);
  assert.match(style.answer, /cổ tay/);
  assert.doesNotMatch(style.answer, /ni tay|dây chuyền|quà tặng|ngân sách/);
  const sizes = await ask("Còn size nào?");
  assert.match(sizes.answer, /16 cm/);
  assert.doesNotMatch(sizes.answer, /17 cm/);
  assert.match(
    (await ask("Size 16 còn bao nhiêu chiếc?")).answer,
    /7 sản phẩm/,
  );
  assert.match((await ask("Size 17 còn không?")).answer, /hết cỡ 17/);
  assert.match(
    (await ask("Mỗi mẫu còn bao nhiêu?", [a, chain])).answer,
    /Nhẫn A: còn 3 sản phẩm/,
  );
  console.log("PASS per-product stock, styling, sizes and cart inventory");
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
