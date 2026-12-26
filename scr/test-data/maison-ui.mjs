import { createServer } from "vite";
import { chromium } from "@playwright/test";
import fs from "node:fs";
const products = JSON.parse(
  fs.readFileSync("scr/server/src/data/catalog.json", "utf8"),
).map((p, i) => ({ ...p, _id: "catalog-" + i, images: [p.image], stock: 20 }));
const server = await createServer({
  root: "scr/client",
  server: { host: "127.0.0.1", port: 0 },
});
await server.listen();
const browser = await chromium.launch({ channel: "chrome", headless: true });
const base = "http://127.0.0.1:" + server.httpServer.address().port;
try {
  fs.mkdirSync(".local-data", { recursive: true });
  for (const width of [1440, 390, 1120]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 900 },
      deviceScaleFactor: width === 390 ? 1 : 0.65,
    });
    page.on("pageerror", (err) =>
      console.log(page.url(), err.stack?.slice(0, 280)),
    );
    await page.route("**/api/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      return route.fulfill({
        json: path.includes("analytics")
          ? null
          : path === "/api/editorial/reviews"
            ? { rows: [], more: false }
            : path.includes("promotions/quote")
              ? {
                  items: [],
                  subtotal: 650000,
                  shippingFee: 30000,
                  total: 680000,
                }
              : path === "/api/products" || path === "/api/products/admin/all"
                ? products
                : path.includes("highlights")
                  ? { sales: [], reviews: [] }
                  : path.endsWith("/reviews")
                    ? { reviews: [], total: 0, average: 0 }
                    : path.startsWith("/api/products/")
                      ? products[0]
                      : [],
      });
    });
    await page.route("https://**/*", (r) => r.abort());
    for (const [name, url] of Object.entries({
      home: "/",
      shop: "/products",
      detail: "/product/" + products[0].slug,
      login: "/login",
      blog: "/blog",
      cart: "/cart",
      track: "/track",
      account: "/account",
      checkout: "/checkout",
      admin: "/admin",
    })) {
      if (width === 1120 && name !== "home") continue;
      if (name === "cart")
        await page.evaluate(
          (item) =>
            localStorage.setItem(
              "mira_cart",
              JSON.stringify([
                { ...item, size: "12", quantity: 1, image: item.images[0] },
              ]),
            ),
          products[0],
        );
      if (name === "admin")
        await page.evaluate(() => {
          localStorage.setItem("mira_token", "fixture");
          localStorage.setItem(
            "mira_user",
            JSON.stringify({ name: "MIRA", role: "admin" }),
          );
        });
      await page.goto(base + url);
      console.log(width, name);
      await page.waitForSelector("h1:visible,h2:visible", { timeout: 10000 });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(200);
      const over = await page.evaluate(() =>
        Array.from(document.querySelectorAll("body *"))
          .filter(
            (el) =>
              el.getBoundingClientRect().right > innerWidth + 4 &&
              el.getBoundingClientRect().width > 0 &&
              el.closest("main,header,footer") &&
              !el.closest(
                "nav,.category-tabs,.pd-thumbs,.admin-sidebar,.account-menu",
              ),
          )
          .slice(0, 5)
          .map((el) => el.className),
      );
      if (over.length) console.log(name, width, over);
      await page.screenshot({
        path: ".local-data/mira-" + name + width + ".jpg",
        quality: 82,
      });
    }
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
