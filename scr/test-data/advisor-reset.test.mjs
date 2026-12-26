import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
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
let checks = 0;
const originalFetch = globalThis.fetch;
const check = (condition, label) => {
  assert.ok(condition, label);
  checks++;
  console.log("PASS", label);
};
try {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const { default: app } = await import("../server/dist/app.js");
  const { default: Product } = await import("../server/dist/models/Product.js");
  const { default: AdvisorSession } =
    await import("../server/dist/models/AdvisorSession.js");
  const { classifyAdvisorMessage } =
    await import("../server/dist/services/advisor-message.js");
  await AdvisorSession.init();
  for (const message of [
    "hi",
    "HELLO!!! 👋",
    "xin chào MIRA AI ơi",
    "hey",
    "alo",
    "bắt đầu lại",
    "hội thoại mới",
    "reset",
    "start over",
  ]) {
    check(
      classifyAdvisorMessage(message).kind === "restart" &&
        !classifyAdvisorMessage(message).hasRequest,
      `recognizes small talk without a shopping request: ${message}`,
    );
  }
  for (const message of [
    "Giảm xuống 700 nghìn",
    "đổi sang bạc",
    "rẻ hơn",
    "mẫu thứ hai",
    "hiện đại",
    "bỏ chất liệu",
    "1 carat",
    "giữ nguyên ngân sách",
  ])
    check(
      classifyAdvisorMessage(message).kind === "continue",
      `preserves a shopping follow-up: ${message}`,
    );
  for (const message of [
    "Thời tiết hôm nay thế nào?",
    "Bạn là ai?",
    "cảm ơn",
    "mua vé máy bay",
    "giá xăng hôm nay",
    "kể chuyện khác đi",
  ])
    check(
      classifyAdvisorMessage(message).kind === "unrelated",
      `does not recycle products for unrelated text: ${message}`,
    );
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
  async function api(message, conversationId, extra = {}, status = 200) {
    const response = await fetch(`${origin}/api/assistant`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, conversationId, ...extra }),
    });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return result;
  }
  const initial = await api(
    "Nhẫn bạc dưới 1 triệu, phong cách tối giản",
    undefined,
    { weights: { price: 100 } },
  );
  check(
    initial.products.length === 1 &&
      initial.intent.budgetMax === 1000000 &&
      initial.intent.weights,
    "fixture contains prior products, criteria and manual weights",
  );
  const before = await AdvisorSession.findOne({
    sessionId: initial.conversationId,
  }).lean();
  for (const message of [
    "hi",
    "HELLO!!! 👋",
    "xin chào",
    "bắt đầu lại",
    "Thời tiết hôm nay thế nào?",
    "cảm ơn",
  ]) {
    const next = await api(message, initial.conversationId, {
      weights: { price: 100 },
    });
    check(
      next.conversationId === initial.conversationId &&
        !next.conversationReset &&
        JSON.stringify(next.intent) === JSON.stringify(initial.intent) &&
        !next.products.length &&
        !next.diamonds.length &&
        !next.missingCriteria.length,
      `server preserves the conversation and criteria: ${message}`,
    );
    const stored = await AdvisorSession.findOne({
      sessionId: next.conversationId,
    }).lean();
    assert.ok(stored.turns.length > before.turns.length);
    assert.deepEqual(stored.intent, before.intent);
  }
  check(
    JSON.stringify(
      (
        await AdvisorSession.findOne({
          sessionId: initial.conversationId,
        }).lean()
      ).intent,
    ) === JSON.stringify(before.intent),
    "small talk leaves saved criteria intact",
  );
  const changed = await api("Giảm xuống 700 nghìn", initial.conversationId);
  check(
    changed.conversationId === initial.conversationId &&
      changed.intent.category === "Nhẫn" &&
      changed.intent.material === "Bạc" &&
      changed.intent.budgetMax === 700000 &&
      !changed.conversationReset,
    "real follow-ups retain prior context and update only the requested criterion",
  );
  const diamond = await AdvisorSession.create({
    sessionId: randomUUID(),
    user: null,
    mode: "diamond",
    intent: { targetCarat: 1, budgetMax: 50000000, weights: { carat: 1 } },
    turns: [{ role: "assistant", text: "Old diamond response" }],
    expiresAt: new Date(Date.now() + 86400000),
  });
  const diamondReset = await api("hello", diamond.sessionId);
  check(
    diamondReset.conversationId === diamond.sessionId &&
      diamondReset.mode === "diamond" &&
      diamondReset.intent.targetCarat === 1 &&
      diamondReset.intent.weights &&
      !diamondReset.diamonds.length,
    "greetings preserve diamond mode, carat and weights",
  );
  await api("hello", randomUUID(), {}, 404);

  const prompts = [];
  process.env.GEMINI_API_KEY = "isolated-mock-key";
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith("https://generativelanguage.googleapis.com/")) {
      prompts.push(JSON.parse(options.body).contents[0].parts[0].text);
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "{}" }] } }],
        }),
        { headers: { "Content-Type": "application/json" } },
      );
    }
    return originalFetch(url, options);
  };
  await api("hi", initial.conversationId);
  check(
    prompts.length === 0,
    "bare greetings bypass the model and old recommendation pipeline",
  );
  for (const productSlug of [undefined, "reset-ring"]) {
    const answer = await api("ok", initial.conversationId, {
      channel: "chat",
      productSlug,
    });
    assert.equal(answer.answer, "Oke bạn nha 😊");
    assert.equal(answer.products.length, 0);
    assert.equal(answer.optionalCriteria.length, 0);
  }
  assert.equal(prompts.length, 0);
  const newRequest = await api(
    "Hello MIRA, tôi muốn bông tai ngọc trai",
    initial.conversationId,
    { weights: { price: 100 } },
  );
  const context = JSON.parse(
    prompts[0].match(/Ngữ cảnh: (\{.*\})\. Tin nhắn cuối:/s)[1],
  );
  check(
    newRequest.intent.category === "Bông tai" &&
      newRequest.intent.stone === "Ngọc trai" &&
      newRequest.conversationId === initial.conversationId &&
      newRequest.intent.material === "Bạc" &&
      newRequest.intent.budgetMax === 700000 &&
      newRequest.intent.weights &&
      context.criteria.budgetMax === 700000 &&
      context.turns.length > 0,
    "greeting plus a shopping request retains the same session and model context",
  );
  globalThis.fetch = originalFetch;
  process.env.GEMINI_API_KEY = "";

  process.env.API_PROXY_TARGET = origin;
  vite = await createServer({
    configFile: path.join(root, "scr/client/vite.config.ts"),
    root: path.join(root, "scr/client"),
    server: { host: "127.0.0.1", port: 0 },
  });
  await vite.listen();
  const web = `http://127.0.0.1:${vite.httpServer.address().port}`;
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const browserContext = await browser.newContext({
    viewport: { width: 1440, height: 960 },
  });
  const page = await browserContext.newPage();
  const requests = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/assistant") && request.method() === "POST")
      requests.push(request.postDataJSON());
  });
  await page.goto(`${web}/advisor`);
  await expect(page.locator(".mira-ai-launcher")).toBeVisible();
  await expect(page.locator(".advisor-history")).toHaveCount(0);
  const input = page.getByLabel("Nhu cầu tư vấn trang sức");
  const feedback = page.locator(".advisor-box .advisor-feedback");
  await expect(input).toHaveCSS("resize", "none");
  await input.fill("Nhẫn");
  await input.press("Shift+Enter");
  await expect(input).toHaveValue("Nhẫn\n");
  async function send(text) {
    await input.fill(text);
    await input.press("Enter");
  }
  await send("Nhẫn bạc dưới 1 triệu");
  await expect(page.locator(".smart-products article")).toHaveCount(1);
  const firstId = requests.at(-1).conversationId;
  await page.goto(web);
  await page.getByRole("button", { name: "Hỏi MIRA", exact: true }).click();
  const panel = page.locator(".mira-ai-panel");
  await expect(panel.locator(".mira-chat-product-card")).toHaveCount(1);
  await panel.locator("form input").fill("hi");
  await panel.getByRole("button", { name: "Gửi", exact: true }).click();
  await expect(panel.locator(".mira-ai-messages")).toContainText(
    "Chào bạn, mình là MIRA 👋 Bạn cần mình tư vấn gì?",
  );
  await expect(panel.locator(".mira-chat-product-card")).toHaveCount(1);
  await panel
    .getByRole("link", { name: "So sánh & điều chỉnh tiêu chí" })
    .click();
  await expect(page.locator(".smart-products article")).toHaveCount(0);
  await expect(page.locator(".advisor-criteria")).toContainText("1.000.000");
  await expect(page.locator(".mira-ai-launcher")).toBeVisible();
  await expect(page.locator(".advisor-history")).toHaveCount(0);
  check(
    requests.at(-1).conversationId !== firstId &&
      requests.at(-1).conversationId &&
      requests.at(-1).weights === undefined,
    "the storefront chat shares criteria with the advisor page and remains available on navigation",
  );
  const activeId = requests.at(-1).conversationId;
  await page.reload();
  await expect(page.locator(".smart-products article")).toHaveCount(0);
  await expect(feedback).toContainText("Chào bạn, mình là MIRA 👋 Bạn cần mình tư vấn gì?");
  await send("rẻ hơn");
  assert.equal(requests.at(-1).conversationId, activeId);
  await expect(page.locator(".smart-products article")).toHaveCount(1);
  check(
    true,
    "reload preserves history and follow-ups use the same conversation",
  );
  await page.route("**/api/assistant", (route) =>
    route.fulfill({ status: 500, json: { message: "Test send failure" } }),
  );
  await send("hello");
  await expect(page.getByRole("alert")).toContainText("Test send failure");
  await expect(page.locator(".smart-products article")).toHaveCount(1);
  await expect(page.locator(".advisor-criteria")).toHaveCount(1);
  await expect(feedback).toContainText("là lựa chọn phù hợp nhất");
  check(true, "failed sends preserve the latest recommendation and results");
  await page.unroute("**/api/assistant");
  await page.setViewportSize({ width: 390, height: 844 });
  const greetingResponse = page.waitForResponse("**/api/assistant");
  await send("hello");
  await expect(feedback).toContainText("Chào bạn, mình là MIRA 👋 Bạn cần mình tư vấn gì?");
  check(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "retained conversation UI fits mobile",
  );
  // The saved storefront chat history must survive the previous 25-message cap.
  // Replay the greeting for this storage check to stay within the API rate limit.
  const greeting = await (await greetingResponse).json();
  await page.route("**/api/assistant", (route) =>
    route.fulfill({ json: greeting }),
  );
  for (let index = 0; index < 13; index++) {
    await send("hi");
    await expect(
      page.getByRole("button", { name: "Bắt đầu lại", exact: true }),
    ).toBeEnabled();
  }
  await page.unroute("**/api/assistant");
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("mira_advisor:guest")),
  );
  check(
    saved.messages.length > 25 &&
      saved.conversationId === activeId &&
      saved.messages.some(
        (message) => message.text === "Nhẫn bạc dưới 1 triệu",
      ),
    "long history remains saved without truncation or automatic session changes",
  );
  const reopened = await page.context().newPage();
  await reopened.goto(web);
  await reopened.getByRole("button", { name: "Hỏi MIRA", exact: true }).click();
  await expect(reopened.locator(".mira-ai-messages")).toContainText(
    "Nhẫn bạc dưới 1 triệu",
  );
  await reopened.close();
  await page.getByRole("button", { name: "Bắt đầu lại", exact: true }).click();
  await expect(feedback).toBeEmpty();
  await expect(page.locator(".advisor-criteria")).toHaveCount(0);
  await send("Bông tai ngọc trai");
  assert.equal(requests.at(-1).conversationId, undefined);
  await expect(feedback).toContainText("Ngân sách tối đa");
  check(
    true,
    "starting over clears criteria and the latest answer before the next request",
  );
  await Product.create([
    {
      name: "Nhẫn bạc trong danh mục",
      slug: "advisor-catalog-silver",
      category: "Nhẫn",
      material: "Bạc",
      price: 3070000,
      stock: 4,
    },
    {
      name: "Nhẫn vàng dưới hai triệu",
      slug: "advisor-catalog-gold",
      category: "Nhẫn",
      material: "Vàng 14K",
      price: 1500000,
      stock: 2,
    },
    {
      name: "Nhẫn vàng trắng",
      slug: "advisor-catalog-white-gold",
      category: "Nhẫn",
      material: "Vàng Trắng 14K",
      price: 3200000,
      stock: 2,
    },
    {
      name: "Nhẫn vàng hồng",
      slug: "advisor-catalog-rose-gold",
      category: "Nhẫn",
      material: "Vàng Hồng 18K",
      price: 3950000,
      stock: 2,
    },
  ]);
  const sterling = await api("Nhẫn bạc 925 dưới 5 triệu");
  check(
    sterling.intent.material === "Bạc 925" &&
      sterling.products.map((product) => product.slug).join() === "reset-ring",
    "explicit silver purity excludes products with unspecified purity",
  );
  await page.getByRole("button", { name: "Bắt đầu lại", exact: true }).click();
  await send("Tôi muốn tìm nhẫn bạc dưới 5 triệu.");
  const results = page.locator(".smart-products article");
  await expect(results).toHaveCount(2);
  await expect(page.locator(".smart-products")).toContainText(
    "Nhẫn bạc trong danh mục",
  );
  await page.goto(web);
  await page.locator(".mira-ai-launcher").click();
  await panel.locator("form input").fill("Chất liệu nào cũng được.");
  await panel.getByRole("button", { name: "Gửi", exact: true }).click();
  const cards = panel
    .locator(".mira-msg.ai")
    .last()
    .locator(".mira-chat-product-card");
  await expect(cards).toHaveCount(5);
  const topName = await cards.first().locator("b").innerText();
  await expect(
    panel.locator(".mira-msg.ai").last().locator(".mira-bubble"),
  ).toHaveText(
    `Có 5 mẫu phù hợp. Mình gợi ý “${topName}” vì mẫu này đứng đầu theo các tiêu chí bạn chọn.`,
  );
  const chatLinks = await cards
    .locator(".mira-chat-detail-btn")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  await panel
    .getByRole("link", { name: "So sánh & điều chỉnh tiêu chí" })
    .click();
  await expect(results).toHaveCount(5);
  await page.setViewportSize({ width: 1440, height: 960 });
  const resultRows = () =>
    results.evaluateAll(
      (items) =>
        new Set(items.map((item) => item.getBoundingClientRect().top)).size,
    );
  assert.equal(await resultRows(), 1);
  await expect(results.locator("details")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await resultRows(), 3);
  check(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "the five DSS cards fit one desktop row and wrap without overflow on mobile",
  );
  assert.deepEqual(
    chatLinks,
    await results
      .getByRole("link")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href"))),
  );
  check(
    true,
    "floating chat shows all five ranked products in the same order as the advisor page",
  );
  await expect(page.locator(".advisor-criteria")).not.toContainText(
    "Chất liệu",
  );
  await send("Giảm ngân sách xuống 2 triệu.");
  await expect(page.locator(".advisor-criteria")).toContainText("Loại: Nhẫn");
  await expect(page.locator(".advisor-criteria")).toContainText(
    "Tối đa: 2.000.000",
  );
  await expect(results).toHaveCount(2);
  await expect(page.locator(".smart-products")).toContainText(
    "Nhẫn vàng dưới hai triệu",
  );
  await expect(page.locator(".smart-products")).not.toContainText(
    "Nhẫn bạc trong danh mục",
  );
  check(
    true,
    "Chrome shows general silver matches, clears material, and retains the cleared filter on a budget follow-up",
  );
  await page.getByRole("slider", { name: "Trọng số Ngân sách" }).press("End");
  await page.getByRole("button", { name: "XẾP HẠNG LẠI" }).click();
  await expect(page.getByRole("button", { name: "GỬI NHU CẦU" })).toBeVisible();
  assert.equal(requests.at(-1).rerank, true);
  await expect(results).toHaveCount(2);
  await expect(page.locator(".advisor-criteria")).toContainText("2.000.000");
  await page.locator(".comparison-choices input").first().check();
  await page.locator(".comparison-choices input").last().check();
  await expect(page.locator(".decision-table")).toBeVisible();
  check(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "reranking and comparison retain the budget and fit mobile",
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator(".studio-tradeoff")).toContainText("/100");
  await page.locator(".studio-tradeoff a").click();
  await expect(page.locator(".studio-guide")).toContainText(
    "Các mẫu bạn đang so sánh",
  );
  await expect(page.locator(".studio-pick")).toHaveCount(2);
  await expect(page.locator(".support-signin")).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  check(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "support keeps advisor picks and fits mobile",
  );
  console.log(`Advisor reset: ${checks} checks passed.`);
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
