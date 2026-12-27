import assert from "node:assert/strict";
import { once } from "node:events";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { test } from "node:test";

process.env.GEMINI_API_KEY = "";
const input = "I want to buy a ring for my best friend for around $500";
test("English shopping with a USD target and a previous Vietnamese conversation", async () => {
  const db = await MongoMemoryServer.create();
  const original = globalThis.fetch;
  let server;
  try {
    await mongoose.connect(db.getUri());
    const { default: app } = await import("../server/dist/app.js");
    const { default: Product } =
      await import("../server/dist/models/Product.js");
    await Product.insertMany(
      [5000000, 12900000, 13000000, 14000000]
        .map((price, i) => ({
          slug: "ring-" + i,
          name: "Nhẫn MIRA " + i,
          category: "Nhẫn",
          material: "Vàng 18K",
          stock: 5,
          price,
        }))
        .concat([
          {
            slug: "chain",
            name: "Dây chuyền bạc",
            category: "Dây chuyền",
            material: "Bạc",
            stock: 4,
            price: 1200000,
          },
        ]),
    );
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    let conversationId;
    async function ask(message) {
      const response = await original(
        "http://127.0.0.1:" + server.address().port + "/api/assistant",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message, channel: "chat", conversationId }),
        },
      );
      const data = await response.json();
      assert.equal(response.status, 200, JSON.stringify(data));
      console.log(
        message,
        data.answer,
        data.intent.category,
        data.intent.recipient,
        data.intent.budgetTarget,
        data.intent.budgetMax,
      );
      conversationId = data.conversationId;
      return data;
    }
    await ask("Tìm dây chuyền bạc dưới 2 triệu");
    process.env.GEMINI_API_KEY = "mock-no-external-requests";
    globalThis.fetch = async (url) => {
      assert.equal(String(url), "https://api.frankfurter.dev/v2/rate/USD/VND");
      return Response.json({
        base: "USD",
        quote: "VND",
        rate: 26000,
        date: "2026-12-25",
      });
    };
    const a = await ask(input);
    assert.equal(a.intent.category, "Nhẫn");
    assert.equal(a.intent.recipient, "Bạn bè");
    assert.equal(a.intent.budgetTarget, 13000000);
    assert.equal(a.intent.budgetMax, undefined);
    assert.equal(a.products[0].priceVND, 13000000);
    assert.ok(a.products.every((p) => p.category === "Nhẫn"));
    assert.match(a.answer, /your friend/);
    const stock = await ask("How many of each are left in stock?");
    assert.match(stock.answer, /5 in stock/);
    assert.equal(stock.products.length, a.products.length);
    const outfit = await ask("How should I style the first one?");
    assert.match(outfit.answer, /cream blazer/);
    const b = await ask("Under $500 please");
    assert.equal(b.intent.budgetMax, 13000000);
    assert.equal(b.intent.budgetTarget, undefined);
    assert.ok(
      b.products.length && b.products.every((p) => p.priceVND < 13000000),
    );
    const c = await ask("Show me silver necklaces under 2 million VND");
    assert.equal(c.products[0].slug, "chain");
    assert.equal(c.intent.budgetMax, 2000000);
    const realNow = Date.now;
    try {
      Date.now = () => realNow() + 3601000;
      globalThis.fetch = async () => new Response(null, { status: 503 });
      const failed = await ask(input);
      assert.match(failed.answer, /budget in VND/);
      assert.equal(failed.intent.category, "Nhẫn");
      assert.equal(failed.intent.budgetMax, undefined);
      assert.equal(failed.products.length, 0);
      const retry = await ask("Around 13 million VND");
      assert.equal(retry.products[0].priceVND, 13000000);
    } finally {
      Date.now = realNow;
    }
  } finally {
    globalThis.fetch = original;
    server?.close();
    await mongoose.disconnect();
    await db.stop();
  }
});
