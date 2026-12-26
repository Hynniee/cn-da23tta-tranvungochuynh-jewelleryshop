import { refreshMembership } from "../services/membership.service.js";
import type { RequestHandler } from "express";
import { randomInt } from "node:crypto";
import User from "../models/User.js";
import Order from "../models/Order.js";
import type { AuthRequest } from "../middleware/auth.js";
import {
  mailConfigured,
  createMailTransport,
} from "../services/mail.service.js";

export function lookupFields(body: any) {
  const orderCode = String(body?.orderCode || "")
    .trim()
    .toUpperCase();
  const phone = String(body?.phone || "").trim();
  if (!/^MIRA[A-Z0-9]{6,32}$/.test(orderCode) || !/^0\d{9}$/.test(phone))
    return null;
  return { orderCode, "customer.phone": phone };
}
export const lookup: RequestHandler = async (req, res) => {
  const fields = lookupFields(req.body);
  const order =
    fields &&
    (await Order.findOne(fields)
      .select(
        "orderCode status paymentStatus paymentMethod total items.name items.quantity items.size createdAt",
      )
      .lean());
  if (!order)
    return res.status(404).json({
      message: "Vui lòng kiểm tra mã đơn và số điện thoại nhận hàng.",
    });
  res.set("Cache-Control", "no-store").json(order);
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
    const result = await attachOrders(id, user.email);
    return res.json({
      message: "Đã liên kết " + result.modifiedCount + " đơn hàng.",
    });
  }
  if (!mailConfigured())
    return res.status(503).json({
      message:
        "Chưa cấu hình email xác minh. Bạn vẫn có thể tra cứu bằng mã đơn.",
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
  await createMailTransport().sendMail({
    from: process.env.MAIL_FROM,
    to: { name: "", address: user.email },
    subject: "Liên kết đơn hàng MIRA",
    text:
      "Mã xác minh của bạn là " +
      code +
      ". Mã có hiệu lực 10 phút. Không chia sẻ mã này.",
  });
  res.json({
    message: "Đã gửi mã xác minh đến email tài khoản. Mã có hiệu lực 10 phút.",
  });
};
