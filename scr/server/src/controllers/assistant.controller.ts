import { runAssistant } from "../services/assistant/orchestrator.js";
import { resultSummary } from "../services/advisor-followup.js";
import type { RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { AuthRequest } from "../middleware/auth.js";
import AIConversation from "../models/AIConversation.js";
import AdvisorSession from "../models/AdvisorSession.js";
export const chat: RequestHandler = async (req: AuthRequest, res, next) => {
  const started = Date.now();
  const message =
    typeof req.body.message === "string" ? req.body.message.trim() : "";
  if (!message || message.length > 2000)
    return res
      .status(400)
      .json({ message: "Vui lòng nhập nhu cầu từ 1 đến 2.000 ký tự" });
  const requestedId = req.body.conversationId;
  if (
    requestedId !== undefined &&
    (typeof requestedId !== "string" || !/^[0-9a-f-]{36}$/i.test(requestedId))
  )
    return res.status(400).json({ message: "Mã hội thoại không hợp lệ" });
  try {
    let session = requestedId
      ? await AdvisorSession.findOne({
          sessionId: requestedId,
          user: req.user?.id || null,
          expiresAt: { $gt: new Date() },
        })
      : null;
    if (requestedId && !session)
      return res.status(404).json({
        message:
          "Phiên tư vấn hết hạn hoặc không thuộc tài khoản này. Hãy bắt đầu hội thoại mới",
      });

    session ||= new AdvisorSession({
      sessionId: randomUUID(),
      user: req.user?.id || null,
      expiresAt: new Date(Date.now() + 30 * 86400000),
    });

    const result: any = await runAssistant(
      session,
      req.body,
      req.user?.id || "",
      started,
    );
    const { seen, reference, ...payload } = result;
    const rows = result.diamonds.length ? result.diamonds : result.products;
    if (
      rows.length &&
      (!reference || rows.length > 1 || !session.lastResults.length)
    ) {
      const items = rows.map((item: any) => ({
        ...resultSummary(item),
        id: String(item._id),
        reasons: item.reasons,
      }));
      payload.resultSetId = randomUUID();
      session.resultSets = [
        ...session.resultSets.slice(-4),
        { id: payload.resultSetId, at: new Date(), items },
      ];
      session.lastResults = items;
      session.lastProductId = items.length === 1 ? items[0].id : undefined;
      session.lastTopic = "catalog";
    }
    if (seen || rows.length)
      session.seenIds = Array.from(
        new Set<string>([
          ...(seen ?? session.seenIds),
          ...rows.map((p: any) => String(p._id)),
        ]),
      );
    session.markModified("intent");
    session.turns.push(
      { role: "user", text: message },
      { role: "assistant", text: result.answer },
    );
    if (session.turns.length > 40)
      session.turns.splice(0, session.turns.length - 40);
    session.expiresAt = new Date(Date.now() + 30 * 86400000);
    await session.save();
    if (req.user?.id)
      await AIConversation.create({
        user: req.user.id,
        sessionId: session.sessionId,
        message,
        intent: session.intent || {},
        answer: result.answer,
        recommendedProducts: result.products.map((p: any) => p._id),
        latencyMs: Date.now() - started,
      }).catch(() => console.warn("MIRA audit write failed"));
    res.json({
      conversationId: session.sessionId,
      conversationReset: false,
      mode: session.mode,
      intent: session.intent || {},
      missingCriteria: [],
      optionalCriteria: [],
      ...payload,
    });
  } catch (error: any) {
    if (error.name === "VersionError")
      return res.status(409).json({
        message: "Hội thoại vừa được cập nhật. Vui lòng gửi lại tin nhắn",
      });
    if (
      [
        "MongoNetworkError",
        "MongoServerSelectionError",
        "MongooseServerSelectionError",
      ].includes(error.name) ||
      error.code === 50
    )
      return res
        .status(503)
        .json({
          message: "Chưa thể xác minh dữ liệu. Bạn thử gửi lại sau nhé.",
        });
    next(error);
  }
};
