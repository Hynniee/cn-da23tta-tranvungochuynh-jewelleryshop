import mongoose from "mongoose";
import Promotion from "../models/Promotion.js";
import { NewsletterCampaign } from "../models/Newsletter.js";
import { newsletterOrigin, sendNewsletter } from "./newsletter.service.js";
import { promotionNewsletterContent } from "./promotion-newsletter-content.js";

let running = false;
const sending = new Set<string>();

export async function deliverPromotionNewsletters() {
  if (process.env.ENABLE_NEWSLETTER !== "true") return;
  const origin = newsletterOrigin();
  if (!origin || running || mongoose.connection.readyState !== 1) return;
  running = true;
  try {
    const now = new Date();
    const ready = await Promotion.find({
      newsletterPending: true,
      newsletterSubscriber: { $exists: false },
      active: true,
      startsAt: { $lte: now },
      endsAt: { $gt: now },
    })
      .sort({ startsAt: 1 })
      .limit(20)
      .read("primary");
    for (const promotion of ready) {
      const id = `promotion-${promotion.id}`;
      try {
        await NewsletterCampaign.updateOne(
          { _id: id },
          {
            $setOnInsert: {
              ...promotionNewsletterContent(promotion, origin),
              promotionId: promotion._id,
              createdAt: now,
            },
          },
          { upsert: true },
        );
      } catch (error) {
        if (!(
          error instanceof Error &&
          "code" in error &&
          error.code === 11000
        ))
          throw error;
        if (!(await NewsletterCampaign.exists({ _id: id }).read("primary")))
          throw error;
      }
      await Promotion.updateOne(
        { _id: promotion._id },
        { $unset: { newsletterPending: 1 } },
      );
    }

    const campaigns = await NewsletterCampaign.find({
      promotionId: { $exists: true },
      $or: [
        { status: { $in: ["pending", "interrupted"] }, retryAfter: null },
        {
          status: { $in: ["pending", "interrupted"] },
          retryAfter: { $lte: now },
        },
        { status: "sending", leaseUntil: { $lte: now } },
      ],
    })
      .select("_id")
      .sort({ createdAt: 1 })
      .limit(20)
      .read("primary")
      .lean();
    for (const campaign of campaigns) {
      if (sending.size >= 4) break;
      if (sending.has(campaign._id)) continue;
      sending.add(campaign._id);
      void sendNewsletter(campaign._id, origin)
        .catch(() =>
          console.warn("Promotion newsletter delivery interrupted", {
            id: campaign._id,
          }),
        )
        .finally(() => sending.delete(campaign._id));
    }
  } catch {
    console.warn("Promotion newsletter processing will retry");
  } finally {
    running = false;
  }
}
