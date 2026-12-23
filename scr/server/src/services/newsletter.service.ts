import { randomUUID } from "node:crypto";
import {
  NewsletterCampaign,
  NewsletterSubscriber,
} from "../models/Newsletter.js";
import { createMailTransport, mailConfigured } from "./mail.service.js";
import Promotion from "../models/Promotion.js";
import { promotionNewsletterContent } from "./promotion-newsletter-content.js";

export function newsletterOrigin() {
  if (!mailConfigured()) return null;
  const value =
    process.env.NEWSLETTER_PUBLIC_URL?.trim() ||
    (process.env.NODE_ENV === "production" ? "" : "http://localhost:5173");
  try {
    const url = new URL(value);
    if (
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      return null;
    const local = ["localhost", "127.0.0.1"].includes(url.hostname);
    return url.protocol === "https:" ||
      (url.protocol === "http:" &&
        local &&
        process.env.NODE_ENV !== "production")
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

export function newsletterUnsubscribeUrl(origin: string, token: string) {
  const url = new URL("/newsletter/unsubscribe", origin);
  url.hash = token;
  return url.href;
}

export async function sendNewsletter(id: string, origin: string) {
  const lease = randomUUID();
  const expiresAt = () => new Date(Date.now() + 5 * 60 * 1000);
  const campaign = await NewsletterCampaign.findOneAndUpdate(
    {
      _id: id,
      $or: [
        { status: { $in: ["pending", "interrupted"] } },
        { status: "sending", leaseUntil: { $lte: new Date() } },
      ],
    },
    { $set: { status: "sending", lease, leaseUntil: expiresAt() } },
    { new: true },
  );
  if (!campaign) return;

  const owner = { _id: id, lease };
  const promotionId = campaign.promotionId;
  const release = { $unset: { lease: 1, leaseUntil: 1 } };
  const retryAfter = () => new Date(Date.now() + 15 * 60_000);
  async function currentContent() {
    if (!promotionId) return campaign;
    const promotion = await Promotion.findById(promotionId).read("primary");
    const now = new Date();
    const expired = !promotion?.endsAt || promotion.endsAt <= now;
    if (expired || !promotion?.active || promotion.startsAt > now) {
      await NewsletterCampaign.updateOne(owner, {
        $set: expired
          ? { status: "expired" }
          : { status: "interrupted", retryAfter: retryAfter() },
        ...release,
      });
      return null;
    }
    return promotionNewsletterContent(promotion, origin);
  }
  const transport = createMailTransport();
  let cursor = campaign.lastSubscriberId;
  try {
    const firstContent = await currentContent();
    if (!firstContent) return;
    if (campaign.promotionId) {
      await NewsletterCampaign.updateOne(owner, {
        $set: { subject: firstContent.subject, message: firstContent.message },
      });
    }
    await transport.verify();
    while (true) {
      const subscriber = await NewsletterSubscriber.findOne({
        active: true,
        subscribedAt: { $lte: campaign.createdAt },
        ...(cursor ? { _id: { $gt: cursor } } : {}),
      })
        .sort({ _id: 1 })
        .read("primary")
        .lean();
      if (!subscriber) break;
      const content = campaign.promotionId
        ? await currentContent()
        : firstContent;
      if (!content) return;
      cursor = subscriber._id;

      // Save the attempt before SMTP so resuming after an ambiguous delivery
      // never sends a duplicate. Unconfirmed attempts remain visible to staff.
      const claimed = await NewsletterCampaign.updateOne(owner, {
        $set: { lastSubscriberId: cursor, leaseUntil: expiresAt() },
        $inc: { attempted: 1 },
      });
      if (!claimed.matchedCount) return;

      const unsubscribe = newsletterUnsubscribeUrl(
        origin,
        subscriber.unsubscribeToken,
      );
      let delivered = false;
      try {
        const info = await transport.sendMail({
          from: process.env.MAIL_FROM,
          to: { address: subscriber.email, name: "" },
          subject: content.subject,
          text: `${content.message}\n\n— MIRA Jewelry\n\nBạn nhận email vì đã đăng ký nhận tin từ MIRA.\nHủy đăng ký nhận tin: ${unsubscribe}`,
        });
        delivered = info.accepted.length > 0;
      } catch {
        // A rejected delivery should not prevent delivery to the next subscriber.
      }
      await NewsletterCampaign.updateOne(owner, {
        $inc: delivered ? { sent: 1 } : { failed: 1 },
      });
    }
    await NewsletterCampaign.updateOne(owner, {
      $set: { status: "sent" },
      ...release,
    });
  } catch (error) {
    await NewsletterCampaign.updateOne(owner, {
      $set: {
        status: "interrupted",
        ...(campaign.promotionId ? { retryAfter: retryAfter() } : {}),
      },
      ...release,
    });
    throw error;
  } finally {
    transport.close();
  }
}
