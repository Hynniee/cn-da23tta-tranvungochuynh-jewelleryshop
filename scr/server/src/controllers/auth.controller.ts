import { storage } from "../showcase-storage.js";
import { refreshMembership } from "../services/membership.service.js";
import type { RequestHandler } from "express";
import { jwtSecret } from "../config.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { AuthRequest } from "../middleware/auth.js";

export function authSession(user: InstanceType<typeof User>) {
  return {
    token: jwt.sign(
      { id: user.id, role: user.role, version: user.sessionVersion || 0 },
      jwtSecret,
      {
        expiresIn: "7d",
      },
    ),
    user: {
      id: user._id,
      name: user.name,
      email: (user.get(storage.flag) && user.get(storage.login)) || user.email,
      role: user.role,
    },
  };
}

export const privacyConsentRequired = {
  code: "PRIVACY_CONSENT_REQUIRED",
  message:
    "Vui lòng đọc và đồng ý với Chính sách bảo mật để tạo tài khoản MIRA.",
};

export const register: RequestHandler = async (req, res) => {
  try {
    const { name, password } = req.body;
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    if (
      typeof name !== "string" ||
      !name.trim() ||
      !/^\S+@\S+\.\S+$/.test(email) ||
      typeof password !== "string" ||
      password.length < 6 ||
      password.length > 72
    )
      return res.status(400).json({ message: "Thiếu thông tin" });
    if (req.body.privacyAccepted !== true)
      return res.status(400).json(privacyConsentRequired);
    if (await User.findOne({ email }))
      return res.status(409).json({ message: "Email đã tồn tại" });
    const u = await User.create({
      name,
      email,
      password: await bcrypt.hash(password, 10),
      privacyPolicyAcceptedAt: new Date(),
    });
    await refreshMembership(u.id);
    res.status(201).json(authSession(u));
  } catch (e) {
    res.status(500).json({ message: "Không thể đăng ký" });
  }
};

export const login: RequestHandler = async (req, res) => {
  const email = String(req.body.email || "")
    .trim()
    .toLowerCase();
  // A real account always takes precedence. Test aliases never receive recovery mail.
  const u =
    (await User.findOne({ email })) ??
    (await User.findOne({
      [storage.flag]: true,
      role: "customer",
      [storage.login]: email,
    }));
  if (
    !u?.password ||
    !(await bcrypt.compare(
      typeof req.body.password === "string" ? req.body.password : "",
      u.password,
    ))
  )
    return res.status(401).json({ message: "Email hoặc mật khẩu không đúng" });
  if (u.locked)
    return res
      .status(403)
      .json({ message: "Tài khoản đã bị khóa. Vui lòng liên hệ MIRA." });
  if (u.role === "customer") await refreshMembership(u.id);
  res.json(authSession(u));
};

export const getProfile: RequestHandler = async (req: AuthRequest, res) => {
  const u = await User.findById(req.user!.id).select("-password");
  if (!u) return res.status(401).json({ message: "Tài khoản không tồn tại" });
  res.json(u);
};

export const updateProfile: RequestHandler = async (req: AuthRequest, res) => {
  const { name, phone, birthday, gender, address } = req.body;
  if (
    phone != null &&
    phone !== "" &&
    (typeof phone !== "string" || !/^0\d{9}$/.test(phone))
  )
    return res.status(400).json({
      message: "Vui lòng nhập số điện thoại 10 chữ số bắt đầu bằng 0",
    });
  if (typeof name !== "string" || !name.trim())
    return res.status(400).json({ message: "Tên không hợp lệ" });
  const user = await User.findByIdAndUpdate(
    req.user!.id,
    { name: name.trim(), phone, birthday, gender, address },
    { new: true, runValidators: true },
  ).select("-password");
  if (!user)
    return res.status(404).json({ message: "Tài khoản không tồn tại" });
  res.json(user);
};
