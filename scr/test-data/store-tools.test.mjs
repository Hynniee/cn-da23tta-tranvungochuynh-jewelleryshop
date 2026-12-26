import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import { chromium, expect } from "@playwright/test";
import { createServer } from "vite";

process.env.JWT_SECRET = "isolated-support-test-secret-32-characters";
const root = fileURLToPath(new URL("../../", import.meta.url));
let mongo, server, vite, browser;
let checks = 0;
const check = (condition, label) => {
  assert.ok(condition, label);
  console.log("PASS", label);
  checks++;
};
try {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const { default: app } = await import("../server/dist/app.js");
  const { default: User } = await import("../server/dist/models/User.js");
  const bcrypt = (await import("bcryptjs")).default;
  const password = "example-password";
  const [buyer, administrator, manager] = await User.create([
    {
      name: "Khách thử",
      email: "client@example.test",
      password: await bcrypt.hash(password, 4),
    },
    {
      name: "Admin",
      role: "admin",
      email: "admin@example.test",
      password: "unused",
    },
    {
      name: "Manager",
      role: "manager",
      email: "manager@example.test",
      password: "unused",
    },
  ]);
  const sign = (user) =>
    jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET);
  const customer = sign(buyer),
    admin = sign(administrator);
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  async function api(
    url,
    { token = customer, method = "GET", body, status = 200 } = {},
  ) {
    const response = await fetch(`${base}/api${url}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json();
    assert.equal(
      response.status,
      status,
      `${method} ${url}: ${JSON.stringify(data)}`,
    );
    return data;
  }

  await api("/customers/" + buyer.id + "/lock", {
    token: sign(manager),
    method: "PATCH",
    body: { locked: true },
    status: 403,
  });
  await api("/customers/" + administrator.id + "/lock", {
    token: admin,
    method: "PATCH",
    body: { locked: true },
    status: 409,
  });
  check(true, "only administrators can lock customer accounts");
  process.env.API_PROXY_TARGET = base;
  vite = await createServer({
    configFile: path.join(root, "scr/client/vite.config.ts"),
    root: path.join(root, "scr/client"),
    server: { host: "127.0.0.1", port: 0 },
  });
  await vite.listen();
  const url = `http://127.0.0.1:${vite.httpServer.address().port}`;
  browser = await chromium.launch({ channel: "chrome", headless: true });
  async function session(user, accessToken, width = 1440) {
    const context = await browser.newContext({
      viewport: { width, height: 960 },
    });
    await context.addInitScript(
      ({ accessToken, user }) => {
        localStorage.setItem("mira_token", accessToken);
        localStorage.setItem("mira_user", JSON.stringify(user));
      },
      {
        accessToken,
        user: { name: user.name, email: user.email, role: user.role },
      },
    );
    return { context, page: await context.newPage() };
  }

  const { page } = await session(administrator, admin);
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const booking = await api("/appointments", {
    method: "POST",
    status: 201,
    body: {
      bookingToken: randomUUID(),
      date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
      time: "13:00",
      name: buyer.name,
      email: buyer.email,
      phone: "0912345678",
      salonId: "hcm",
      interest: "Trang sức bạc",
      budget: "Dưới 5 triệu",
      notes: "Hẹn buổi chiều",
    },
  });
  check(
    (await api("/appointments/mine")).length === 1 &&
      !(await api("/appointments/mine", { token: admin })).length,
    "appointment belongs to signed-in buyer",
  );
  await api("/appointments/mine/" + booking.code, {
    token: admin,
    method: "DELETE",
    status: 404,
  });
  check(
    (await api("/admin/notifications", { token: admin })).appointments.count ===
      1,
    "new booking creates badge",
  );
  await page.goto(url + "/admin?tab=appointments");
  await expect(page.locator(".bookings")).toContainText(booking.code);
  await expect
    .poll(
      async () =>
        (await api("/admin/notifications", { token: admin })).appointments
          .count,
    )
    .toBe(0);
  check(true, "opening appointments clears badge");
  await expect(page.locator(".booking-handling span")).toHaveText("Đang xử lý");
  await page.locator(".booking-handling button").click();
  await expect(page.locator(".booking-handling span")).toHaveText("Đã xử lý");
  await page.getByLabel("Lọc lịch hẹn").selectOption("processing");
  await expect(page.locator(".bookings article")).toHaveCount(0);
  await page.getByLabel("Lọc lịch hẹn").selectOption("processed");
  await expect(page.locator(".bookings article")).toHaveCount(1);
  check(
    (await api("/admin/notifications", { token: admin })).appointments.count ===
      0,
    "handling does not create another badge",
  );
  const shopper = (await session(buyer, customer, 390)).page;
  shopper.setDefaultTimeout(10000);
  await shopper.goto(url + "/account?tab=appointments");
  await expect(shopper.locator(".my-bookings .support-state")).toHaveText(
    "Đã xử lý",
  );
  await shopper.locator(".my-bookings article a").click();
  await expect(shopper.locator(".appointment-card textarea")).toHaveValue(
    "Hẹn buổi chiều",
  );
  await shopper.locator(".appointment-card textarea").fill("Xem nhẫn");
  await shopper.locator(".appointment-submit").click();
  await expect(shopper.locator(".my-bookings article")).toContainText(
    "Xem nhẫn",
  );
  check(
    (await api("/appointments/mine")).length === 1,
    "edit reuses appointment",
  );
  await expect(shopper.locator(".my-bookings .support-state")).toHaveText(
    "Đang xử lý",
  );
  await shopper.getByText("Xóa lịch hẹn", { exact: true }).click();
  await shopper.getByText("Xác nhận xóa", { exact: true }).click();
  await expect(shopper.locator(".my-bookings article")).toHaveCount(0);
  check(
    !(await api("/appointments/mine")).length,
    "confirmed deletion removes own booking",
  );
  const examples = Array.from({ length: 23 }, (_, i) => ({
    _id: String(i + 1),
    orderCode: "ORD" + (i + 1),
    createdAt: new Date().toISOString(),
    total: 500000,
    items: [],
    customer: { name: "Test", email: buyer.email },
    status: "completed",
    paymentMethod: "COD",
    paymentStatus: "PAID",
  }));
  await shopper.route("**/api/orders/lookup", (r) =>
    r.fulfill({ json: { orders: examples.slice(0, 2) } }),
  );
  await shopper.goto(url + "/track");
  await shopper.locator(".mira-panel input[type=email]").fill(buyer.email);
  await shopper.locator(".mira-panel input[type=tel]").fill("0912345678");
  await shopper.locator(".mira-panel form button").click();
  await expect(shopper.locator(".lookup-number")).toHaveText([
    "Đơn 1",
    "Đơn 2",
  ]);
  check(true, "mobile lookup numbers separate order cards");
  await shopper.goto(url + "/");
  const cards = shopper.locator(".category-grid .cat-card img");
  await expect(cards).toHaveCount(4);
  for (const image of await cards.all()) {
    await image.scrollIntoViewIfNeeded();
    await image.evaluate((img) => img.decode());
    await expect(image).toHaveAttribute("src", /discover-.*[.]webp$/);
  }
  check(true, "four discovery photos load on mobile");
  await shopper.setViewportSize({ width: 1440, height: 900 });
  await shopper.goto(url + "/account");
  const tierTitle = shopper.locator(".member-summary strong");
  await expect(tierTitle).toHaveCSS("font-family", /Noto Serif/);
  await shopper.evaluate(() => document.fonts.ready);
  check(
    await tierTitle.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth &&
        document.fonts.check('26px "Noto Serif"', "ĐỒNG"),
    ),
    "Vietnamese membership font loads",
  );
  await shopper
    .locator(".member-summary")
    .screenshot({ path: path.join(root, ".local-data/tier-check.png") });
  await shopper.route("**/api/products", (r) =>
    r.fulfill({
      json: [
        {
          _id: "1",
          slug: "nhan",
          name: "Nhẫn vàng",
          price: 1000000,
          stock: 1,
          category: "Nhẫn",
          images: [],
          sizes: [],
          material: "Vàng",
          stone: "Đá CZ",
        },
      ],
    }),
  );
  await shopper.goto(url + "/shop?search=zzzzzzzzzzzzzz");
  const reset = shopper.getByRole("button", {
    name: "Đặt lại bộ lọc",
    exact: true,
  });
  await expect(reset).toBeVisible();
  await reset.screenshot({
    path: path.join(root, ".local-data/reset-check.png"),
  });
  await reset.click();
  await expect(shopper.locator(".shop-grid")).toBeVisible();
  check(true, "reset restores the catalog from an empty result");
  const bars = shopper.locator(".price-bars button");
  await expect(bars).toHaveCount(1);
  await expect(bars.first()).toHaveAttribute("title", /1 sản phẩm/);
  await bars.first().click();
  await expect(shopper.locator("#budget-max")).toHaveValue("1000000");
  check(
    true,
    "empty price bins are omitted and populated bars retain their price",
  );
  await shopper.close();
  const guestBooking = await api("/appointments", {
    method: "POST",
    token: null,
    status: 201,
    body: { ...booking, bookingToken: randomUUID() },
  });
  check(
    !(await api("/appointments/mine")).length,
    "guest appointment stays private before verification",
  );
  await User.updateOne(
    { _id: buyer.id },
    {
      $set: { claimCode: "352810", claimExpiry: new Date(Date.now() + 60000) },
    },
  );
  await api("/orders/claim", {
    method: "POST",
    body: { appointments: true, code: "352810" },
  });
  check(
    (await api("/appointments/mine"))[0]?.code === guestBooking.code,
    "verified email links earlier guest appointment",
  );
  const products = Array.from({ length: 23 }, (_, i) => ({
    _id: String(i + 1),
    name: "Nhẫn vàng đính đá cao cấp mẫu " + (i + 1),
    slug: "nhan-vang-" + i,
    category: "Nhẫn cưới",
    price: 12500000,
    stock: i + 1,
    images: [],
    sizeStocks: [],
  }));
  await page.route("**/api/products/admin/all", (r) =>
    r.fulfill({ json: products }),
  );
  await page.goto(url + "/admin?tab=products");
  const productRows = page.locator(".product-admin-table .table-row");
  await expect(productRows).toHaveCount(10);
  await page.getByRole("button", { name: "Trang cuối", exact: true }).click();
  await expect(productRows).toHaveCount(3);
  await page.getByPlaceholder("Tìm theo tên sản phẩm...").fill("mẫu 12");
  await expect(productRows).toHaveCount(1);
  await page.getByPlaceholder("Tìm theo tên sản phẩm...").clear();
  await expect(productRows).toHaveCount(10);
  for (const width of [1440, 1024, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const bounds = await page.locator(".admin-pager").evaluate((nav) => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      buttons: nav.scrollWidth - nav.clientWidth,
    }));
    check(
      bounds.overflow <= 1 && bounds.buttons <= 1,
      "product list fits " + width + " " + JSON.stringify(bounds),
    );
  }
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.unroute("**/api/products/admin/all");
  const pattern = /\/api\/orders(\?.*)?$/;
  await page.route(pattern, (r) => r.fulfill({ json: examples }));
  await page.goto(url + "/admin?tab=orders");
  await expect(page.locator(".order-admin-table .table-row")).toHaveCount(10);
  await page.locator(".admin-pager button").last().click();
  await expect(page.locator(".order-admin-table .table-row")).toHaveCount(3);
  check(true, "23 orders display over three pages");
  await page.unroute(pattern);
  await page.goto(url + "/admin?tab=customers");
  await page.getByText("Xem hồ sơ", { exact: true }).click();
  await page.getByText("Khóa tài khoản", { exact: true }).click();
  await page.getByText("Xác nhận khóa", { exact: true }).click();
  await expect(
    page.getByText("Tài khoản đã khóa", { exact: true }),
  ).toBeVisible();
  const login = (status) =>
    api("/auth/login", {
      method: "POST",
      token: null,
      body: { email: buyer.email, password },
      status,
    });
  await login(403);
  await api("/auth/me", { status: 401 });
  await page.getByText("Mở khóa tài khoản", { exact: true }).click();
  await page.getByText("Xác nhận mở khóa", { exact: true }).click();
  await expect(page.getByText("Tài khoản đang hoạt động")).toBeVisible();
  await api("/auth/me", { status: 401 });
  await login(200);
  check(true, "account lock stops login, unlock requires fresh session");
  await page.goto(url + "/admin?tab=blog");
  const editor = page.locator(".journal-desk form");
  await editor.locator('input[maxlength="150"]').fill("Ảnh bìa mới");
  await editor.locator("textarea").fill("Nội dung kiểm tra tải ảnh bìa");
  await editor
    .locator("input[type=file]")
    .setInputFiles(path.join(root, "scr/client/public/editorial/rings.jpg"));
  await expect(editor.locator("img")).toHaveAttribute(
    "src",
    /^\/api\/uploads\/covers\//,
  );
  await editor.locator("input[type=checkbox]").check();
  await editor.getByText("Lưu bài viết").click();
  await expect(page.getByText("Xem bài đã đăng")).toBeVisible();
  const post = (await api("/editorial/blog", { token: null })).find(
    (p) => p.title === "Ảnh bìa mới",
  );
  await page.goto(url + "/blog/" + post._id);
  await expect
    .poll(() =>
      page
        .locator(".journal-story img")
        .first()
        .evaluate((img) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  check(true, "uploaded cover persists on public post");
  await page.goto(url + "/admin?tab=promotions");
  await page
    .getByRole("button", { name: /^\+ Thêm / })
    .first()
    .click();
  const date = page.locator(".mira-date-field input").first();
  await date.click();
  const calendar = page.locator(".mira-calendar[open]");
  await calendar.locator('[aria-label="Giờ"]').selectOption("15");
  await calendar.locator('[aria-label="Phút"]').selectOption("07");
  await calendar.getByText("Áp dụng").click();
  await expect(date).toHaveValue(/T15:07$/);
  check(true, "24-hour promotion calendar commits selected time");
  await page.goto(url + "/appointments");
  await page.setViewportSize({ width: 360, height: 800 });
  await date.click();
  await calendar.getByText("Hôm nay").click();
  await expect(date).toHaveValue(await date.getAttribute("min"));
  check(true, "appointment calendar applies minimum permitted day");
  await page.goto(url + "/account");
  await date.click();
  await calendar.getByLabel("Năm", { exact: true }).selectOption("2000");
  await calendar.getByLabel("Tháng", { exact: true }).selectOption("1");
  await calendar.getByLabel("29/02/2000", { exact: true }).click();
  await expect(date).toHaveValue("2000-02-29");
  check(true, "birthday accepts a leap day from year and month menus");
  await page.goto(url + "/about");
  for (const width of [320, 390, 768, 980, 1440]) {
    await page.setViewportSize({ width, height: 860 });
    await page.locator("#about-title").waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.ok(
      await page
        .locator("#about-title")
        .evaluate(
          (h) =>
            h.scrollWidth <= h.clientWidth + 1 &&
            h.offsetHeight < parseFloat(getComputedStyle(h).lineHeight) * 2.1,
        ),
      String(width),
    );
  }
  check(
    !errors.length,
    "banner fits five widths without page errors " + errors.join(" "),
  );
  const db = mongoose.connection.db;
  const many = Array.from({ length: 22 }, (_, i) => i);
  await db.collection("users").insertMany(
    many.map((i) => ({
      role: "customer",
      email: "sample" + i + "@example.test",
      name: "Khách " + i,
    })),
  );
  await db.collection("reviews").insertMany(
    [...many, 22].map((i) => ({
      user: buyer._id,
      product: new mongoose.Types.ObjectId(),
      order: new mongoose.Types.ObjectId(),
      rating: 5,
      comment: "Review " + i,
      createdAt: new Date(),
    })),
  );
  await db.collection("appointments").insertMany(
    many.map((i) => ({
      ...booking,
      code: "BOOK-" + i,
      accessTokenHash: randomUUID(),
      updatedAt: new Date(Date.now() + i),
      createdAt: new Date(),
      startsAt: new Date(booking.startsAt),
    })),
  );
  for (const [tab, selector] of [
    ["membership", ".decision-table tbody tr"],
    ["reviews", ".editorial article"],
    ["appointments", ".bookings article"],
  ]) {
    await page.goto(url + "/admin?tab=" + tab);
    await expect(page.locator(selector)).toHaveCount(10);
    if (tab === "appointments")
      await expect
        .poll(
          async () =>
            (await api("/admin/notifications", { token: admin })).appointments
              .count,
        )
        .toBe(13);
    await page.locator(".admin-pager button").last().click();
    await expect(page.locator(selector)).toHaveCount(3);
    check(true, tab + " paginates 23 records into 10/10/3");
  }
  await page.getByLabel("Tìm lịch hẹn").fill("BOOK-21");
  await expect(page.locator(".bookings article")).toHaveCount(1);
  await expect(page.locator(".bookings article")).toContainText("BOOK-21");
  check(true, "search across appointment pages resets page");
} finally {
  await browser?.close();
  await vite?.close();
  if (server) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
  await mongo?.stop();
}
