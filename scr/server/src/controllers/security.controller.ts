import bcrypt from "bcryptjs";
import { randomInt, createHmac } from "node:crypto";
import type { RequestHandler } from "express";
import { jwtSecret } from "../config.js";
import {
  createMailTransport,
  mailConfigured,
} from "../services/mail.service.js";
import { type AuthRequest } from "../middleware/auth.js";
import User from "../models/User.js";
import Product from "../models/Product.js";
import mongoose from "mongoose";

const emailOf = (value: unknown) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";
const digest = (email: string, code: string) =>
  createHmac("sha256", jwtSecret)
    .update("password-reset:" + email + ":" + code)
    .digest("hex");
const valid = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length >= 8 &&
  Buffer.byteLength(value) <= 72;
const invalid = "Mật khẩu phải có ít nhất 8 ký tự và tối đa 72 byte.";
const clearReset = { resetHash: 1, resetUntil: 1, resetAttempts: 1 };
export const forgot: RequestHandler = async (req, res) => {
  const email = emailOf(req.body.email);
  if (!mailConfigured())
    return res.status(503).json({ message: "Dịch vụ email chưa sẵn sàng." });
  const code = String(randomInt(100000, 1000000)),
    resetHash = digest(email, code);
  const user = await User.findOneAndUpdate(
    {
      email,
      role: "customer",
      password: { $exists: true },
      $or: [
        { resetUntil: null },
        { resetUntil: { $lt: new Date(Date.now() + 540000) } },
      ],
    },
    {
      $set: {
        resetHash,
        resetUntil: new Date(Date.now() + 600000),
        resetAttempts: 0,
      },
    },
  );
  res.json({
    message:
      "Nếu email đã đăng ký bằng mật khẩu, bạn sẽ nhận được mã có hiệu lực 10 phút.",
  });
  if (!user) return;
  try {
    await createMailTransport().sendMail({
      from: process.env.MAIL_FROM,
      to: { name: "", address: user.email },
      subject: "Đặt lại mật khẩu MIRA",
      text:
        "Mã đặt lại mật khẩu của bạn là " +
        code +
        ". Mã có hiệu lực 10 phút. Nếu không yêu cầu, hãy bỏ qua email này.",
    });
  } catch {
    await User.updateOne({ _id: user.id, resetHash }, { $unset: clearReset });
    console.warn("Không gửi được thư khôi phục tài khoản.");
  }
};
export const reset: RequestHandler = async (req, res) => {
  const { password, code } = req.body,
    email = emailOf(req.body.email);
  if (!valid(password)) return res.status(400).json({ message: invalid });
  const condition = {
    email,
    role: "customer",
    resetUntil: { $gt: new Date() },
    resetAttempts: { $lt: 5 },
  };
  const proof = digest(email, typeof code === "string" ? code : "");
  const user = await User.findOneAndUpdate(
    { ...condition, resetHash: proof },
    {
      $set: { password: await bcrypt.hash(password, 10) },
      $unset: clearReset,
      $inc: { sessionVersion: 1 },
    },
  );
  if (!user) {
    await User.updateOne(
      { ...condition, resetHash: { $ne: proof } },
      { $inc: { resetAttempts: 1 } },
    );
    return res
      .status(400)
      .json({
        message:
          "Mã không đúng hoặc đã hết hạn. Hãy yêu cầu mã mới sau 60 giây.",
      });
  }
  res.sendStatus(204);
};
export const change: RequestHandler = async (req: AuthRequest, res) => {
  const { current, password } = req.body;
  if (!valid(password) || password === current)
    return res
      .status(400)
      .json({
        message:
          password === current
            ? "Mật khẩu mới phải khác mật khẩu hiện tại."
            : invalid,
      });
  const user = await User.findById(req.user!.id);
  if (
    !user?.password ||
    typeof current !== "string" ||
    !(await bcrypt.compare(current, user.password))
  )
    return res
      .status(400)
      .json({
        message:
          "Mật khẩu hiện tại chưa đúng. Tài khoản chỉ dùng Google cần quản lý mật khẩu tại Google.",
      });
  const result = await User.updateOne(
    { _id: user.id, password: user.password },
    {
      $set: { password: await bcrypt.hash(password, 10) },
      $inc: { sessionVersion: 1 },
      $unset: clearReset,
    },
  );
  if (!result.modifiedCount)
    return res
      .status(409)
      .json({ message: "Tài khoản vừa thay đổi. Vui lòng đăng nhập lại." });
  res.sendStatus(204);
};
export const favorites: RequestHandler = async (req: AuthRequest, res) => {
  const id = req.user!.id;
  if (req.method === "GET") {
    const user = await User.findById(id).select("favorites");
    return res.json(user?.favorites || []);
  }
  const product = String(req.params.id);
  if (
    !mongoose.isObjectIdOrHexString(product) ||
    (req.method === "PUT" &&
      !(await Product.exists({ _id: product, visible: { $ne: false } })))
  )
    return res.status(404).json({ message: "Sản phẩm không còn hiển thị." });
  const updated = await User.findByIdAndUpdate(
    id,
    req.method === "PUT"
      ? { $addToSet: { favorites: product } }
      : { $pull: { favorites: product } },
    { new: true },
  ).select("favorites");
  res.json(updated?.favorites || []);
};
