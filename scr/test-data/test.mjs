import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { chromium, expect } from "@playwright/test";

const root = fileURLToPath(new URL("../../", import.meta.url));
const base = "http://127.0.0.1:5107/api";
const children = [];
let mongo, browser;
let checks = 0;
const logs = [];
const check = (condition, label) => {
  assert.ok(condition, label);
  checks++;
  console.log(`PASS ${label}`);
};
function start(file, cwd, env = {}, args = []) {
  const child = spawn(process.execPath, [file, ...args], {
    cwd,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  child.stdout.on("data", (data) => logs.push(String(data)));
  child.stderr.on("data", (data) => logs.push(String(data)));
  children.push(child);
  return child;
}
async function waitFor(url, predicate = () => true) {
  for (let i = 0; i < 100; i++) {
    try {
      const response = await fetch(url);
      const body = await response.json();
      if (response.ok && predicate(body)) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out: ${url}\n${logs.join("")}`);
}
async function api(
  endpoint,
  { method = "GET", body, token, status = 200, headers = {} } = {},
) {
  const response = await fetch(base + endpoint, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = response.status === 204 ? null : await response.json();
  assert.equal(
    response.status,
    status,
    `${method} ${endpoint}: ${JSON.stringify(data)}`,
  );
  return data;
}
const customer = {
  name: "MIRA Test",
  phone: "0901234567",
  email: "test@example.com",
  address: "12 Nguyễn Huệ, Phường Thủ Dầu Một, Thành phố Hồ Chí Minh",
  provinceCode: "79",
  wardCode: "25747",
  addressLine: "12 Nguyễn Huệ",
};
const sign = (body) =>
  crypto
    .createHmac("sha256", "test-payment-secret")
    .update(JSON.stringify(body))
    .digest("hex");
try {
  // Refuse to touch an existing development server.
  for (const port of [5107, 5187]) {
    const net = await import("node:net");
    await new Promise((resolve, reject) => {
      const server = net.createServer();
      server.once("error", () =>
        reject(
          new Error(
            `Port ${port} is busy; stop the development server before testing`,
          ),
        ),
      );
      server.listen(port, "127.0.0.1", () => server.close(resolve));
    });
  }
  start(
    path.join(root, "scr/server/dist/index.js"),
    path.join(root, "scr/server"),
    {
      PORT: "5107",
      MONGO_URI: "",
      JWT_SECRET: "test-secret-at-least-thirty-two-characters",
      GEMINI_API_KEY: "",
      PAYMENT_WEBHOOK_SECRET: "",
    },
  );
  await waitFor(base + "/health");
  check(
    (await api("/health")).database === "disconnected",
    "health reports missing database",
  );
  for (const endpoint of [
    "/products",
    "/products/not-real",
    "/diamonds",
    "/recommendations/public",
  ]) {
    await api(endpoint, { status: 503 });
  }
  await api("/assistant", {
    method: "POST",
    body: { message: "Nhẫn bạc" },
    status: 503,
  });
  await api("/auth/register", { method: "POST", body: {}, status: 503 });
  check(true, "database outage returns 503 without sample data");
  const provinces = await api("/locations/provinces");
  check(
    provinces.length === 34,
    "shipping lists 34 post-merger provinces without database dependency",
  );
  const wards = await api("/locations/provinces/79/wards");
  check(
    wards.some((w) => w.code === "25747" && w.name === "Phường Thủ Dầu Một"),
    "merged Ho Chi Minh City includes Thu Dau Mot ward",
  );
  await api("/locations/provinces/invalid/wards", { status: 404 });

  const catalog = JSON.parse(
    await fs.readFile(
      path.join(root, "scr/server/src/data/catalog.json"),
      "utf8",
    ),
  ).map((p) => ({ ...p, images: [p.image] }));
  await new Promise((resolve) => {
    children[0].once("exit", resolve);
    children[0].kill();
  });

  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  start(
    path.join(root, "scr/server/dist/index.js"),
    path.join(root, "scr/server"),
    {
      PORT: "5107",
      MONGO_URI: mongo.getUri(),
      JWT_SECRET: "test-secret-at-least-thirty-two-characters",
      GEMINI_API_KEY: "",
      PAYMENT_WEBHOOK_SECRET: "test-payment-secret",
      BANK_NAME: "MIRA Test Bank",
      BANK_BIN: "970403",
      BANK_ACCOUNT_NO: "TEST-ACCOUNT",
      BANK_ACCOUNT_NAME: "MIRA TEST",
      QR_TEMPLATE: "",
    },
  );
  await waitFor(base + "/health", (body) => body.database === "mongodb");
  const credentials = {
    name: "Test Customer",
    email: "buyer@example.com",
    password: "Test123456",
    privacyAccepted: true,
  };
  const withoutConsent = await api("/auth/register", {
    method: "POST",
    body: { ...credentials, privacyAccepted: false },
    status: 400,
  });
  assert.equal(withoutConsent.code, "PRIVACY_CONSENT_REQUIRED");
  await api("/auth/register", {
    method: "POST",
    body: { ...credentials, password: "123" },
    status: 400,
  });
  const registered = await api("/auth/register", {
    method: "POST",
    body: credentials,
    status: 201,
  });
  await api("/auth/register", {
    method: "POST",
    body: credentials,
    status: 409,
  });
  await api("/auth/login", {
    method: "POST",
    body: { ...credentials, password: "incorrect" },
    status: 401,
  });
  const login = await api("/auth/login", {
    method: "POST",
    body: { email: " BUYER@EXAMPLE.COM ", password: credentials.password },
  });
  const token = login.token;
  check(
    login.user.role === "customer" && registered.token,
    "registration, duplicate and login validation",
  );
  await api("/auth/me", { status: 401 });
  await api("/auth/me", {
    method: "PATCH",
    token,
    body: { name: "Updated Customer", phone: "0901234567", role: "admin" },
  });
  const profile = await api("/auth/me", { token });
  check(
    profile.name === "Updated Customer" &&
      profile.role === "customer" &&
      !profile.password,
    "profile persists without role escalation",
  );
  await api("/products", { method: "POST", token, body: {}, status: 403 });
  await mongoose.connection
    .collection("users")
    .updateOne({ email: credentials.email }, { $set: { role: "admin" } });
  const adminLogin = await api("/auth/login", {
    method: "POST",
    body: credentials,
  });
  const admin = adminLogin.token;
  await api("/products", {
    method: "POST",
    token: admin,
    body: { name: "Invalid", price: -1 },
    status: 400,
  });
  const product = await api("/products", {
    method: "POST",
    token: admin,
    body: {
      name: "Test Ring",
      slug: "test-ring",
      featured: true,
      engravingAllowed: true,
      stone: "Không đính đá",
      category: "Nhẫn",
      material: "Vàng Trắng 18K",
      price: 20000000,
      salePrice: 18000000,
      stock: 10,
      sizes: ["12"],
      images: [catalog[0].images[0]],
    },
    status: 201,
  });
  check(
    (await api("/products?search=Test")).length === 1,
    "admin product creation and database search",
  );
  await api("/products/" + product._id, {
    method: "PUT",
    token: admin,
    body: { price: -1 },
    status: 400,
  });
  check(true, "product update validates price");
  check(
    (await api("/products/write-status", { method: "POST", token: admin }))
      .writable === true,
    "admin write preflight detects an accessible primary",
  );
  const savedDescription =
    "Description saved by the admin editing regression test";
  const editedProduct = await api("/products/" + product._id, {
    method: "PUT",
    token: admin,
    body: { description: savedDescription },
  });
  check(
    editedProduct.description === savedDescription &&
      (await api("/products/test-ring")).description === savedDescription,
    "admin product edits persist and return the confirmed updated document",
  );
  const body = {
    customer,
    items: [
      {
        product: product._id,
        quantity: 2,
        size: "12",
        price: 1,
        engraving: "MIRA",
      },
    ],
    subtotal: 1,
    total: 1,
    paymentMethod: "COD",
  };
  await api("/orders", {
    method: "POST",
    body: { ...body, customer: { ...customer, email: "" } },
    status: 400,
  });
  await api("/orders", {
    method: "POST",
    body: { ...body, items: [] },
    token,
    status: 400,
  });
  await api("/orders", {
    method: "POST",
    body: { ...body, items: [{ product: product._id, quantity: -1 }] },
    token,
    status: 400,
  });
  await api("/orders", {
    method: "POST",
    body: {
      ...body,
      items: [{ product: product._id, quantity: 11, size: "12" }],
    },
    token,
    status: 409,
  });
  await api("/orders", {
    method: "POST",
    body: {
      ...body,
      items: [{ product: product._id, quantity: 1, size: "99" }],
    },
    token,
    status: 400,
  });
  await api("/orders", {
    method: "POST",
    body: { ...body, customer: { ...customer, provinceCode: "01" } },
    token,
    status: 400,
  });
  await api("/orders", {
    method: "POST",
    body: { ...body, customer: { ...customer, addressLine: " " } },
    token,
    status: 400,
  });
  check(
    true,
    "order rejects mismatched ward/province and empty street address",
  );
  const order = await api("/orders", {
    method: "POST",
    body: { ...body, customer: { ...customer, email: "   " } },
    token,
    status: 201,
  });
  check(
    order.customer.email === "",
    "COD order accepts a blank optional email",
  );
  check(
    order.customer.address === customer.address &&
      order.customer.provinceCode === "79" &&
      order.customer.wardCode === "25747",
    "order stores composed address and administrative codes",
  );
  check(
    order.total === 36000000 &&
      order.items[0].price === 18000000 &&
      order.items[0].engraving === "MIRA",
    "server computes order price and preserves selection",
  );
  check(
    (await api("/products/test-ring")).stock === 8,
    "order reserves inventory",
  );
  const cancelOrder = await api("/orders", {
    method: "POST",
    body: {
      ...body,
      items: [{ product: product._id, quantity: 1, size: "12" }],
    },
    token,
    status: 201,
  });
  await api("/orders/" + cancelOrder._id + "/status", {
    method: "PATCH",
    token: admin,
    body: { status: "cancelled" },
  });
  check(
    (await api("/products/test-ring")).stock === 8,
    "cancellation restores inventory",
  );
  await api("/orders/" + cancelOrder._id + "/status", {
    method: "PATCH",
    token: admin,
    body: { status: "cancelled" },
    status: 400,
  });
  check(
    (await api("/orders/mine", { token })).length === 2,
    "customer sees own orders",
  );
  await api("/orders/" + order._id + "/status", {
    method: "PATCH",
    token,
    body: { status: "completed" },
    status: 403,
  });
  await api("/orders/" + order._id + "/status", {
    method: "PATCH",
    token: admin,
    body: { status: "completed" },
    status: 400,
  });
  await api("/orders/" + order._id + "/status", {
    method: "PATCH",
    token: admin,
    body: { status: "confirmed" },
  });
  check(true, "order permissions and valid transitions");
  await api("/payments/create/" + order._id, {
    method: "POST",
    token,
    status: 409,
  });
  const qrOrder = await api("/orders", {
    method: "POST",
    body: {
      ...body,
      customer: { ...customer, email: undefined },
      paymentMethod: "BANK_QR",
    },
    token,
    status: 201,
  });
  check(qrOrder.customer.email === "", "QR order accepts an omitted email");
  const payment = await api("/payments/create/" + qrOrder._id, {
    method: "POST",
    token,
  });
  check(payment.amount === qrOrder.total, "QR uses server order total");
  const paymentQr = new URL(payment.qrUrl);
  check(
    paymentQr.searchParams.get("amount") === String(qrOrder.total) &&
      paymentQr.searchParams.get("addInfo") === qrOrder.orderCode,
    "QR encodes the server total and exact transfer reference",
  );
  const webhook = {
    transactionId: "test-transfer-1",
    amount: qrOrder.total,
    content: qrOrder.orderCode,
    bankCode: "TEST",
  };
  await api("/payments/webhook", {
    method: "POST",
    body: webhook,
    status: 401,
  });
  await api("/payments/webhook", {
    method: "POST",
    body: webhook,
    headers: { "x-webhook-signature": sign(webhook) },
  });
  const duplicate = await api("/payments/webhook", {
    method: "POST",
    body: webhook,
    headers: { "x-webhook-signature": sign(webhook) },
  });
  check(
    duplicate.duplicate &&
      (await api("/payments/order/" + qrOrder._id, { token })).paymentStatus ===
        "PAID",
    "signed webhook and duplicate handling",
  );
  await api("/payments/create/" + qrOrder._id, {
    method: "POST",
    token,
    status: 409,
  });
  check(true, "paid order cannot be reset");
  await api("/behaviors", {
    method: "POST",
    token,
    body: { type: "VIEW", product: product._id },
    status: 201,
  });
  const recommendations = await api("/recommendations", { token });
  check(
    recommendations.products.length > 0 && recommendations.recommendationId,
    "behavior and personalized recommendations",
  );
  await api(
    "/recommendations/" + recommendations.recommendationId + "/feedback",
    { method: "POST", token, body: { clickedProduct: product._id } },
  );
  const other = await api("/auth/register", {
    method: "POST",
    body: { ...credentials, email: "other@example.com" },
    status: 201,
  });
  await api(
    "/recommendations/" + recommendations.recommendationId + "/feedback",
    {
      method: "POST",
      token: other.token,
      body: { purchased: true },
      status: 404,
    },
  );
  await api("/payments/order/" + qrOrder._id, {
    token: other.token,
    status: 404,
  });
  check(
    (await api("/orders/mine", { token: other.token })).length === 0,
    "customer data isolation",
  );
  check(
    (await api("/analytics", { token: admin })).paidOrders === 1 &&
      (await api("/audit", { token: admin })).length > 0,
    "analytics and audit records",
  );
  await api("/products/not-an-id", {
    method: "PUT",
    token: admin,
    body: { price: 1 },
    status: 400,
  });
  check(
    (await api("/health")).ok,
    "malformed database IDs do not crash server",
  );

  for (let run = 0; run < 2; run++) {
    const importer = start(
      path.join(root, "node_modules/tsx/dist/cli.mjs"),
      path.join(root, "scr/server"),
      { MONGO_URI: mongo.getUri() },
      ["src/scripts/seed-catalog.ts"],
    );
    await new Promise((resolve, reject) => {
      importer.once("error", reject);
      importer.once("exit", (code) =>
        code === 0 ? resolve() : reject(new Error("catalog import failed")),
      );
    });
  }
  check(
    (await api("/products/test-ring")).stock === 6,
    "additive catalog import is repeatable and preserves existing stock",
  );
  check((await api("/products")).length === 37, "catalog test fixtures loaded");
  const silverProduct = await api("/products/day-chuyen-bac-starlight");
  const silverOrder = await api("/orders", {
    method: "POST",
    token: other.token,
    status: 201,
    body: {
      customer,
      paymentMethod: "COD",
      items: [
        { product: silverProduct._id, quantity: 1, size: "40cm", price: 1 },
      ],
      total: 1,
    },
  });
  check(
    silverOrder.subtotal === 590000 &&
      silverOrder.shippingFee === 30000 &&
      silverOrder.total === 620000,
    "affordable jewelry has correct server price and delivery fee",
  );
  await api(`/orders/${silverOrder._id}/cancel`, {
    method: "PATCH",
    token,
    status: 404,
  });
  await api(`/orders/${silverOrder._id}/cancel`, {
    method: "PATCH",
    token: other.token,
  });
  check(
    (await api("/products/day-chuyen-bac-starlight")).stock ===
      silverProduct.stock,
    "customer cancellation restores inventory and respects ownership",
  );
  await api(`/orders/${silverOrder._id}/cancel`, {
    method: "PATCH",
    token: other.token,
    status: 400,
  });
  const vite = start(
    path.join(root, "node_modules/vite/bin/vite.js"),
    path.join(root, "scr/client"),
    { API_PROXY_TARGET: "http://127.0.0.1:5107" },
    ["--host", "127.0.0.1", "--port", "5187", "--strictPort"],
  );
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch("http://127.0.0.1:5187")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  browser = await chromium.launch({
    channel: process.env.TEST_BROWSER_CHANNEL || "chrome",
    headless: true,
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const illustrations = catalog.filter((p) => p.image.startsWith("/products/"));
  const assets = await Promise.all(
    illustrations.map((p) => fetch("http://127.0.0.1:5187" + p.image)),
  );
  check(
    illustrations.length === 20 &&
      assets.every(
        (response) =>
          response.ok &&
          response.headers.get("content-type")?.includes("image/svg+xml"),
      ),
    "20 jewelry illustrations load from local assets",
  );
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5187/products");
  await expect(
    page.getByRole("heading", { name: "Tất cả sản phẩm", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".shop-card")).toHaveCount(9);
  check(true, "dedicated Products page opens the full jewelry catalog");
  await expect(page.locator(".filters .filter-block > b")).toHaveText([
    "DANH MỤC",
    "CHẤT LIỆU KIM LOẠI",
    "LOẠI ĐÁ / ĐIỂM NHẤN",
    "NGÂN SÁCH TỐI ĐA",
  ]);
  await expect(page.locator(".shape-section")).toHaveCount(0);
  await expect(page.getByRole("slider")).toHaveCount(1);
  check(
    true,
    "catalog displays exactly the four requested filter groups without cuts",
  );
  await page.getByRole("checkbox", { name: "Bạc 925", exact: true }).click();
  await expect(
    page.getByRole("checkbox", { name: "Bạc 925", exact: true }),
  ).toBeChecked();
  await page
    .getByRole("slider", { name: "Ngân sách tối đa", exact: true })
    .evaluate((input) => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      ).set.call(input, "1000000");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
  await page.waitForURL(
    (url) => url.searchParams.get("maxPrice") === "1000000",
  );
  await expect(page.locator(".shop-card")).toHaveCount(9);
  await expect(page.locator(".shop-intro > div > b")).toHaveText("9");
  check(
    true,
    "maximum budget combines with material to show nine affordable silver products",
  );
  await page.getByRole("checkbox", { name: "Nhẫn", exact: true }).click();
  await expect(page.locator(".shop-card")).toHaveCount(2);
  await expect(
    page.getByRole("heading", { name: "Tất cả sản phẩm", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator(".shop-card")).toHaveCount(2);
  check(
    true,
    "category, material and maximum budget combine and persist on reload",
  );
  await page.getByRole("button", { name: "Đặt lại", exact: true }).click();
  await expect(page.locator(".active-filters")).toHaveCount(0);
  await expect(page.locator(".shop-card")).toHaveCount(9);
  check(true, "reset clears all catalog filters");
  await page.getByRole("checkbox", { name: "Bạc 925", exact: true }).click();
  await expect(
    page.getByRole("checkbox", { name: "Bạc 925", exact: true }),
  ).toBeChecked();
  await page.getByRole("checkbox", { name: "Vàng 14K", exact: true }).click();
  await expect(
    page.getByRole("checkbox", { name: "Bạc 925", exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Vàng 14K", exact: true }),
  ).toBeChecked();
  check(
    new URL(page.url()).searchParams.getAll("material").length === 2,
    "material checkboxes allow multiple selections",
  );
  await page.getByRole("button", { name: "Đặt lại", exact: true }).click();
  await expect(page.locator(".active-filters")).toHaveCount(0);
  await page
    .locator(".lux-nav")
    .getByRole("link", { name: "SẢN PHẨM", exact: true })
    .click();
  await expect(page.locator(".shop-card")).toHaveCount(9);
  check(
    new URL(page.url()).pathname === "/products",
    "header Products link opens the full catalog",
  );
  await fs.mkdir(path.join(root, "scr/test-data/results"), { recursive: true });
  await page.screenshot({
    path: path.join(root, "scr/test-data/results/products-desktop.png"),
    fullPage: true,
  });
  await page.goto("http://127.0.0.1:5187/shop");
  await page.locator(".shop-card").first().waitFor();
  check(true, "browser shop loads through Vite API proxy");
  await page.locator("#catalog-search").fill("Celeste");
  await page
    .getByRole("heading", { name: "Nhẫn Celeste", exact: true })
    .waitFor();
  // This heading can already exist before the filter update finishes rendering.
  await expect(page.locator(".shop-card")).toHaveCount(1);
  check(
    (await page.locator(".shop-card").count()) === 1,
    "browser catalog search",
  );
  await page.getByRole("button", { name: "Đặt lại", exact: true }).click();
  await page.getByRole("button", { name: "2", exact: true }).click();
  check(
    new URL(page.url()).searchParams.get("page") === "2",
    "browser pagination",
  );
  await page.goto("http://127.0.0.1:5187/shop?category=Bông%20tai");
  await page
    .getByRole("heading", { name: "Bông tai Pearl", exact: true })
    .waitFor();
  check(
    (await page.locator(".shop-card").count()) === 7,
    "browser category URL filter",
  );
  await page.goto("http://127.0.0.1:5187/shop?search=Test%20Ring");
  await page.getByRole("heading", { name: "Test Ring", exact: true }).waitFor();
  await page.getByRole("button", { name: "Yêu thích Test Ring" }).click();
  await page.goto("http://127.0.0.1:5187/wishlist");
  await page.getByRole("heading", { name: "Test Ring", exact: true }).waitFor();
  check(true, "wishlist saves and renders products");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.getByRole("heading", { name: "Test Ring", exact: true }).click();
  await page.getByRole("heading", { name: "Test Ring", exact: true }).waitFor();
  await expect
    .poll(() =>
      page
        .locator(".pd-product")
        .evaluate((el) => Math.round(el.getBoundingClientRect().top)),
    )
    .toBeLessThan(40);
  check(
    await page
      .locator(".pd-product")
      .evaluate((el) => document.activeElement === el),
    "product navigation focuses image and information at the top of the viewport",
  );
  check(
    (
      await page
        .locator(".pd-config h1")
        .evaluate((el) => getComputedStyle(el).fontFamily)
    ).includes("Be Vietnam Pro"),
    "product title uses the shared Vietnamese font",
  );
  const cartBeforeBuyNow = await page.evaluate(() =>
    localStorage.getItem("mira_cart"),
  );
  await page.locator(".pd-engraving input").fill("Browser test");
  await page.getByRole("button", { name: "MUA NGAY", exact: true }).click();
  await expect(page).toHaveURL(/\/checkout\?buyNow=1$/);
  check(
    (await page.evaluate(
      () => JSON.parse(sessionStorage.getItem("mira_buy_now")).engraving,
    )) === "Browser test" &&
      (await page.evaluate(() => localStorage.getItem("mira_cart"))) ===
        cartBeforeBuyNow,
    "buy now preserves engraving without adding to cart",
  );
  await page.evaluate(
    ({ token, user }) => {
      localStorage.setItem("mira_token", token);
      localStorage.setItem("mira_user", JSON.stringify(user));
    },
    { token, user: login.user },
  );
  await page.goto("http://127.0.0.1:5187/checkout?buyNow=1");
  await page.getByLabel("Họ và tên", { exact: true }).fill(customer.name);
  await page.getByLabel("Số điện thoại", { exact: true }).fill(customer.phone);
  const checkoutEmail = page.getByLabel("Email (không bắt buộc)", {
    exact: true,
  });
  await expect(checkoutEmail).not.toHaveAttribute("required");
  await checkoutEmail.fill("");
  const provinceSelect = page.getByLabel("Tỉnh / thành phố", { exact: true });
  const wardSelect = page.getByLabel("Phường / xã / đặc khu", { exact: true });
  await provinceSelect.click();
  await expect(page.locator(".province-control [role=option]")).toHaveCount(34);
  await expect(wardSelect).toBeDisabled();
  await provinceSelect.fill("ho chi");
  await provinceSelect.press("Enter");
  await wardSelect.fill("thu dau mot");
  await wardSelect.press("Enter");
  await expect(wardSelect).toHaveValue("Phường Thủ Dầu Một");
  await provinceSelect.fill("ha noi");
  await provinceSelect.press("Enter");
  await expect(wardSelect).toHaveValue("");
  await wardSelect.click();
  await expect(page.locator('[role="option"][id$="-00004"]')).toHaveCount(1);
  await expect(page.locator('[role="option"][id$="-25747"]')).toHaveCount(0);
  await wardSelect.press("Escape");
  check(
    true,
    "changing province resets ward and loads matching post-merger wards",
  );
  await page.getByLabel("Tỉnh / thành phố", { exact: true }).fill("ho chi");
    await page.getByRole("option", {name:/Hồ Chí Minh/}).click();
  await page.getByLabel("Phường / xã / đặc khu", { exact: true }).fill("thu dau mot");
  await page.getByRole("option", { name: "Phường Thủ Dầu Một", exact: true }).click();
  await page
    .getByLabel("Địa chỉ cụ thể", { exact: true })
    .fill(customer.addressLine);
  await page.getByRole("button", { name: /XÁC NHẬN ĐƠN HÀNG/ }).click();
  await page.waitForURL(/\/account(?:\?|$)/);
  check(
    (await api("/orders/mine", { token })).length === 4,
    "browser checkout creates order and navigates to account",
  );
  await page.goto("http://127.0.0.1:5187/shop?collection=bac");
  await page
    .getByRole("heading", { name: "Trang sức bạc", exact: true })
    .waitFor();
  await page.locator(".shop-card").first().waitFor();
  check(true, "silver jewelry collection opens");
  await page.getByRole("checkbox", { name: "Ngọc trai", exact: true }).click();
  await page
    .getByRole("heading", { name: "Dây chuyền ngọc trai Clair", exact: true })
    .waitFor();
  await expect(page.locator(".shop-card")).toHaveCount(4);
  check(true, "stone and collection filters combine");
  await page
    .getByRole("combobox", { name: "Sắp xếp" })
    .selectOption("price-asc");
  await expect(page.locator(".shop-card h3").first()).toHaveText(
    "Bông tai ngọc trai Nacre",
  );
  const firstCard = await page.locator(".shop-card h3").first().textContent();
  check(
    firstCard === "Bông tai ngọc trai Nacre",
    "price sorting works on pearl jewelry",
  );
  await page.goto("http://127.0.0.1:5187/product/bong-tai-ngoc-trai-nacre");
  await page
    .getByRole("heading", { name: "Bông tai ngọc trai Nacre", exact: true })
    .waitFor();
  await page.locator(".pd-main-image img").evaluate((img) => img.decode());
  check(
    (await page.locator(".pd-main-image img").getAttribute("src")) ===
      "/products/bong-tai-ngoc-trai-nacre.svg",
    "pearl earrings use their own illustration rather than a diamond ring photo",
  );
  check(
    (await page
      .locator(".product-specs")
      .getByText("Bạc 925", { exact: true })
      .count()) === 1 && (await page.locator(".pd-engraving").count()) === 0,
    "pearl earrings show silver material and no ring engraving",
  );
  await page.getByRole("button", { name: "MUA NGAY", exact: true }).click();
  await expect(page).toHaveURL(/\/checkout\?buyNow=1$/);
  await page.evaluate(() => {
    localStorage.removeItem("mira_token");
    localStorage.removeItem("mira_user");
  });
  await page.goto("http://127.0.0.1:5187/checkout?buyNow=1");
  await page.getByRole("link", { name: "Đăng nhập", exact: true }).click();
  await page.locator(".auth-form input[type=email]").fill("other@example.com");
  await page
    .locator(".auth-form input[type=password]")
    .fill(credentials.password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.waitForURL("**/checkout?buyNow=1");
  await expect(page.locator(".checkout-mini")).toHaveCount(1);
  check(true, "login returns to checkout with pearl item preserved");
  await page.getByLabel("Họ và tên", { exact: true }).fill(customer.name);
  await page.getByLabel("Số điện thoại", { exact: true }).fill(customer.phone);
  await page
    .getByLabel("Email (không bắt buộc)", { exact: true })
    .fill(customer.email);
  await page.getByLabel("Tỉnh / thành phố", { exact: true }).fill("ho chi");
    await page.getByRole("option", {name:/Hồ Chí Minh/}).click();
  await page.getByLabel("Phường / xã / đặc khu", { exact: true }).fill("thu dau mot");
  await page.getByRole("option", { name: "Phường Thủ Dầu Một", exact: true }).click();
  await page
    .getByLabel("Địa chỉ cụ thể", { exact: true })
    .fill(customer.addressLine);
  await page.getByRole("button", { name: /XÁC NHẬN ĐƠN HÀNG/ }).click();
  await page.waitForURL(/\/account(?:\?|$)/);
  check(
    (await api("/orders/mine", { token: other.token })).some((o) =>
      o.items.some((i) => i.name === "Bông tai ngọc trai Nacre"),
    ),
    "browser purchases pearl jewelry after login",
  );
  await page.evaluate(
    ({ token, user }) => {
      localStorage.setItem("mira_token", token);
      localStorage.setItem("mira_user", JSON.stringify(user));
    },
    { token, user: login.user },
  );
  const resumeOrder = await api("/orders", {
    method: "POST",
    body: {
      ...body,
      paymentMethod: "BANK_QR",
      items: [{ product: product._id, quantity: 1, size: "12" }],
    },
    token,
    status: 201,
  });
  await page.goto(`http://127.0.0.1:5187/checkout?order=${resumeOrder._id}`);
  await page.getByRole("heading", { name: "Hoàn tất thanh toán" }).waitFor();
  await expect(page.locator(".transfer-heading")).toContainText(
    resumeOrder.orderCode,
  );
  check(true, "pending bank payment can be resumed with empty cart");
  for (const route of [
    "/",
    "/shop?category=Nhẫn",
    "/products",
    "/login",
    "/register",
    "/advisor",
    "/ring-sizer",
    "/jewelry-quiz",
    "/for-you",
    "/diamond-dss",
    "/about",
    "/admin",
    "/missing",
    "/product/does-not-exist",
  ]) {
    await page.goto("http://127.0.0.1:5187" + route);
    await page.locator("h1:visible,h2:visible").first().waitFor();
  }
  check(
    errors.length === 0,
    `route smoke test without JavaScript errors: ${errors.join(", ")}`,
  );
  await fs.mkdir(path.join(root, "scr/test-data/results"), { recursive: true });
  await page.goto("http://127.0.0.1:5187/shop");
  await page.locator(".shop-card").first().waitFor();
  await page.screenshot({
    path: path.join(root, "scr/test-data/results/shop-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator(".shop-card").first().waitFor();
  await page.screenshot({
    path: path.join(root, "scr/test-data/results/shop-mobile.png"),
    fullPage: true,
  });
  const overflow = await page.evaluate(() => ({
    width: innerWidth,
    scroll: document.documentElement.scrollWidth,
    elements: [...document.querySelectorAll("body *")]
      .filter((e) => e.getBoundingClientRect().right > innerWidth + 1)
      .slice(0, 10)
      .map((e) => ({
        tag: e.tagName,
        cls: e.className,
        width: e.getBoundingClientRect().width,
      })),
  }));
  check(
    overflow.scroll <= overflow.width,
    `mobile shop has no horizontal overflow: ${JSON.stringify(overflow)}`,
  );
  for (const route of [
    "/",
    "/product/test-ring",
    "/product/charm-bac-co-bon-la",
    "/products",
    "/shop?collection=ngoc-trai",
    "/cart",
    "/checkout",
    "/account",
    "/login",
    "/advisor",
    "/ring-sizer",
    "/jewelry-quiz",
    "/diamond-dss",
  ]) {
    await page.goto("http://127.0.0.1:5187" + route);
    await page.locator("h1:visible,h2:visible").first().waitFor();
    await page.waitForTimeout(150);
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: innerWidth,
    }));
    check(
      widths.scroll <= widths.width,
      `mobile ${route} fits viewport: ${JSON.stringify(widths)}`,
    );
  }
  await page.evaluate(() => {
    localStorage.setItem("mira_cart", "broken");
    localStorage.setItem("mira_user", "broken");
  });
  await page.goto("http://127.0.0.1:5187/cart");
  await page
    .getByRole("heading", { name: "Giỏ hàng đang trống", exact: true })
    .waitFor();
  check(true, "corrupt cart storage recovers");
  const reviewPath = "/products/test-ring/reviews";
  const reviewBody = { rating: 5, comment: "Thiết kế đẹp, đeo thoải mái." };
  check(
    (await api(reviewPath)).total === 0,
    "public can read empty product reviews",
  );
  await api(reviewPath, { method: "POST", body: reviewBody, status: 401 });
  await api(reviewPath, {
    method: "POST",
    token: other.token,
    body: { ...reviewBody, user: login.user._id, order: order._id },
    status: 403,
  });
  await api(reviewPath, {
    method: "POST",
    token,
    body: reviewBody,
    status: 403,
  });
  check(
    !(await api(reviewPath, { token })).canReview,
    "pending, paid but uncompleted and cancelled purchases do not unlock reviews",
  );
  await api("/orders/" + order._id + "/status", {
    method: "PATCH",
    token: admin,
    body: { status: "shipping" },
  });
  await api(reviewPath, {
    method: "POST",
    token,
    body: reviewBody,
    status: 403,
  });
  await api("/orders/" + order._id + "/status", {
    method: "PATCH",
    token: admin,
    body: { status: "completed" },
  });
  check(
    (await api(reviewPath, { token })).canReview,
    "only completed purchase of the exact product unlocks reviews",
  );
  const pearlPath = "/products/bong-tai-ngoc-trai-nacre/reviews";
  await api(pearlPath, {
    method: "POST",
    token,
    body: reviewBody,
    status: 403,
  });
  await api("/products/no-such-product/reviews", { status: 404 });
  for (const invalid of [
    { rating: 0, comment: "a" },
    { rating: 6, comment: "a" },
    { rating: 3.5, comment: "a" },
    { rating: "5", comment: "a" },
    { rating: 5, comment: "   " },
    { rating: 5, comment: "a".repeat(2001) },
  ])
    await api(reviewPath, {
      method: "POST",
      token,
      body: invalid,
      status: 400,
    });
  check(
    true,
    "review validates rating and comment and blocks reviews for unpurchased products",
  );
  await page.evaluate(
    ({ token, user }) => {
      localStorage.setItem("mira_token", token);
      localStorage.setItem("mira_user", JSON.stringify(user));
    },
    { token, user: login.user },
  );
  await page.goto("http://127.0.0.1:5187/product/test-ring");
  await expect(
    page.getByRole("button", { name: "Gửi đánh giá", exact: true }),
  ).toBeVisible();
  await page.getByRole("radio", { name: "5 sao", exact: true }).check();
  await page
    .getByLabel("Nội dung đánh giá", { exact: true })
    .fill(reviewBody.comment);
  await page.getByRole("button", { name: "Gửi đánh giá", exact: true }).click();
  await expect(page.locator(".review-item")).toHaveCount(1);
  await expect(page.locator(".review-comment")).toHaveText(reviewBody.comment);
  await expect(
    page.getByRole("button", { name: "Gửi đánh giá", exact: true }),
  ).toHaveCount(0);
  check(
    true,
    "verified buyer submits review in browser and cannot submit a second review",
  );
  await api(reviewPath, {
    method: "POST",
    token,
    body: reviewBody,
    status: 409,
  });
  const publicReviews = await api(reviewPath);
  check(
    publicReviews.total === 1 &&
      publicReviews.average === 5 &&
      !publicReviews.canReview &&
      !publicReviews.reviews[0].user &&
      !publicReviews.reviews[0].order &&
      !publicReviews.reviews[0].email,
    "review average is real and public response hides private account/order data",
  );
  await page.reload();
  await expect(page.locator(".review-item")).toHaveCount(1);
  await expect(page.locator(".review-form")).toHaveCount(0);
  await page.evaluate(
    ({ token, user }) => {
      localStorage.setItem("mira_token", token);
      localStorage.setItem("mira_user", JSON.stringify(user));
    },
    { token: other.token, user: other.user },
  );
  await page.reload();
  await expect(page.locator(".review-item")).toHaveCount(1);
  await expect(page.locator(".review-eligibility")).toContainText(
    "đơn hàng chứa sản phẩm này đã hoàn tất",
  );
  await expect(page.locator(".review-form")).toHaveCount(0);
  await page.evaluate(() => {
    localStorage.removeItem("mira_token");
    localStorage.removeItem("mira_user");
  });
  await page.reload();
  await expect(page.locator(".review-item")).toHaveCount(1);
  await expect(page.locator(".review-eligibility a")).toHaveText("Đăng nhập");
  await expect(page.locator(".review-form")).toHaveCount(0);
  check(
    true,
    "non-buyers and guests can read existing reviews but never see the review form",
  );
  await page.screenshot({
    path: path.join(root, "scr/test-data/results/reviews-mobile.png"),
    fullPage: true,
  });
  // A second verified buyer exercises the unique index under concurrent requests.
  const otherUser = await mongoose.connection
    .collection("users")
    .findOne({ email: "other@example.com" });
  const otherOrder = await mongoose.connection.collection("orders").insertOne({
    user: otherUser._id,
    items: [{ product: new mongoose.Types.ObjectId(product._id) }],
    status: "completed",
    paymentStatus: "REFUNDED",
    orderCode: "REVIEW-FIXTURE",
  });
  await api(reviewPath, {
    method: "POST",
    token: other.token,
    body: reviewBody,
    status: 403,
  });
  await mongoose.connection
    .collection("orders")
    .updateOne(
      { _id: otherOrder.insertedId },
      { $set: { paymentStatus: "PAID" } },
    );
  const concurrentReviews = await Promise.all(
    [1, 2].map(() =>
      fetch(base + reviewPath, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${other.token}`,
        },
        body: JSON.stringify({ rating: 4, comment: "Chất liệu đẹp." }),
      }),
    ),
  );
  check(
    concurrentReviews
      .map((response) => response.status)
      .sort()
      .join(",") === "201,409" && (await api(reviewPath)).average === 4.5,
    "refunded purchase is rejected and concurrent submissions cannot duplicate a review",
  );
  check(errors.length === 0, "review browser flows have no JavaScript errors");
  await fs.writeFile(
    path.join(root, "scr/test-data/results/summary.json"),
    JSON.stringify(
      {
        checks,
        passed: true,
        scope: "Public APIs, isolated MongoDB integration and Chrome browser",
        screenshots: ["shop-desktop.png", "shop-mobile.png"],
      },
      null,
      2,
    ),
  );
  console.log(`\n${checks} checks passed.`);
} catch (error) {
  console.error(error);
  console.error(logs.slice(-10).join(""));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  await Promise.all(
    children
      .filter((child) => child.exitCode === null && child.signalCode === null)
      .map(
        (child) =>
          new Promise((resolve) => {
            child.once("exit", resolve);
            child.kill();
          }),
      ),
  );
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
}
