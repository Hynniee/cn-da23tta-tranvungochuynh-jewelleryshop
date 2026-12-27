import { chromium, expect } from "@playwright/test";
import express from "express";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";

process.env.GEMINI_API_KEY = "";
const mongo = await MongoMemoryServer.create();
let server, browser;
try {
  await mongoose.connect(mongo.getUri());
  const { default: api } = await import("../server/dist/app.js");
  const { default: Product } = await import("../server/dist/models/Product.js");
  const ring = await Product.create({
    name: "Nhẫn vàng MIRA",
    slug: "nhan-vang-mira",
    category: "Nhẫn",
    material: "Vàng 18K",
    price: 2000000,
    stock: 5,
    images: ["/placeholder.svg"],
  });
  const web = express();
  web.use(
    express.static(fileURLToPath(new URL("../client/dist/", import.meta.url))),
  );
  web.use(api);
  server = web.listen(0, "127.0.0.1");
  await once(server, "listening");
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.getByRole("button", { name: "Hỏi MIRA", exact: true }).click();
  const panel = page.locator(".mira-ai-panel");
  async function ask(message, items, expected) {
    await page.evaluate(
      (cart) => localStorage.setItem("mira_cart", JSON.stringify(cart)),
      items,
    );
    const pending = page.waitForResponse((r) =>
      r.url().endsWith("/api/assistant"),
    );
    await panel.locator("form input").fill(message);
    await panel.getByRole("button", { name: "Gửi", exact: true }).click();
    const res = await pending;
    const body = res.request().postDataJSON();
    expect(body.cartProductIds).toEqual(items.map((p) => p._id));
    expect(JSON.stringify(body)).not.toContain("private engraving");
    await expect(panel.locator(".mira-ai-messages")).toContainText(expected);
    console.log(message, (await res.json()).answer);
  }
  await ask(
    "truy  cập đc giỏ hàng t k",
    [
      {
        _id: String(ring._id),
        name: ring.name,
        quantity: 1,
        price: 1,
        engraving: "private engraving",
      },
    ],
    "Nhẫn vàng MIRA",
  );
  await ask("trong giỏ hàng á", [], "đang trống");
  const cached = [
    {
      _id: String(ring._id),
      name: "Nhẫn lưu trong giỏ",
      quantity: 2,
      price: 1250000,
    },
  ];
  await page.route(
    "**/api/assistant",
    (route) =>
      route.fulfill({
        json: {
          answer: "Không có quyền truy cập",
          conversationId: crypto.randomUUID(),
        },
      }),
    { times: 1 },
  );
  await ask("truy cập đc giỏ hàng t k", cached, "1.250.000 ₫ × 2");
  await expect(panel).not.toContainText("Không có quyền truy cập");
  await page.route("**/api/assistant", (route) =>
    route.fulfill({ status: 404, json: {} }),
  );
  await ask("xem giỏ hàng", [], "thiết bị này đang trống");
} finally {
  await browser?.close();
  server?.close();
  await mongoose.disconnect();
  await mongo.stop();
}
