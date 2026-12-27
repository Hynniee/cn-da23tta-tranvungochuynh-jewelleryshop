import assert from "node:assert/strict";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { MongoMemoryServer } from "mongodb-memory-server";
import { chromium, expect } from "@playwright/test";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import express from "express";
process.env.JWT_SECRET = "isolated-categories-test-only-local-secret";
const mongo = await MongoMemoryServer.create();
let server, browser;
try {
  await mongoose.connect(mongo.getUri());
  const { default: app } = await import("../server/dist/app.js");
  const { default: User } = await import("../server/dist/models/User.js");
  const root = fileURLToPath(new URL("../client/dist/", import.meta.url));
  const web = express();
  web.use(express.static(root));
  web.get(["/admin", "/shop", "/products", "/product/:slug"], (_, res) =>
    res.sendFile("index.html", { root }),
  );
  web.use(app);
  server = web.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const [admin, customer, manager] = await Promise.all(
    ["admin", "customer", "manager"].map(async (role) => {
      const user = await User.create({
        email: role + "@example.com",
        role,
        name: role,
        password: "unused",
      });
      const id = String(user._id);
      return {
        user: { role, name: role, id },
        token: jwt.sign({ role, id }, process.env.JWT_SECRET),
      };
    }),
  );
  async function api(path, method, body, status, actor = admin) {
    const r = await fetch(base + "/api/" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(actor ? { Authorization: "Bearer " + actor.token } : {}),
      },
      body: JSON.stringify(body),
    });
    const result = r.status === 204 ? null : await r.json();
    assert.equal(
      r.status,
      status,
      method + " " + path + " " + JSON.stringify(result),
    );
    return result;
  }
  await api("categories", "POST", { name: "ABC" }, 401, null);
  await api("categories", "POST", { name: "ABC" }, 403, customer);
  await api("categories", "POST", { name: " nhẫn " }, 409);
  await api("categories", "POST", { name: "   " }, 400);
  await api("categories/Nhẫn", "DELETE", undefined, 409);
  const builtin = await api(
    "categories/Nhẫn",
    "PATCH",
    { name: "Nhẫn thời trang" },
    200,
    manager,
  );
  assert.equal(builtin.key, "Nhẫn");
  console.log("PASS permissions, validation and fixed system keys");
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(({ user, token }) => {
    localStorage.setItem("mira_user", JSON.stringify(user));
    localStorage.setItem("mira_token", token);
  }, admin);
  await page.goto(base + "/admin");
  const nav = page.locator(".admin-nav");
  const clickTab = (name) =>
    nav.getByRole("button", { name, exact: true }).click({ timeout: 7000 });
  await clickTab("Danh mục");
  const panel = page.locator(".category-manager");
  await expect(panel).toContainText("Nhẫn thời trang");
  await expect(panel).not.toContainText("Hệ thống");
  await panel.locator("#category-name").fill("Trâm cài");
  await panel.getByText("Thêm danh mục", { exact: true }).click();
  await panel
    .getByRole("button", { name: "Sửa Trâm cài" })
    .click({ timeout: 5000 });
  await panel.locator("#category-name").fill("Trâm cài áo");
  await panel.getByText("Lưu thay đổi").click();
  await expect(
    panel.getByRole("button", { name: "Ẩn Trâm cài áo" }),
  ).toBeVisible();
  await page.getByRole("searchbox", { name: "Tìm danh mục" }).fill("trâm");
  await expect(panel.locator(".cat-line:not(.cat-head)")).toHaveCount(1);
  if (process.env.CATEGORY_SCREENSHOTS)
    await page.screenshot({ path: ".local-data/category-desktop.png" });
  await api("categories", "POST", { name: "trâm  cài áo" }, 409);
  await clickTab("Sản phẩm");
  await page
    .getByText("THÊM SẢN PHẨM", { exact: true })
    .click({ timeout: 6000 });
  const select = page.locator('select[aria-label="Danh mục"]');
  await select.selectOption({ label: "Trâm cài áo" }, { timeout: 6000 });
  assert.equal(await select.inputValue(), "Trâm cài");
  const product = {
    name: "Trâm hoa",
    slug: "tram-hoa",
    category: "Trâm cài",
    material: "Vàng",
    stock: 3,
    price: 500000,
    images: ["/placeholder.svg"],
  };
  await api("products", "POST", { ...product, category: "Không tồn tại" }, 400);
  const item = await api("products", "POST", product, 201);
  await api("categories/Trâm cài", "DELETE", undefined, 409);
  await page.goto(base + "/shop");
  const filter = page
    .locator(".filter-options")
    .getByText("Trâm cài áo", { exact: true });
  await expect(filter).toBeVisible();
  await filter.click();
  await expect(
    page.getByRole("heading", { name: "Trâm cài áo", exact: true }),
  ).toBeVisible();
  await expect(page.locator("main")).toContainText("Trâm hoa");
  console.log(
    "PASS create, rename, product editor, assignment, shop filter and deletion guard",
  );
  await page.goto(base + "/admin?tab=categories");
  await expect(
    panel.getByRole("button", { name: "Xóa Trâm cài áo" }),
  ).toBeDisabled();
  await panel.getByRole("button", { name: "Ẩn Trâm cài áo" }).click();
  await expect(
    panel.getByRole("button", { name: "Hiện Trâm cài áo" }),
  ).toBeVisible();
  await page.goto(base + "/shop");
  await expect(
    page
      .locator(".filter-options")
      .getByText("Nhẫn thời trang", { exact: true }),
  ).toBeVisible();
  await expect(filter).toHaveCount(0);
  await expect(page.locator("main")).toContainText("Trâm hoa");
  await api("products/" + item._id, "DELETE", undefined, 204);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + "/admin?tab=categories");
  await panel.getByRole("searchbox").fill("tram cai ao", { timeout: 6000 });
  await expect(panel.locator(".cat-line:not(.cat-head)")).toHaveCount(1);
  if (process.env.CATEGORY_SCREENSHOTS)
    await page.screenshot({ path: ".local-data/category-mobile.png" });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await panel
    .getByRole("button", { name: "Xóa Trâm cài áo" })
    .click({ timeout: 5000 });
  await panel.getByText("Xác nhận", { exact: true }).click();
  await expect(panel).toContainText("Không tìm thấy danh mục");
  assert.ok(
    !(await api("categories", "GET", undefined, 200, null)).some(
      (r) => r.key === "Trâm cài",
    ),
  );
  assert.deepEqual(errors, []);
  console.log("PASS visibility, mobile search, confirmation and deletion");
} finally {
  await browser?.close();
  server?.close();
  await mongoose.disconnect();
  await mongo.stop();
}
