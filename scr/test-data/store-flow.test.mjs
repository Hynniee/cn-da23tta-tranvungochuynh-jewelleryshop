import { SMTPServer } from "smtp-server";
import assert from "node:assert/strict";
import { once } from "node:events";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { chromium, expect } from "@playwright/test";
import { createServer } from "vite";
import jwt from "jsonwebtoken";
process.env.JWT_SECRET = "local-isolated-test-only-no-external-services";
process.env.BANK_NAME = "Fixture";
process.env.BANK_BIN = "970403";
process.env.BANK_ACCOUNT_NO = "0000000000";
const mongo = await MongoMemoryServer.create();
let api,
  browser,
  web,
  mail = "";
const smtp = new SMTPServer({
  disabledCommands: ["STARTTLS"],
  allowInsecureAuth: true,
  onAuth(_, session, done) {
    done(null, { user: "fixture" });
  },
  onData(stream, _, done) {
    stream.on("data", (chunk) => {
      mail += chunk;
    });
    stream.on("end", done);
  },
});
smtp.listen(0, "127.0.0.1");
await once(smtp.server, "listening");
Object.assign(process.env, {
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: String(smtp.server.address().port),
  SMTP_USER: "fixture",
  SMTP_PASS: "fixture",
  SMTP_SECURE: "false",
  MAIL_FROM: "test@example.com",
});
try {
  await mongoose.connect(mongo.getUri());
  const { default: app } = await import("../server/dist/app.js");
  const { default: Product } = await import("../server/dist/models/Product.js");
  const { default: User } = await import("../server/dist/models/User.js");
  const { default: Review } = await import("../server/dist/models/Review.js");
  const { discountAmount, promotionInput } =
    await import("../server/dist/services/promotion.service.js");
  const { matchesSearch } =
    await import("../server/dist/services/catalog-search.js");
  for (const query of ["nh", "bac nh", "nhanbac", "nhanx", "nhna", "bạc"])
    assert(matchesSearch("Nhẫn bạc", query), query);
  assert(!matchesSearch("Nhẫn bạc", "vàng"));
  const promo = {
    name: "Test",
    code: "TIER",
    active: true,
    type: "voucher",
    discountType: "percent",
    allProducts: true,
    value: 5,
    minSubtotal: 0,
    tiers: [{ minSubtotal: 1000, value: 10 }],
    startsAt: new Date(Date.now() - 86400000).toISOString(),
    endsAt: new Date(Date.now() + 86400000).toISOString(),
  };
  assert.equal(discountAmount(999, promotionInput(promo)), 49);
  assert.equal(discountAmount(1000, promotionInput(promo)), 100);
  assert.throws(() =>
    promotionInput({ ...promo, tiers: [{ minSubtotal: 10, value: 120 }] }),
  );
  const product = await Product.create({
    name: "Nhẫn bạc",
    slug: "nhan-bac",
    material: "Bạc 925",
    category: "Nhẫn",
    sizes: ["12"],
    stock: 15,
    price: 650000,
    images: ["/mira-mark.svg"],
  });
  api = app.listen(0, "127.0.0.1");
  await once(api, "listening");
  const base = "http://127.0.0.1:" + api.address().port;
  async function call(
    path,
    body,
    status = 200,
    token = "",
    method = body ? "POST" : "GET",
  ) {
    const response = await fetch(base + "/api" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
    });
    const data = response.status === 204 ? null : await response.json();
    assert.equal(response.status, status, path + JSON.stringify(data));
    return data;
  }
  const customer = {
    name: "Test",
    phone: "0901234567",
    email: "Buyer@example.com",
    provinceCode: "79",
    wardCode: "25747",
    addressLine: "12 Nguyễn Huệ",
  };
  const items = [{ product: product.id, size: "12", quantity: 1 }];
  const order = await call(
    "/orders",
    { items, customer, paymentMethod: "COD" },
    201,
  );
  const proof = { phone: customer.phone, orderCode: order.orderCode };
  await call("/orders/lookup", { ...proof, phone: "0999999999" }, 404);
  assert.equal((await call("/orders/lookup", proof)).customer, undefined);
  const qr = await call(
    "/orders",
    { items, customer, paymentMethod: "BANK_QR" },
    201,
  );
  const contact = {email: "  BUYER@EXAMPLE.COM ", phone: customer.phone};
  const matches = await call("/orders/lookup", contact);
  assert.deepEqual(matches.orders.map(o=>o._id), [qr._id,order._id]);
  assert.ok(matches.orders.every(o=>!o.customer && !o.user));
  await call("/orders/lookup", {...contact,phone:"0999999999"},404);
  await call("/orders/lookup", {...contact,email:"other@example.com"},404);
  await call("/orders/lookup", {phone:customer.phone},404);
  await call("/payments/create/" + qr._id, proof, 404);
  const pay = await call("/payments/create/" + qr._id, {
    ...proof,
    orderCode: qr.orderCode,
  });
  assert(pay.qrUrl.includes(qr.orderCode));
  assert.equal(pay.amount, qr.total);
  const account = await call(
    "/auth/register",
    {
      name: "Test",
      email: customer.email,
      password: "test-only-123",
      privacyAccepted: true,
    },
    201,
  );
  const mine = () => call("/orders/mine", undefined, 200, account.token);
  assert.equal((await mine()).length, 0);
  await call("/orders/claim", {}, 200, account.token);
  const code = (await User.findById(account.user.id).select("+claimCode"))
    .claimCode;
  assert.match(code, /^[0-9]{6}$/);
  assert(mail.includes("buyer@example.com"));
  await call("/orders/claim", { code: "000000" }, 400, account.token);
  await call("/orders/claim", { code }, 200, account.token);
  assert.equal((await mine()).length, 2);
  await User.updateOne({_id:account.user.id},{$set:{phone:"0999999999"}});
  const changedPhone={...contact,phone:"0999999999"};
  await call("/orders/lookup",changedPhone,404);
  assert.equal((await call("/orders/lookup",changedPhone,200,account.token)).orders.length,2);
  await call("/orders/claim", { code }, 400, account.token);
  mail = "";
  await call("/orders/claim", { appointments: true }, 200, account.token);
  const appointmentCode = (await User.findById(account.user.id).select("+claimCode")).claimCode;
  assert(mail.includes("buyer@example.com"));
  assert(mail.replace(/=\r?\n/g, "").includes(appointmentCode));
  await call("/orders/claim", { appointments: true }, 429, account.token);
  await call("/orders/claim", { appointments: true, code: appointmentCode }, 200, account.token);
  console.log("PASS appointment OTP sent to account email, throttled and verified");
  const reply = await call("/assistant", {
    productSlug: product.slug,
    message: "Mẫu này giá bao nhiêu?",
  });
  assert.equal(reply.products[0].name, product.name);
  const staff = await User.create({
    email: "store-admin@example.com",
    name: "Admin",
    role: "admin",
    password: "fixture",
  });
  const admin = jwt.sign(
    { id: staff.id, role: "admin" },
    process.env.JWT_SECRET,
  );
  const favorite = "/auth/me/favorites/" + product.id;
  await call(favorite, undefined, 200, account.token, "PUT");
  assert.deepEqual(
    await call("/auth/me/favorites", undefined, 200, account.token),
    [product.id],
  );
  assert.deepEqual(await call("/auth/me/favorites", undefined, 200, admin), []);
  await call(favorite, undefined, 200, account.token, "DELETE");
  await call(
    "/orders/" + qr._id + "/refund",
    { reference: "REF-TEST" },
    409,
    admin,
    "PATCH",
  );
  await call(
    "/orders/" + qr._id + "/status",
    { status: "confirmed", confirmPayment: true },
    200,
    admin,
    "PATCH",
  );
  await call(
    "/orders/" + qr._id + "/status",
    { status: "cancelled", reason: "Khách đổi ý" },
    200,
    admin,
    "PATCH",
  );
  const refunded = await call(
    "/orders/" + qr._id + "/refund",
    { reference: "REF-TEST" },
    200,
    admin,
    "PATCH",
  );
  assert.equal(refunded.paymentStatus, "REFUNDED");
  await call(
    "/orders/" + qr._id + "/refund",
    { reference: "REF-TEST" },
    409,
    admin,
    "PATCH",
  );
  console.log(
    "PASS private wishlist, paid cancellation and duplicate refund protection",
  );
  const review = await Review.create({
    user: account.user.id,
    product: product._id,
    order: order._id,
    rating: 4,
    comment: "Đẹp",
  });
  await call("/editorial/reviews", undefined, 403, account.token);
  await call(
    "/editorial/reviews/" + review.id,
    { hidden: true },
    200,
    admin,
    "PATCH",
  );
  assert.equal((await call("/products/nhan-bac/reviews")).reviews.length, 0);
  await call(
    "/editorial/posts",
    { title: "Test", body: "Test", published: false },
    200,
    admin,
  );
  const guides = await call("/editorial/blog");
  assert.equal(guides.length,3);
  assert(!guides.some(g=>g.title==="Test"));
  await call("/editorial/posts",{...guides[0],published:false},200,admin);
  assert.equal((await call("/editorial/blog")).length,2);
  await call("/editorial/posts",{...guides[0],title:"Cập nhật"},200,admin);
  assert.equal((await call("/editorial/blog")).find(g=>g._id===guides[0]._id).title,"Cập nhật");
  console.log(
    "PASS isolated guest checkout, QR, account verification, reviews, blog, search, voucher tiers, advisor",
  );
  const banner = {
    title: "MIRA",
    accent: "Trang sức mới",
    description: "Giới thiệu",
    image: "/editorial/hero.jpg",
    destination: "/products",
  };
  await call("/editorial/banner", banner, 403, account.token, "PUT");
  await call("/editorial/banner", banner, 200, admin, "PUT");
  assert.equal((await call("/editorial/banner")).title, "MIRA");
  const { default: Promotion } =
    await import("../server/dist/models/Promotion.js");
  await Promotion.create({ ...promo, code: "PUBLIC", discoverable: true });
  await Promotion.create({ ...promo, code: "PRIVATE" });
  assert.deepEqual(
    (await call("/promotions/available")).map((v) => v.code),
    ["PUBLIC"],
  );
  console.log("PASS homepage management and public voucher selection");
  const email = customer.email;
  await call(
    "/auth/me/password",
    { current: "test-only-123", password: "new-password-456" },
    204,
    account.token,
    "PATCH",
  );
  await call("/auth/me", undefined, 401, account.token);
  const fresh = await call("/auth/login", {
    email,
    password: "new-password-456",
  });
  mail = "";
  await call("/auth/forgot-password", { email });
  for (let i = 0; i < 60 && !mail.includes("buyer@example.com"); i++)
    await new Promise((r) => setTimeout(r, 100));
  const body = mail
    .split(/\r?\n\r?\n/)
    .slice(1)
    .join("");
  const decoded = /Content-Transfer-Encoding: base64/i.test(mail)
    ? Buffer.from(body, "base64").toString()
    : body.replace(/=\r?\n/g, "");
  const otp = decoded.match(/\b[0-9]{6}\b/)?.[0];
  assert(otp, "Expected OTP in local SMTP message");
  const resetBody = { email, code: otp, password: "recovered-pass-123" };
  await call("/auth/reset-password", { ...resetBody, code: "000000" }, 400);
  await call("/auth/reset-password", resetBody, 204);
  await call("/auth/reset-password", resetBody, 400);
  await call("/auth/me", undefined, 401, fresh.token);
  await call("/auth/login", { email, password: resetBody.password });
  console.log(
    "PASS change password, SMTP reset, single use OTP and session revocation",
  );
  if (process.argv.includes("--ui")) {
    web = await createServer({
      root: "scr/client",
      server: { host: "127.0.0.1", port: 0, proxy: { "/api": base } },
    });
    await web.listen();
    const url = "http://127.0.0.1:" + web.httpServer.address().port;
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => console.error(e.message));
    await page.route("https://**/*", (route) => route.abort());
    await page.goto(url + "/products");
    await expect(page.locator(".admin-entry")).toHaveCount(0);
    await page.evaluate(
      (item) => localStorage.setItem("mira_cart", JSON.stringify([item])),
      {
        ...product.toObject(),
        _id: product.id,
        image: "/mira-mark.svg",
        quantity: 1,
        size: "12",
      },
    );
    await page.goto(url + "/checkout");
    const province = await page.getByLabel("Tỉnh / thành phố", { exact: true }).boundingBox();
    const ward = await page.getByLabel("Phường / xã / đặc khu", { exact: true }).boundingBox();
    assert.equal(province.y, ward.y);
    assert.equal(province.height, ward.height);
    console.log("PASS province and ward alignment");
    await page.getByPlaceholder("Nguyễn Hoàng Khánh").fill(customer.name);
    await page.locator("input[type=tel]").fill(customer.phone + "123");
    await page.locator("input[type=email]").first().fill(customer.email);
    await page.getByLabel("Tỉnh / thành phố", { exact: true }).fill("ho chi");
    await page.getByRole("option", {name:/Hồ Chí Minh/}).click();
    await page.getByLabel("Phường / xã / đặc khu", { exact: true }).fill("thu dau mot");
    await page.getByRole("option", { name: "Phường Thủ Dầu Một", exact: true }).click();
    const provinceField = page.getByLabel("Tỉnh / thành phố", { exact: true });
    const wardField = page.getByLabel("Phường / xã / đặc khu", { exact: true });
    await provinceField.fill("ha noi");
    await provinceField.press("Enter");
    await expect(wardField).toHaveValue("");
    await wardField.fill("thu dau mot");
    await expect(page.getByText("Không tìm thấy kết quả", { exact: true })).toBeVisible();
    await provinceField.fill("ho chi");
    await provinceField.press("Enter");
    await wardField.fill("thu dau mot");
    await wardField.press("Enter");
    await expect(wardField).toHaveValue("Phường Thủ Dầu Một");
    console.log("PASS changing province clears ward and keyboard search ignores accents");
    await page
      .getByLabel("Địa chỉ cụ thể", { exact: true })
      .fill(customer.addressLine);
    await page.reload();
    await expect(page.locator("input[type=tel]")).toHaveValue(customer.phone);
    await expect(
      page.getByLabel("Phường / xã / đặc khu", { exact: true }),
    ).toHaveValue("Phường Thủ Dầu Một");
    await page.getByRole("button", { name: /Chuyển khoản QR/ }).click();
    await page.locator(".place-order").click();
    await expect(page.locator(".transfer-actions a")).toHaveCount(0);
    await page.getByRole("button", { name: "Tôi đã chuyển khoản" }).click();
    await page.getByText("Mở lại mã QR").click();
    await expect(page.locator(".transfer-amount")).toBeVisible();
    await page.goto(url + "/track");
    await page.getByLabel("Email đặt hàng", { exact: true }).fill(customer.email);
    await page.getByLabel("Số điện thoại nhận hàng", { exact: true }).fill(customer.phone);
    await page.getByRole("button", { name: "Tra cứu", exact: true }).click();
    await expect(page.locator(".mira-panel > section")).toHaveCount(3);
    await page.getByText("Mở lại mã QR").first().click();
    await expect(page.locator(".transfer-amount")).toBeVisible();
    await page.goto(url + "/admin");
    await expect(page.getByText(/403 ·/)).toBeVisible();
    await page.evaluate((token) => {
      localStorage.setItem("mira_token", token);
      localStorage.setItem("mira_user", JSON.stringify({ role: "admin" }));
    }, admin);
    await page.goto(url + "/products");
    await page.locator(".admin-entry").click();
    await expect(page.locator(".order-pie")).toBeVisible();
    await page.locator(".compact-switch").click();
    await expect(page.locator(".admin-shell")).toHaveClass(/compact/);
    await page.goto(url + "/blog");
    await page.getByText("Một chiếc nhẫn vừa tay", { exact: true }).click();
    await expect(page.locator(".journal-story article")).toBeVisible();
    await page.goto(url + "/products");
    await page.locator(".lux-search input").fill("bac nh");
    await expect(page.locator(".search-preview a").first()).toContainText(
      "Nhẫn bạc",
    );
    await page.locator(".search-preview a").first().click();
    await expect(page.locator(".pd-config h1")).toHaveText("Nhẫn bạc");
    console.log(
      "PASS browser checkout, draft reload, QR recovery, admin access",
    );
  }
} finally {
  await browser?.close();
  await web?.close();
  smtp.close();
  api?.close();
  await mongoose.disconnect();
  await mongo.stop();
}
