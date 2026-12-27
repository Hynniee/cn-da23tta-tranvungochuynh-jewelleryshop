import assert from "node:assert/strict";
import { test } from "node:test";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
process.env.GEMINI_API_KEY = "";
process.env.JWT_SECRET = "temporary-test-only-assistant-catalog";
process.env.MONGO_URI = "";
const catalog = JSON.parse(
  readFileSync(new URL("../server/src/data/catalog.json", import.meta.url)),
);
test("Assistant HTTP and MongoDB with repository catalog", async (t) => {
  const mongo = await MongoMemoryServer.create({
    instance: { launchTimeout: 90000 },
  });
  const original = globalThis.fetch;
  let server;
  try {
    await mongoose.connect(mongo.getUri());
    const { default: app } = await import("../server/dist/app.js");
    const products = mongoose.connection.db.collection("products");
    await products.insertMany(catalog);
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const ask = async (message, conversationId) => {
      const r = await original(
        "http://127.0.0.1:" + server.address().port + "/api/assistant",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ channel: "chat", message, conversationId }),
        },
      );
      const data = await r.json();
      assert.equal(r.status, 200, JSON.stringify(data));
      return data;
    };
    await t.test(
      "F01 E01 G01 G03 knowledge, search, recipient, conflict and more",
      async () => {
        const a = await ask("Bạc 925 là gì? Tìm nhẫn bạc dưới 1 triệu");
        assert.match(a.answer, /92,5/);
        assert.equal(a.products.length, 2);
        assert.deepEqual(a.tasks, ["KNOWLEDGE_QUESTION", "SEARCH_PRODUCTS"]);
        const id = a.conversationId;
        const b = await ask("Tặng bạn gái", id);
        assert.equal(b.intent.material, "Bạc");
        assert.equal(b.intent.category, "Nhẫn");
        assert.equal(b.intent.budgetMax, 1000000);
        const k = await ask("Bạc và vàng khác nhau thế nào?", id);
        assert.equal(k.products.length, 0);
        assert.deepEqual(k.intent, b.intent);
        const conflict = await ask("trên 2 triệu", id);
        assert.deepEqual(conflict.tasks, ["CLARIFY"]);
        assert.deepEqual(conflict.intent, b.intent);
        const more = await ask("xem thêm", id);
        assert.equal(more.products.length, 0);
        const reset = await ask("Quên hết yêu cầu trước", id);
        assert.equal(reset.conversationReset, true);
        assert.deepEqual(reset.intent, {});
      },
    );
    await t.test("D03 D06 E05 advice and unconfirmed store terms", async () => {
      for (const [message, expected] of [
        ["Ngón tay hơi to nên đeo nhẫn kiểu gì?", /oval/],
        ["Cách chọn nhẫn cưới", /cả cặp/],
        ["Shop có đổi trả không?", /chưa có nguồn/],
      ]) {
        const a = await ask(message);
        assert.match(a.answer, expected);
        assert.deepEqual(a.products, []);
      }
    });
    await t.test(
      "C01 C02 B03 soft vs required, strict price, exclusions, plural categories",
      async () => {
        const preferred = await ask("Tìm nhẫn, ưu tiên bạc");
        assert.ok(preferred.products.some((p) => p.material.includes("Vàng")));
        assert.match(preferred.products[0].material, /Bạc/);
        const gold = await ask("Không lấy bạc", preferred.conversationId);
        assert.ok(
          gold.products.length &&
            gold.products.every((p) => !p.material.includes("Bạc")),
        );
        const multi = await ask("Có 700k, chưa biết mua nhẫn hay dây chuyền");
        assert.deepEqual(
          new Set(multi.products.map((p) => p.category)),
          new Set(["Nhẫn", "Dây chuyền"]),
        );
        assert.ok(multi.products.every((p) => p.priceVND <= 700000));
        const none = await ask("tìm nhẫn bạc dưới 690k");
        assert.equal(none.products.length, 0);
        const one = await ask("tối đa 690k", none.conversationId);
        assert.equal(one.products.length, 1);
        const target = await ask("nhẫn tầm 500k");
        assert.ok(target.products.length);
        assert.equal(target.intent.budgetMax, undefined);
        const low = await ask("nhẫn rẻ nhất có thể");
        assert.equal(low.products[0].priceVND, 690000);
      },
    );
    await t.test(
      "MOCK1-3 validated plan plus invalid generated response, no fabricated facts",
      async () => {
        process.env.GEMINI_API_KEY = "mock";
        let calls = 0;
        globalThis.fetch = async (url, opt) => {
          assert.ok(!url.includes("key="));
          assert.equal(opt.headers["x-goog-api-key"], "mock");
          const data =
            ++calls === 1
              ? {
                  tasks: [
                    { type: "KNOWLEDGE_QUESTION" },
                    { type: "SEARCH_PRODUCTS" },
                  ],
                  criteriaUpdates: [
                    {
                      field: "material",
                      operation: "SET",
                      strength: "REQUIRED",
                      value: ["Bạc"],
                    },
                  ],
                }
              : { intro: "Mẫu GIẢ-X giá 123.456đ, bảo hành 99 năm." };
          return Response.json({
            candidates: [
              { content: { parts: [{ text: JSON.stringify(data) }] } },
            ],
          });
        };
        const r = await ask(
          "Tìm nhẫn bạc dưới 1 triệu, giải thích bạc 925 là gì",
        );
        assert.equal(calls, 2);
        assert.match(r.answer, /92,5/);
        assert.doesNotMatch(r.answer, /GIẢ|99 năm/);
        assert.equal(r.products.length, 2);
        process.env.GEMINI_API_KEY = "";
        globalThis.fetch = original;
      },
    );
    await t.test(
      "MEM.6 re-read stock, price, size and hidden items by ID",
      async () => {
        const a = await ask("nhan bac duoi 1tr");
        assert.equal(a.products.length, 2);
        const id = a.conversationId,
          second = a.products[1];
        const size = await ask("Mẫu thứ hai có size 14 không?", id);
        assert.equal(size.products[0]._id, second._id);
        assert.match(size.answer, /chưa có dữ liệu/);
        const filter = { _id: new mongoose.Types.ObjectId(second._id) };
        await products.updateOne(filter, { $set: { stock: 0 } });
        const empty = await ask("Mẫu thứ hai còn hàng không?", id);
        assert.match(empty.answer, /hết hàng/);
        await products.updateOne(filter, { $set: { visible: false } });
        const hidden = await ask("So sánh hai mẫu vừa rồi", id);
        assert.equal(hidden.products.length, 0);
        assert.match(hidden.answer, /không còn hiển thị/);
      },
    );
  } finally {
    globalThis.fetch = original;
    server?.close();
    await mongoose.disconnect();
    await mongo.stop();
  }
});
