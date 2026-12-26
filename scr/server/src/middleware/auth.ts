import User from "../models/User.js";
import { jwtSecret } from "../config.js";
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
export interface AuthRequest extends Request {
  user?: { id: string; role: string };
}
async function session(req: AuthRequest) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return;
  let payload;
  try {
    payload = jwt.verify(header.slice(7), jwtSecret);
  } catch {
    return;
  }
  if (
    typeof payload === "string" ||
    typeof payload.id !== "string" ||
    typeof payload.role !== "string"
  )
    return;
  const user = await User.findById(payload.id)
    .select("sessionVersion role locked")
    .lean();
  if (
    !user ||
    user.locked ||
    (user.sessionVersion || 0) !== (payload.version || 0)
  )
    return;
  return { id: payload.id, role: user.role };
}
export async function optionalAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
) {
  try {
    req.user = await session(req);
    next();
  } catch (error) {
    next(error);
  }
}
export async function auth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    req.user = await session(req);
    if (!req.user)
      return res.status(401).json({ message: "Vui lòng đăng nhập lại" });
    next();
  } catch (error) {
    next(error);
  }
}
export const allow =
  (...roles: string[]) =>
  (req: AuthRequest, res: Response, next: NextFunction) =>
    roles.includes(req.user?.role || "")
      ? next()
      : res.status(403).json({ message: "Không có quyền thực hiện" });
export const admin = allow("admin", "manager");
