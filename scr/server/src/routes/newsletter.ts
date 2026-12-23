import { randomBytes } from "node:crypto";
import { Router } from "express";
import { auth, admin } from "../middleware/auth.js";
import {
  requireDatabase,
  requireWritableDatabase,
} from "../middleware/database.js";
import {
  NewsletterCampaign,
  NewsletterSubscriber,
} from "../models/Newsletter.js";
import {
  newsletterOrigin,
  sendNewsletter,
} from "../services/newsletter.service.js";
import { deliverWelcomeVouchers } from "../services/newsletter-welcome.service.js";

const router = Router();
const campaignId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const emailPattern =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

router.use((req, res, next) => {
  if (req.path === "/unsubscribe" || process.env.ENABLE_NEWSLETTER === "true")
    return next();
  res.status(410).json({ message: "Bản tin đã chuyển sang Nhật ký MIRA." });
});
router.use(requireDatabase);
router.post("/subscribe", async (req, res) => {
  const email =
    typeof req.body.email === "string"
      ? req.body.email.trim().toLowerCase()
      : "";
  if (email.length > 254 || !emailPattern.test(email))
    return res
      .status(400)
      .json({ message: "Vui lòng nhập địa chỉ email hợp lệ." });

  const wasActive = { $eq: ["$active", true] };
  const changes = [
    {
      $set: {
        email: { $literal: email },
        active: true,
        subscribedAt: { $cond: [wasActive, "$subscribedAt", "$$NOW"] },
        welcomeVoucherNextAt: {
          $cond: [
            { $eq: [{ $type: "$subscribedAt" }, "missing"] },
            "$$NOW",
            "$welcomeVoucherNextAt",
          ],
        },
        unsubscribeToken: {
          $cond: [
            wasActive,
            "$unsubscribeToken",
            randomBytes(32).toString("base64url"),
          ],
        },
      },
    },
  ];
  try {
    await NewsletterSubscriber.updateOne({ email }, changes, { upsert: true });
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === 11000))
      throw error;
    const result = await NewsletterSubscriber.updateOne({ email }, changes);
    if (!result.matchedCount) throw error;
  }
  void deliverWelcomeVouchers();
  res.status(204).end();
});

router.post("/unsubscribe", async (req, res) => {
  const { token } = req.body;
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token))
    return res
      .status(400)
      .json({ message: "Liên kết hủy đăng ký không hợp lệ." });
  const result = await NewsletterSubscriber.updateOne(
    { unsubscribeToken: token },
    { $set: { active: false } },
  );
  if (!result.matchedCount)
    return res
      .status(404)
      .json({ message: "Liên kết hủy đăng ký không còn hiệu lực." });
  res.status(204).end();
});

router.use("/admin", auth, admin);
router.get("/admin", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  const [subscribers, campaigns] = await Promise.all([
    NewsletterSubscriber.countDocuments({ active: true }).read("primary"),
    NewsletterCampaign.find()
      .sort({ createdAt: -1 })
      .limit(20)
      .select("subject status attempted sent failed createdAt leaseUntil")
      .read("primary")
      .lean(),
  ]);
  res.json({
    subscribers,
    sendingConfigured: Boolean(newsletterOrigin()),
    campaigns: campaigns.map(({ leaseUntil, ...campaign }) => ({
      ...campaign,
      status:
        campaign.status === "sending" &&
        leaseUntil &&
        leaseUntil.getTime() <= Date.now()
          ? "interrupted"
          : campaign.status,
    })),
  });
});

function startSending(id: string, origin: string) {
  void sendNewsletter(id, origin).catch(() =>
    console.warn("Newsletter delivery interrupted", { id }),
  );
}

router.post("/admin/campaigns", requireWritableDatabase, async (req, res) => {
  const origin = newsletterOrigin();
  if (!origin)
    return res.status(503).json({
      message: "Cần cấu hình SMTP và địa chỉ website trước khi gửi bản tin.",
    });
  const { id } = req.body;
  const subject =
    typeof req.body.subject === "string" ? req.body.subject.trim() : "";
  const message =
    typeof req.body.message === "string" ? req.body.message.trim() : "";
  if (
    typeof id !== "string" ||
    !campaignId.test(id) ||
    !subject ||
    subject.length > 120 ||
    /[\r\n]/.test(subject) ||
    !message ||
    message.length > 6000
  )
    return res
      .status(400)
      .json({ message: "Vui lòng nhập tiêu đề và nội dung bản tin hợp lệ." });

  let campaign = await NewsletterCampaign.findById(id).read("primary");
  if (!campaign) {
    if (!(await NewsletterSubscriber.exists({ active: true }).read("primary")))
      return res
        .status(409)
        .json({ message: "Chưa có email nào đăng ký nhận tin." });
    try {
      campaign = await NewsletterCampaign.create({ _id: id, subject, message });
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === 11000))
        throw error;
      campaign = await NewsletterCampaign.findById(id).read("primary");
      if (!campaign) throw error;
    }
  }
  if (campaign.subject !== subject || campaign.message !== message)
    return res.status(409).json({
      message:
        "Yêu cầu này đã được lưu với nội dung khác. Vui lòng tải lại danh sách bản tin.",
    });

  startSending(campaign.id, origin);
  res.status(202).json({ id: campaign.id });
});

router.post(
  "/admin/campaigns/:id/resume",
  requireWritableDatabase,
  async (req, res) => {
    const origin = newsletterOrigin();
    if (!origin)
      return res.status(503).json({
        message: "Cần cấu hình SMTP và địa chỉ website trước khi gửi bản tin.",
      });
    const { id } = req.params;
    if (
      typeof id !== "string" ||
      !(await NewsletterCampaign.exists({ _id: id }).read("primary"))
    )
      return res.status(404).json({ message: "Không tìm thấy bản tin." });
    startSending(id, origin);
    res.status(202).json({ id });
  },
);

export default router;
