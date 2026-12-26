import assert from "node:assert/strict";
import { once } from "node:events";

import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { chromium, expect } from "@playwright/test";
import { createServer } from "vite";

process.env.JWT_SECRET = "isolated-advisor-reset-test-secret-32-characters";
process.env.GEMINI_API_KEY = "";
const root = fileURLToPath(new URL("../../", import.meta.url));
let mongo, server, vite, browser;
const originalFetch = globalThis.fetch;

const check = (condition, label) => {
  assert.ok(condition, label);

  console.log("PASS", label);
};
try {
  mongo = await MongoMemoryServer.create({
    instance: { launchTimeout: 90000 },
  });
  await mongoose.connect(mongo.getUri());
  const { default: app } = await import("../server/dist/app.js");
  const { default: Product } = await import("../server/dist/models/Product.js");
  await Product.create({
    name: "Nhẫn bạc ngữ cảnh cũ",
    slug: "reset-ring",
    category: "Nhẫn",
    material: "Bạc 925",
    stone: "Không đính đá",
    style: "Tối giản",
    price: 500000,
    stock: 10,
    sizes: ["12"],
    images: ["/placeholder.svg"],
  });
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  process.env.API_PROXY_TARGET = origin;
  vite = await createServer({
    configFile: path.join(root, "scr/client/vite.config.ts"),
    root: path.join(root, "scr/client"),
    server: { host: "127.0.0.1", port: 0 },
  });
  await vite.listen();
  const web = `http://127.0.0.1:${vite.httpServer.address().port}`;
  browser = await chromium.launch({ channel: "chrome", headless: true });
  await Product.create({
    name: "Nhẫn vàng dưới hai triệu",
    slug: "advisor-catalog-gold",
    category: "Nhẫn",
    material: "Vàng 14K",
    price: 1500000,
    stock: 2,
  });
  const detailPage = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  await detailPage.goto(`${web}/product/reset-ring`);
  const photo = detailPage.locator(".pd-main-image > img");
  await photo.hover();
  await expect(photo).toHaveCSS("transform", "matrix(1.8, 0, 0, 1.8, 0, 0)");
  await detailPage.mouse.move(1, 1);
  await expect(photo).toHaveCSS("transform", "none");
  check(true, "product photo zooms on hover and returns to its original scale");
  const suggestions = detailPage.locator(".mira-ai-suggestions");
  async function askOnDetail() {
    await detailPage.locator(".mira-ai-launcher").click();
    await expect(suggestions).toHaveCount(0);
    const field = detailPage.getByLabel("Tin nhắn cho MIRA AI");
    await field.fill("ê t muốn tư vấn thêm");
    await field.press("Enter");
    return detailPage.locator(".mira-msg.ai .mira-bubble").last();
  }
  const firstAnswer = await askOnDetail();
  await expect(firstAnswer).toContainText("Nhẫn bạc ngữ cảnh cũ");
  await expect(firstAnswer).toContainText("500.000₫");
  await expect(firstAnswer).toContainText("đeo riêng");
  await expect(suggestions).toContainText("Bảo quản Bạc 925");
  await expect(suggestions).toContainText("Còn size nào?");
  const chatInput = detailPage.getByLabel("Tin nhắn cho MIRA AI");
  for (const message of ["hi", "ok", "cảm ơn nha", "👍"]) {
    const previous = await detailPage.locator(".mira-msg.ai").count();
    await chatInput.fill(message);
    await chatInput.press("Enter");
    await expect(detailPage.locator(".mira-msg.ai")).toHaveCount(previous + 1);
    await expect(detailPage.locator(".mira-msg.ai").last()).not.toContainText(
      "Nhẫn bạc",
    );
    await expect(suggestions).toHaveCount(0);
  }
  await detailPage.goto(`${web}/product/advisor-catalog-gold`);
  const nextAnswer = await askOnDetail();
  await expect(nextAnswer).toContainText("Nhẫn vàng dưới hai triệu");
  await expect(nextAnswer).not.toContainText("Nhẫn bạc ngữ cảnh cũ");
  check(
    true,
    "informal advice follows the open product across the same conversation",
  );
  process.env.GEMINI_API_KEY = "mock-chat";
  const prompts = [];
  const replies = [
    { kind: "chat", answer: "Mình nghe nè. Hôm nay bạn gặp chuyện gì?" },
    { kind: "chat", answer: "Chúc Lan thi tốt nhé!" },
    { kind: "product", answer: "Mẫu nhẫn vàng 14K này hợp để tặng Lan." },
    {
      kind: "search",
      intent: { category: "Nhẫn", material: "Bạc", budgetMax: 800000 },
    },
  ];
  globalThis.fetch = async (url, options) => {
    if (String(url) === "https://api.frankfurter.dev/v2/rate/USD/VND")
      return Response.json({
        base: "USD",
        quote: "VND",
        rate: 26030,
        date: "2026-12-25",
      });
    if (!String(url).startsWith("https://generativelanguage.googleapis.com/"))
      return originalFetch(url, options);
    prompts.push(JSON.parse(options.body).contents);
    return Response.json({
      candidates: [
        { content: { parts: [{ text: JSON.stringify(replies.shift()) }] } },
      ],
    });
  };
  const field = detailPage.getByLabel("Tin nhắn cho MIRA AI");
  async function chat(text, expected) {
    await field.fill(text);
    await field.press("Enter");
    await expect(
      detailPage.locator(".mira-msg.ai .mira-bubble").last(),
    ).toContainText(expected);
  }
  await chat("Tớ là Lan, hôm nay hơi buồn", "Mình nghe nè");
  await expect(suggestions).toHaveCount(0);
  await chat("Viết lời chúc thi tốt có tên tớ đi", "Chúc Lan");
  assert.equal(prompts[1].at(-3).parts[0].text, "Tớ là Lan, hôm nay hơi buồn");
  assert.equal(prompts[1].at(-2).role, "model");
  await expect(
    detailPage.locator(".mira-msg.ai").last().locator("article"),
  ).toHaveCount(0);
  await chat("thế cái này hợp tặng Lan ko", "hợp để tặng Lan");
  assert.equal(
    JSON.parse(prompts[2].at(-1).parts[0].text).currentProduct.material,
    "Vàng 14K",
  );
  await expect(
    detailPage.locator(".mira-msg.ai").last().locator("article"),
  ).toHaveCount(1);
  await field.fill("đổi qua bạc đi, tầm tám trăm đổ lại");
  await field.press("Enter");
  await expect(
    detailPage.locator(".mira-msg.ai").last().locator("article"),
  ).toContainText("Nhẫn bạc ngữ cảnh cũ");
  await expect(suggestions).toContainText("Bảo quản Bạc 925");
  await detailPage.setViewportSize({ width: 375, height: 780 });
  assert.ok(
    await suggestions.evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  replies.push({ kind: "product", answer: "Cất nhẫn bạc trong hộp riêng." });
  await suggestions.getByText("Bảo quản Bạc 925").click();
  await expect(
    detailPage.locator(".mira-msg.ai .mira-bubble").last(),
  ).toContainText("Cất nhẫn bạc");
  assert.equal(
    JSON.parse(prompts.at(-1).at(-1).parts[0].text).currentProduct.material,
    "Bạc 925",
  );
  await expect(suggestions).not.toContainText("Bảo quản Bạc 925");
  await detailPage.getByRole("button", { name: "Hội thoại mới" }).click();
  await expect(suggestions).toHaveCount(0);
  await field.fill("Tìm nhẫn dưới 2 triệu");
  await field.press("Enter");
  await expect(suggestions).toContainText("Mẫu nào hợp hơn?");
  const beforeGreeting = prompts.length;
  await chat("hi", "Chào bạn, mình là MIRA 👋 Bạn cần mình tư vấn gì?");
  await expect(suggestions).toHaveCount(0);
  await expect(
    detailPage.locator(".mira-msg.ai").last().locator("article"),
  ).toHaveCount(0);
  assert.equal(prompts.length, beforeGreeting);
  await chat("cái nào ok hơn", "1.000.000 ₫");
  assert.equal(prompts.length, beforeGreeting);
  await expect(detailPage.locator(".mira-msg.ai").last()).toContainText("1.500.000");
  await chat("giá 100usd đi", "100 USD ≈ 2.603.000 ₫");
  await expect(
    detailPage.locator(".mira-msg.ai").last().locator("article"),
  ).toHaveCount(2);
  process.env.GEMINI_API_KEY = "";
  await chat("5 đô", "130.150 ₫");
  await expect(detailPage.locator(".mira-msg.ai").last()).toContainText(
    "500.000",
  );
  await chat("$100 bằng bao nhiêu tiền Việt?", "2.603.000 ₫");
  await expect(
    detailPage.locator(".mira-msg.ai").last().locator("article"),
  ).toHaveCount(0);
  console.log("PASS comparison snapshot, USD filter, fallback and conversion");
  console.log(
    "PASS follow-ups only appear for latest results and target the selected product",
  );
  console.log(
    "PASS chat history, topic switching, product advice and catalog search",
  );
} finally {
  globalThis.fetch = originalFetch;
  await browser?.close();
  await vite?.close();
  if (server) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
  await mongo?.stop();
}
