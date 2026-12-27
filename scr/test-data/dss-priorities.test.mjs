import assert from "node:assert/strict";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import express from "express";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { chromium, expect } from "@playwright/test";

process.env.GEMINI_API_KEY = "";
const mongo = await MongoMemoryServer.create();
let server, browser;
try {
  await mongoose.connect(mongo.getUri());
  const { default: Product } = await import("../server/dist/models/Product.js");
  const { default: api } = await import("../server/dist/app.js");
  const { recommend } =
    await import("../server/dist/services/recommendation.service.js");
  await Product.insertMany(
    [5785000, 5915000, 6895000, 8000000].map((price, i) => ({
      name: "Nhẫn vàng " + i,
      slug: "ring-" + i,
      category: "Nhẫn",
      material: "Vàng 10K",
      price,
      stock: 5,
      rating: 4.5,
      images: ["/placeholder.svg"],
    })),
  );
  const weights = {
    category: 39,
    material: 17,
    price: 16,
    style: 12,
    occasion: 12,
    rating: 4,
  };
  const rank = (budgetMax, w = weights) =>
    recommend("", 10, {
      category: "Nhẫn",
      material: "Vàng",
      budgetMax,
      weights: w,
    });
  const low = await rank(7000000),
    high = await rank(20000000);
  assert.equal(low.length, 3);
  assert.equal(high.length, 4);
  const budget = (p) =>
    p.scoreParts.find((part) => part.criterion === "price").value;
  for (const p of low) {
    const other = high.find((x) => x.slug === p.slug);
    assert.ok(budget(other) > budget(p));
    assert.ok(other.dssScore > p.dssScore);
    console.log(p.price, p.dssScore, other.dssScore, budget(p), budget(other));
  }
  assert.ok(low[0].dssScore > low[2].dssScore);
  assert.equal(
    (await rank(7000000, { category: 100 }))[0].dssScore,
    (await rank(20000000, { category: 100 }))[0].dssScore,
  );
  const site = fileURLToPath(new URL("../client/dist/", import.meta.url));
  const app = express();
  app.use(express.static(site));
  app.get("/advisor", (_, res) => res.sendFile("index.html", { root: site }));
  app.use(api);
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port + "/advisor");
  const sliders = page.getByRole("slider");
  await expect(sliders).toHaveCount(6);
  async function values() {
    const numbers = await sliders.evaluateAll((nodes) =>
      nodes.map((n) => Number(n.value)),
    );
    assert.equal(
      numbers.reduce((a, b) => a + b),
      100,
    );
    for (const [i, v] of numbers.entries()) {
      await expect(sliders.nth(i)).toHaveAttribute("aria-valuetext", v + "%");
      await expect(sliders.nth(i).locator("..")).toContainText("(" + v + "%)");
    }
    return numbers;
  }
  const start = await values();
  const box = await sliders.first().boundingBox();
  const move = (f) =>
    page.mouse.move(box.x + box.width * f, box.y + box.height / 2, {
      steps: 10,
    });
  await move(0.25);
  await page.mouse.down();
  await move(0.7);
  const middle = await values();
  assert.ok(
    middle[0] > 60 && middle.slice(1).every((v, i) => v < start[i + 1]),
  );
  await move(1);
  assert.equal((await values())[0], 100);
  await move(0.45);
  await page.mouse.up();
  const end = await values();
  assert.ok(end[1] > end[5] && end[5] > 0);
  await sliders.nth(2).press("Home");
  assert.equal((await values())[2], 0);
  await page.getByText("Dùng mức tự động", { exact: true }).click();
  assert.deepEqual(await values(), start);
  console.log("PASS slider drag, 100%, 0%, reset", start, middle, end);
  async function ask(message) {
    const input = page.getByLabel("Nhu cầu tư vấn trang sức");
    await input.fill(message);
    const response = page.waitForResponse((r) =>
      r.url().endsWith("/api/assistant"),
    );
    await input.press("Enter");
    const body = await (await response).json();
    console.log(
      message,
      body.intent?.budgetMax,
      body.products?.map((p) => [p.slug, p.dssScore]),
    );
    return body;
  }
  const first = await ask(
    "Cho xem nhẫn vàng tối đa 20 triệu, không cần hỏi thêm",
  );
  const second = await ask("đổi qua tối đa 7tr");
  assert.equal(first.intent.budgetMax, 20000000);
  assert.equal(second.intent.budgetMax, 7000000);
  const match = second.products.find((p) =>
    first.products.some((q) => q.slug === p.slug),
  );
  assert.ok(
    match &&
      match.dssScore <
        first.products.find((q) => q.slug === match.slug).dssScore,
  );
  await page.locator(".comparison-choices input").nth(0).check();
  await page.locator(".comparison-choices input").nth(2).check();
  const row = page
    .locator(".product-comparison tr")
    .filter({ hasText: "Ngân sách" });
  await expect(row).toContainText("59/100");
  await expect(row).toContainText("51/100");
  const priceSlider = page.getByRole("slider", { name: "Trọng số Ngân sách" });
  await priceSlider.press("End");
  const pending = page.waitForResponse((r) =>
    r.url().endsWith("/api/assistant"),
  );
  await page.getByRole("button", { name: "XẾP HẠNG LẠI", exact: true }).click();
  const reranked = await (await pending).json();
  assert.equal(reranked.products[0].weights.price, 1);
  assert.equal(reranked.products[0].dssScore, 59);
  await expect(page.locator(".smart-products article").first()).toContainText(
    "59/100",
  );
  console.log("PASS breakdown and reranking");
} finally {
  await browser?.close();
  server?.close();
  await mongoose.disconnect();
  await mongo.stop();
}
