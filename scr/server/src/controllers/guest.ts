import Appointment from "../models/Appointment.js";
import { refreshMembership } from "../services/membership.service.js";
import type { RequestHandler } from "express";
import { randomInt } from "node:crypto";
import User from "../models/User.js";
import Order from "../models/Order.js";
import type { AuthRequest } from "../middleware/auth.js";
import { otpConfigured, sendOtp } from "../services/otp.js";

export function lookupFields(body: any) {
  const orderCode = String(body?.orderCode || "")
    .trim()
    .toUpperCase();
  const phone = String(body?.phone || "").trim();
  if (!/^MIRA[A-Z0-9]{6,32}$/.test(orderCode) || !/^0\d{9}$/.test(phone))
    return null;
  return { orderCode, "customer.phone": phone };
}
const publicOrderFields =
  "orderCode status paymentStatus paymentMethod total items.name items.quantity items.size createdAt";
export const lookup: RequestHandler = async (req: AuthRequest, res) => {
  res.set("Cache-Control", "private, no-store");
  // A post-checkout link still identifies one order by its stored receipt.
  if (req.body?.orderCode && !req.body?.email) {
    const fields = lookupFields(req.body);
    const order =
      fields && (await Order.findOne(fields).select(publicOrderFields).lean());
    if (order) return res.json(order);
  } else {
    const email =
      typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const phone =
      typeof req.body?.phone === "string" ? req.body.phone.trim() : "";
    const before = req.body?.before;
    if (
      email.length <= 254 &&
      /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) &&
      /^0\d{9}$/.test(phone) &&
      (before === undefined ||
        (typeof before === "string" && /^[a-f0-9]{24}$/.test(before)))
    ) {
      const ownProfile =
        req.user && (await User.exists({ _id: req.user.id, email, phone }));
      const contact = { "customer.email": email, "customer.phone": phone };
      const rows = await Order.find({
        ...(ownProfile ? { $or: [contact, { user: req.user!.id }] } : contact),
        ...(before ? { _id: { $lt: before } } : {}),
      })
        .select(publicOrderFields)
        .sort({ _id: -1 })
        .limit(11)
        .lean();
      if (rows.length || before)
        return res.json({
          orders: rows.slice(0, 10),
          next: rows.length > 10 ? rows[9]._id : null,
        });
    }
  }
  return res.status(404).json({
    message:
      "Không tìm thấy đơn hàng. Vui lòng kiểm tra email và số điện thoại nhận hàng.",
  });
};
export async function attachOrders(id: string, email: string) {
  const result = await Order.updateMany(
    { user: null, "customer.email": email },
    { $set: { user: id } },
  );
  await refreshMembership(id);
  return result;
}
export const claim: RequestHandler = async (req: AuthRequest, res) => {
  const id = req.user!.id;
  const user = await User.findById(id).select("email");
  if (!user) return res.sendStatus(403);
  if (req.body.code !== undefined) {
    const code = String(req.body.code);
    if (
      !/^\d{6}$/.test(code) ||
      !(await User.findOneAndUpdate(
        {
          _id: id,
          email: user.email,
          claimCode: code,
          claimExpiry: { $gt: new Date() },
        },
        { $unset: { claimCode: 1, claimExpiry: 1 } },
      ))
    )
      return res
        .status(400)
        .json({ message: "Mã xác minh không đúng hoặc đã hết hạn." });
    if (req.body.appointments === true) {
      const result = await Appointment.updateMany(
        { owner: null, email: user.email.toLowerCase() },
        { $set: { owner: id } },
        { timestamps: false },
      );
      return res.json({
        message: "Đã liên kết " + result.modifiedCount + " lịch hẹn.",
      });
    }
    const result = await attachOrders(id, user.email);
    return res.json({
      message: "Đã liên kết " + result.modifiedCount + " đơn hàng.",
    });
  }
  if (!otpConfigured())
    return res.status(503).json({
      message:
        req.body.appointments === true
          ? "Tạm thời chưa thể gửi mã xác minh lịch hẹn. Vui lòng thử lại sau."
          : "Tạm thời chưa thể gửi mã xác minh. Bạn có thể tra cứu đơn bằng email và số điện thoại.",
    });
  const code = String(randomInt(100000, 1000000));
  const sent = await User.updateOne(
    {
      _id: id,
      $or: [
        { claimExpiry: null },
        { claimExpiry: { $lt: new Date(Date.now() + 540000) } },
      ],
    },
    { $set: { claimCode: code, claimExpiry: new Date(Date.now() + 600000) } },
  );
  if (!sent.modifiedCount)
    return res
      .status(429)
      .json({ message: "Vui lòng đợi 60 giây trước khi gửi lại mã." });
  try {
    await sendOtp(user.email, code, "claim");
  } catch {
    await User.updateOne(
      { _id: id, claimCode: code },
      { $unset: { claimCode: 1, claimExpiry: 1 } },
    );
    return res
      .status(503)
      .json({ message: "Gửi mã không thành công. Vui lòng thử gửi lại." });
  }
  res.json({
    message: "Đã gửi mã xác minh đến email tài khoản. Mã có hiệu lực 10 phút.",
  });
};
