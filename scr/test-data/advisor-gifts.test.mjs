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

  const base = {
    material: "Bạc",
    stock: 3,
    visible: true,
    category: "Nhẫn",
    price: 800000,
    sizeStocks: [{ size: "12", stock: 2 }],
  };
  await mongoose.connection.db.collection("products").insertMany([
    { ...base, name: "Nhẫn nam", slug: "men", gender: "Nam" },
    {
      ...base,
      name: "Nhẫn nữ",
      slug: "women",
      gender: "Nữ",
      engravingAllowed: true,
    },
    { ...base, name: "Nhẫn cưới", slug: "pair", category: "Nhẫn cưới" },
    { ...base, name: "Mặt dây", slug: "pendant", category: "Mặt dây chuyền" },
  ]);
  for (const label of ["Nam", "Nữ", "Cả hai"]) {
    const question = await ask("tui muốn mua nhẫn tầm 3tr đổ lại á");
    assert.equal(question.askingGender, true);
    assert.match(question.answer, /nam, nữ hay cả hai/);
    assert.equal(question.products.length, 0);
    const result = await ask(label, question.conversationId);
    assert.equal(result.intent.budgetMax, 3000000);
    assert.equal(result.intent.category, "Nhẫn");
    assert.equal(result.intent.gender, label === "Cả hai" ? undefined : label);
    assert.ok(result.products.length && !result.askingGender);
    if (label === "Cả hai")
      assert.ok(
        ["Nam", "Nữ"].every((g) => result.products.some((p) => p.gender === g)),
      );
    else
      assert.ok(
        result.products.some((p) => p.gender === label) &&
          result.products.every((p) => !p.gender || p.gender === label),
      );
  }
  const short = await ask("mua nhẫn");
  assert.equal(short.askingGender, true);
  assert.equal(short.products.length, 0);
  const budget = await ask("Cả hai", short.conversationId);
  assert.match(budget.answer, /tầm giá/);
  assert.equal(budget.products.length, 0);
  const bounded = await ask("3tr đổ lại", short.conversationId);
  assert.ok(!bounded.askingGender && bounded.products.length);
  assert.equal(bounded.intent.budgetMax, 3000000);
  assert.ok(
    bounded.products.every(
      (p) =>
        (p.salePrice ?? p.price) * (p.category === "Nhẫn cưới" ? 2 : 1) <=
        3000000,
    ),
  );
  const known = await ask("tui muốn mua nhẫn nam tầm 3tr");
  assert.ok(known.products.length && !known.askingGender);
  const gift = await ask("tui muốn mua quà");
  assert.match(gift.answer, /cho ai/);
  assert.equal(gift.products.length, 0);
  const recipient = await ask("tặng bạn gái", gift.conversationId);
  assert.equal(recipient.products.length, 0);
  assert.match(recipient.answer, /bao nhiêu/);
  assert.equal(recipient.answer.split("?").length, 2);
  const choice = await ask("tầm 2tr", gift.conversationId);
  assert.equal(choice.intent.gender, "Nữ");
  assert.equal(choice.products.length, 2);
  assert.ok(
    choice.products.every((p) => p.price <= 2000000 && p.gender !== "Nam"),
  );
  const quick = await ask("muốn mua nhẫn tặng mẹ");
  assert.match(quick.answer, /tặng mẹ/);
  assert.ok(
    (await ask("chưa biết, cho xem luôn", quick.conversationId)).products
      .length,
  );
  const first = await ask("tui muốn mua nhẫn bạc");
  assert.equal(first.products.length, 0);
  const options = await ask(
    "dưới 2tr chưa biết tặng dịp gì",
    first.conversationId,
  );
  const slugs = options.products.map((p) => p.slug);
  for (const key of ["men", "women", "pair"])
    assert.ok(slugs.includes(key), key);
  assert.match(options.answer, /1.600.000/);
  const detail = await ask(
    "tặng bạn gái ni 12 cần khắc tên",
    first.conversationId,
  );
  assert.deepEqual(
    detail.products.map((p) => p.slug),
    ["women"],
  );
  assert.equal(detail.intent.budgetMax, 2000000);
  const lower = await ask("tìm nhẫn bạc dưới 1tr");
  assert.ok(!lower.products.some((p) => p.slug === "pair"));
  const intro = await ask("tui muốn mua dây chuyền bạc");
  assert.equal(intro.products.length, 0);
  const both = await ask("cả hai", intro.conversationId);
  assert.equal(both.products.length, 2);
  assert.match(both.answer, /bán riêng/);
  console.log(
    "PASS optional criteria, recipient, stock, engraving, pair pricing and separate pendants",
  );
} finally {
  server?.close();
  await mongoose.disconnect();
  await mongo.stop();
}
