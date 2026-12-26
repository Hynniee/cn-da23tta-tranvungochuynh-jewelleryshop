import { Router } from "express";
import { auth, admin, AuthRequest } from "../middleware/auth.js";
import {
  requireDatabase,
  requireWritableDatabase,
} from "../middleware/database.js";
import User from "../models/User.js";
import Product from "../models/Product.js";
import Appointment from "../models/Appointment.js";
import Order from "../models/Order.js";
import Promotion from "../models/Promotion.js";
import { unresolvedPaymentMismatches } from "../services/payment-status.service.js";

const router = Router();
router.use(auth, admin, requireDatabase);
router.get("/", async (req: AuthRequest, res) => {
  const user = await User.findById(req.user!.id)
    .select("customerNotificationsSeenAt appointmentNotificationsSeenAt")
    .lean();
  if (!user)
    return res.status(401).json({ message: "Tài khoản không tồn tại" });
  const now = new Date();
  const [
    pending,
    pendingPayment,
    products,
    customers,
    promotions,
    analytics,
    appointments,
  ] = await Promise.all([
    Order.countDocuments({ status: "pending" }),
    Order.countDocuments({ status: "pending_payment" }),
    Product.countDocuments({ stock: { $lte: 5 } }),
    User.countDocuments({
      role: "customer",
      createdAt: { $gt: user.customerNotificationsSeenAt || new Date(0) },
    }),
    Promotion.countDocuments({
      active: true,
      startsAt: { $lte: now },
      endsAt: { $gt: now, $lte: new Date(now.getTime() + 86400000) },
    }),
    unresolvedPaymentMismatches(),
    Appointment.countDocuments({
      readBy: { $ne: req.user!.id },
      updatedAt: { $gt: user.appointmentNotificationsSeenAt || new Date(0) },
    }),
  ]);
  const entries = {
    appointments: {
      count: appointments,
      message: `${appointments} lịch hẹn mới từ khách hàng`,
    },
    orders: {
      count: pending + pendingPayment,
      message: `${pending} đơn chờ xác nhận, ${pendingPayment} đơn chờ thanh toán`,
    },
    products: {
      count: products,
      message: `${products} sản phẩm còn từ 5 sản phẩm trở xuống, cần kiểm tra tồn kho`,
    },
    customers: {
      count: customers,
      message: `${customers} khách hàng đăng ký mới kể từ lần bạn xem gần nhất`,
    },
    promotions: {
      count: promotions,
      message: `${promotions} khuyến mãi đang chạy sẽ kết thúc trong 24 giờ tới`,
    },
    analytics: {
      count: analytics,
      message: `${analytics} giao dịch có số tiền chưa khớp, cần đối soát`,
    },
  };
  res.json(entries);
});
router.post(
  "/customers/read",
  requireWritableDatabase,
  async (req: AuthRequest, res) => {
    const seenAt = new Date();
    const result = await User.updateOne(
      { _id: req.user!.id },
      { $max: { customerNotificationsSeenAt: seenAt } },
    );
    if (!result.matchedCount)
      return res.status(401).json({ message: "Tài khoản không tồn tại" });
    res.json({ seenAt });
  },
);
router.get("/appointments", async (req: AuthRequest, res) => {
  res.set("Cache-Control", "private, no-store");
  const user = await User.findById(req.user!.id)
    .select("appointmentNotificationsSeenAt")
    .lean();
  const size = 10;
  const page = Number(req.query.page || 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000)
    return res.status(400).json({ message: "Trang không hợp lệ." });
  const search = String(req.query.search || "")
    .trim()
    .slice(0, 100)
    .replace(/[.*+?^{}$()|[\]\\]/g, "\\$&");
  const seenAt = user?.appointmentNotificationsSeenAt || new Date(0);
  const id = req.user!.id;
  const filter = req.query.filter;
  const criteria = {
    ...(search
      ? {
          $or: ["name", "phone", "code", "salonName", "email"].map((key) => ({
            [key]: { $regex: search, $options: "i" },
          })),
        }
      : {}),
    ...(filter === "processed"
      ? { processed: true }
      : filter === "processing"
        ? { processed: { $ne: true } }
        : filter === "upcoming"
          ? { startsAt: { $gte: new Date() } }
          : filter === "new"
            ? { updatedAt: { $gt: seenAt }, readBy: { $ne: id } }
            : {}),
  };
  const [total, rows] = await Promise.all([
    Appointment.countDocuments(criteria),
    Appointment.find(criteria)
      .select(
        "name phone email salonName interest budget notes date time code createdAt updatedAt startsAt processed readBy",
      )
      .sort({ updatedAt: -1, _id: -1 })
      .skip((page - 1) * size)
      .limit(size)
      .lean(),
  ]);
  res.json({
    total,
    pages: Math.ceil(total / size),
    seenAt,
    rows: rows.map(({ readBy, ...row }) => ({
      ...row,
      unread:
        row.updatedAt > seenAt &&
        !readBy?.some((reader) => String(reader) === id),
    })),
  });
});
router.post(
  "/appointments/read-page",
  requireWritableDatabase,
  async (req: AuthRequest, res) => {
    const items = req.body?.items;
    if (
      !Array.isArray(items) ||
      !items.length ||
      items.length > 10 ||
      items.some(
        (item) =>
          typeof item?.code !== "string" ||
          typeof item.updatedAt !== "string" ||
          !Number.isFinite(Date.parse(item.updatedAt)),
      )
    )
      return res
        .status(400)
        .json({ message: "Danh sách lịch hẹn không hợp lệ." });
    await Appointment.updateMany(
      {
        $or: items.map((item) => ({
          code: item.code,
          updatedAt: new Date(item.updatedAt),
        })),
      },
      { $addToSet: { readBy: req.user!.id } },
      { timestamps: false },
    );
    res.json({ ok: true });
  },
);
router.post(
  "/appointments/read",
  requireWritableDatabase,
  async (req: AuthRequest, res) => {
    const latest = await Appointment.findOne({
      code: String(req.body.code || ""),
    })
      .select("updatedAt")
      .lean();
    if (!latest) return res.sendStatus(404);
    const seenAt = req.body.seenAt
      ? new Date(req.body.seenAt)
      : latest.updatedAt;
    if (!Number.isFinite(seenAt.getTime()) || seenAt > latest.updatedAt)
      return res.sendStatus(400);
    await User.updateOne(
      { _id: req.user!.id },
      { $max: { appointmentNotificationsSeenAt: seenAt } },
    );
    res.json({ seenAt });
  },
);
router.patch(
  "/appointments/:code",
  requireWritableDatabase,
  async (req, res) => {
    const { processed, updatedAt } = req.body;
    if (
      typeof processed !== "boolean" ||
      typeof updatedAt !== "string" ||
      !Number.isFinite(Date.parse(updatedAt))
    ) {
      return res
        .status(400)
        .json({ message: "Thông tin cập nhật lịch hẹn không hợp lệ." });
    }
    // Do not count staff actions as new booking notifications.
    const row = await Appointment.findOneAndUpdate(
      { code: req.params.code, updatedAt: new Date(updatedAt) },
      { $set: { processed } },
      { new: true, timestamps: false },
    ).select("code processed");
    if (!row)
      return res.status(409).json({
        message: "Lịch hẹn đã thay đổi hoặc bị xóa. Vui lòng tải lại.",
      });
    res.json(row);
  },
);
export default router;
