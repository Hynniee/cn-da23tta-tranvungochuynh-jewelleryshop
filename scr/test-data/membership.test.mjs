process.env.SHOWCASE_STORAGE_PREFIX = "showcase";
import assert from "node:assert/strict";
import { once } from "node:events";
import mongoose from "mongoose";
import nodemailer from "nodemailer";
import { MongoMemoryServer } from "mongodb-memory-server";
Object.assign(process.env, {
  JWT_SECRET: "membership-test-secret-isolated",
  SMTP_HOST: "localhost",
  SMTP_USER: "test",
  SMTP_PASS: "test",
  MAIL_FROM: "test@example.invalid",
});
const messages = [];
nodemailer.createTransport = () => ({
  sendMail: async (message) => {
    messages.push(message);
    return { accepted: [message.to.address] };
  },
});
const mongo = await MongoMemoryServer.create({
  instance: { launchTimeout: 90000 },
});
let server;
try {
  await mongoose.connect(mongo.getUri());
  const { default: app } = await import("../server/dist/app.js");
  const { deliverMembershipMail } =
    await import("../server/dist/services/membership.service.js");
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const db = mongoose.connection.db;
  const api = async (path, token, body, method) => {
    const r = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/" + path,
      {
        method: method || (body ? "POST" : "GET"),
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body: JSON.stringify(body),
      },
    );
    const json = await r.json();
    return { status: r.status, json };
  };
  const register = async (email) =>
    (
      await api("auth/register", null, {
        name: "An",
        email,
        password: "isolated-pass",
        privacyAccepted: true,
      })
    ).json;
  const { token, user } = await register("member@example.org");
  assert.ok(token);
  const id = new mongoose.Types.ObjectId(user.id);
  const membership = async () => (await api("auth/me/membership", token)).json;
  assert.equal((await membership()).current.id, "bronze");
  const waitForSent = async (tier) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await db.collection("promotions").findOne({
        membershipUser: id, membershipTier: tier, mailSentAt: { $exists: true },
      })) return;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    assert.fail("No mail for " + tier);
  };
  await waitForSent("bronze");
  assert.equal(messages.length, 1);
  await db.collection("orders").insertMany(
    [
      ["completed", "PAID"],
      ["completed", "REFUNDED"],
      ["pending", "PAID"],
      ["completed", "UNPAID"],
    ].map(([status, paymentStatus], i) => ({
      user: id,
      orderCode: "T" + i,
      status,
      paymentStatus,
      total: 50030000,
      shippingFee: 30000,
      customer: { email: "shipping@example.org" },
    })),
  );
  await Promise.all([membership(), membership(), membership()]);
  await deliverMembershipMail();
  await waitForSent("diamond");
  const data = await membership();
  assert.equal(data.points, 5000);
  assert.equal(data.current.id, "diamond");
  assert.equal(data.vouchers.length, 2);
  assert.equal(messages.length, 2);
  assert.ok(messages.every((m) => m.to.address === user.email));
  assert.ok(
    data.vouchers.every((v) => messages.some((m) => m.text.includes(v.code))),
  );
  assert.deepEqual(data.vouchers.map(v => v.percent), [8, 2]);
  assert.ok(messages[1].text.includes(data.vouchers[0].code));
  const other = await register("other@example.invalid");
  const product = new mongoose.Types.ObjectId();
  await db.collection("products").insertOne({
    _id: product,
    name: "Bông tai",
    category: "Bông tai",
    price: 1000000,
    stock: 6,
    slug: "earrings",
  });
  const voucherCode = data.vouchers[0].code;
  const quote = (t) =>
    api("promotions/quote", t, {
      items: [{ product: String(product), quantity: 1 }],
      voucherCode,
    });
  assert.equal((await api("promotions/available", token)).json.length, 2);
  assert.equal((await api("promotions/available")).json.length, 0);
  assert.equal((await quote(token)).json.discountTotal, 80000);
  for (const t of [null, other.token])
    assert.equal((await quote(t)).status, 400);
  const order = {
    items: [{ product: String(product), quantity: 1 }],
    voucherCode,
    paymentMethod: "COD",
    customer: {
      name: "An",
      phone: "0901234567",
      provinceCode: "79",
      wardCode: "25747",
      addressLine: "12 Nguyễn Huệ",
    },
  };
  assert.equal((await api("orders", other.token, order)).status, 400);
  const placed = await api("orders", token, order);
  assert.equal(placed.status, 201, JSON.stringify(placed.json));
  assert.equal(placed.json.discountTotal, 80000);
  assert.equal((await api("orders", token, order)).status, 400);
  assert.equal((await quote(token)).status, 400);
  assert.equal((await membership()).vouchers[0].used, true);
  assert.equal((await api("promotions/available", token)).json.length, 1);
  await db
    .collection("promotions")
    .updateOne(
      { code: data.vouchers[1].code },
      { $set: { endsAt: new Date(0) } },
    );
  assert.equal((await membership()).vouchers[1].expired, true);
  await db
    .collection("users")
    .updateOne(
      { _id: new mongoose.Types.ObjectId(other.user.id) },
      { $set: { showcase: true, email: "catalog@example.org" } },
    );
  await db.collection("orders").insertOne({
    orderCode: "TEST",
    user: new mongoose.Types.ObjectId(other.user.id),
    total: 6000000,
    status: "completed",
    paymentStatus: "PAID",
  });
  const testAccountId = new mongoose.Types.ObjectId(other.user.id);
  await db.collection("showcase_users").insertMany([
    { _id: "profile", showcase: true, accountId: testAccountId },
    { _id: "unlinked", showcase: true },
    { _id: "wrong", showcase: true, accountId: id },
  ]);
  const purchase = {
    user: "profile",
    showcase: true,
    status: "completed",
    paymentStatus: "PAID",
    total: 14030000,
    shippingFee: 30000,
  };
  await db
    .collection("showcase_orders")
    .insertMany([
      { ...purchase },
      { ...purchase, paymentStatus: "REFUNDED" },
      { ...purchase, status: "cancelled" },
      { ...purchase, paymentStatus: "UNPAID" },
      { ...purchase, user: "wrong" },
      { ...purchase, user: "unlinked" },
    ]);
  const testAccount = await api("auth/me/membership", other.token);
  assert.equal(testAccount.json.current.id, "gold");
  assert.equal(testAccount.json.points, 2000);
  assert.equal(testAccount.json.vouchers.length, 2);
  assert.equal(
    (await api("auth/me/membership", other.token)).json.vouchers.length,
    2,
  );
  assert.equal(testAccount.json.emailEnabled, false);
  await deliverMembershipMail();
  assert.equal(messages.length, 2);
  const path = "customers/membership";
  assert.equal((await api(path, token)).status, 403);
  const adminId = new mongoose.Types.ObjectId();
  await db.collection("users").insertOne({
    _id: adminId,
    role: "admin",
    name: "Admin",
    email: "admin@example.invalid",
  });
  const jwt = (await import("jsonwebtoken")).default;
  const admin = jwt.sign(
    { role: "admin", id: String(adminId) },
    process.env.JWT_SECRET,
  );
  const initial = await api(path, admin);
  assert.equal(initial.status, 200, JSON.stringify(initial.json));
  const { tiers, revision, counts } = initial.json;
  assert.deepEqual(counts, { diamond: 1, gold: 1 });
  assert.equal(
    initial.json.members.find((m) => m._id === other.user.id).points,
    testAccount.json.points,
  );
  const filtered = await api(path + "?tier=diamond&search=member%40", admin);
  assert.equal(filtered.json.members.length, 1);
  assert.equal(filtered.json.members[0].points, 5000);
  assert.equal(filtered.json.members[0].vouchers.length, 2);
  assert.ok(filtered.json.members[0].vouchers.some((v) => v.used));
  assert.equal(
    (await api(path, token, { tiers, revision }, "PUT")).status,
    403,
  );
  tiers[1].points = 2500;
  assert.equal(
    (await api(path, admin, { tiers, revision }, "PUT")).status,
    400,
  );
  tiers[1].points = 400;
  tiers[3].percent = 10;
  assert.equal(
    (await api(path, admin, { tiers, revision }, "PUT")).status,
    200,
  );
  assert.equal(
    (await api(path, admin, { tiers, revision }, "PUT")).status,
    409,
  );
  const updated = await membership();
  assert.equal(updated.current.percent, 10);
  assert.equal(updated.vouchers[0].percent, 8);
  assert.equal(messages.length, 2);
  assert.equal(
    await db
      .collection("auditlogs")
      .countDocuments({ action: "UPDATE_MEMBERSHIP_PROGRAM" }),
    1,
  );
  console.log(
    "PASS membership admin permissions, totals, filters, validation, concurrent changes and existing vouchers",
  );
  // A previously queued batch must not send its lower tiers, even on retry.
  const promotions = db.collection("promotions");
  const diamond = await promotions.findOne({membershipUser:id,membershipTier:"diamond"});
  for (const tier of ["silver","gold"]) {
    await promotions.insertOne({...diamond,_id:new mongoose.Types.ObjectId(),code:"OLD-"+tier,
      membershipTier:tier,mailSentAt:null,mailDueAt:new Date(0)});
  }
  await Promise.all([deliverMembershipMail(),deliverMembershipMail()]);
  assert.equal(messages.length, 2);
  assert.equal(await promotions.countDocuments({membershipUser:id,mailDueAt:{ $exists:true }}),0);
  console.log("Membership, mail, ownership, redemption and expiry OK");
} finally {
  server?.close();
  await mongoose.disconnect();
  await mongo.stop();
}
