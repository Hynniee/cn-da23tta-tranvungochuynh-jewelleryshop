import {
  compareResults,
  dollarAmount,
  resultSummary,
} from "../services/advisor-followup.js";
import { converse } from "../services/conversation.service.js";
import Product from "../models/Product.js";
import { productLookup } from "../services/product-data.service.js";
import {
  activeProductPromotions,
  promotedProduct,
} from "../services/promotion.service.js";
import { productAdvice } from "../services/product-advice.js";
import { fold } from "../services/catalog-search.js";
import type { RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { AuthRequest } from "../middleware/auth.js";
import {
  extractIntent,
  extractLocalIntent,
  mergeIntent,
} from "../services/gemini.service.js";
import { recommendForAdvisor } from "../services/recommendation.service.js";
import { rebuildPreference } from "../services/preference.service.js";
import { rankDiamonds, diamondCriteria } from "../services/diamond.service.js";
import AIConversation from "../models/AIConversation.js";
import AdvisorSession from "../models/AdvisorSession.js";
import { resolveWeights } from "../services/dss.service.js";
import {
  advisorRecommendationAnswer,
  asksForMore,
  classifyAdvisorMessage,
  casualReply,
  requestsProductContext,
  clearsAdvisorMaterial,
  freshAdvisorAnswer,
} from "../services/advisor-message.js";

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
    const messageType = classifyAdvisorMessage(message);
    session ||= new AdvisorSession({
      sessionId: randomUUID(),
      user: req.user?.id || null,
      expiresAt: new Date(Date.now() + 30 * 86400000),
    });
    const slug = req.body.productSlug;
    const conversational = req.body.channel === "chat";
    const rerank =
      req.body.rerank === true &&
      !conversational &&
      !!requestedId &&
      session.mode === "advisor";
    const question = fold(message);
    const reaction = messageType.greetingOnly
      ? "Chào bạn, mình là MIRA 👋 Bạn cần mình tư vấn gì?"
      : casualReply(message);
    const useCatalog =
      !reaction &&
      (messageType.hasRequest ||
        requestsProductContext(message) ||
        asksForMore(message));
    const more =
      asksForMore(message) &&
      Boolean(
        slug ||
        session.lastResults.length ||
        session.seenIds.length ||
        /\b(mau|sp|san pham|thiet ke|trang suc|nhan|bong tai|day chuyen|vong tay)\b/.test(
          question,
        ),
      );
    const alternatives =
      more ||
      /mau khac|san pham khac|tuong tu|goi y khac|tim khac/.test(question);
    let product;
    if (
      useCatalog &&
      typeof slug === "string" &&
      slug.length &&
      slug.length <= 250 &&
      (conversational || !alternatives || more)
    ) {
      const raw = await Product.findOne({
        ...productLookup(slug),
        visible: { $ne: false },
      }).lean();
      if (raw) {
        const now = new Date();
        product = promotedProduct(raw, await activeProductPromotions(now), now);
      } else if (!conversational) {
        return res.status(404).json({ message: "Mẫu này không còn hiển thị." });
      }
    }
    const usd = await dollarAmount(message);
    const comparing =
      /\b(so sanh|nen (chot|chon|lay|mua) (em|cai|mau|chiec|vien) nao|(cai|con|mau|em|chiec|vien) nao (ok|oke|on|tot|dep|hop|dang|xin|re|phu hop)( hon| nhat| mua)?)\b/.test(
        question,
      );
    const local = extractLocalIntent(message);
    const filters = Boolean(
      local.category ||
      local.material ||
      local.stone ||
      local.budgetMax ||
      local.budgetMin ||
      local.style ||
      local.occasion ||
      usd?.budgetMax,
    );
    const catalogSearch =
      conversational &&
      local.category &&
      !/\b(mau nay|chiec nay|cai nay|bao quan|ve sinh|cach do|huong dan|y nghia)\b/.test(
        question,
      ) &&
      (local.budgetMax ||
        local.budgetMin ||
        local.material ||
        local.stone ||
        /\b(tim|goi y|cho xem|muon mua|co may|bao nhieu mau|con hang)\b/.test(
          question,
        ) ||
        question === fold(local.category));
    const directConversion = usd && (usd.conversion || !usd.budgetMax);
    let reply = rerank
      ? { kind: "search" as const, intent: {} as typeof local }
      : reaction
        ? { kind: "chat" as const, answer: reaction }
        : directConversion
          ? { kind: "chat" as const, answer: usd.note }
          : more || catalogSearch || (comparing && filters)
            ? { kind: "search" as const, intent: local }
            : comparing
              ? {
                  kind: "chat" as const,
                  answer: compareResults(session.lastResults, message),
                }
              : conversational && !usd?.amountOnly
                ? await converse(
                    message,
                    session.turns,
                    useCatalog ? session.intent : undefined,
                    product,
                    useCatalog ? session.lastResults : [],
                    usd?.note,
                  )
                : undefined;
    if (
      usd?.budgetMax &&
      !usd.conversion &&
      (usd.budget || reply?.kind === "search")
    ) {
      const criteria =
        reply?.kind === "search" ? reply.intent : extractLocalIntent(message);
      reply = {
        kind: "search",
        intent: {
          ...criteria,
          budgetMin: usd.budgetMin,
          budgetMax: usd.budgetMax,
        },
      };
    }
    const localProduct =
      !reply &&
      product &&
      !alternatives &&
      (!conversational ||
        /\b(tu van|gop y|nhan xet|mau nay|cai nay|chiec nay|em nay|san pham nay|size|kich co|chat lieu|gia|bao nhieu|con hang|phoi do|bao quan|khac chu)\b/.test(
          question,
        ));
    if (product && (reply?.kind === "product" || localProduct)) {
      const answer =
        reply?.kind === "product"
          ? reply.answer
          : productAdvice(product, message);
      session.mode = "advisor";
      session.seenIds = Array.from(
        new Set([...session.seenIds, String(product._id)]),
      );
      if (session.lastResults.length < 2)
        session.lastResults = [resultSummary(product)];
      session.intent = {
        category: product.category,
        material: product.material,
      };
      session.turns.push(
        { role: "user", text: message },
        { role: "assistant", text: answer },
      );
      session.expiresAt = new Date(Date.now() + 30 * 86400000);
      await session.save();
      if (req.user?.id)
        await AIConversation.create({
          user: req.user.id,
          sessionId: session.sessionId,
          message,
          intent: session.intent,
          answer,
          recommendedProducts: [product._id],
          latencyMs: Date.now() - started,
        });
      return res.json({
        conversationId: session.sessionId,
        mode: "advisor",
        intent: { category: product.category, material: product.material },
        answer,
        products: [product],
        diamonds: [],
        missingCriteria: [],
        optionalCriteria: [],
      });
    }
    if (reply?.kind === "chat" || (!reply && !messageType.hasRequest)) {
      const answer =
        reply?.kind === "chat"
          ? reply.answer
          : conversational && messageType.kind === "unrelated"
            ? "Mình tạm thời chưa kết nối được với AI để trò chuyện. Bạn thử gửi lại sau một lát nhé."
            : freshAdvisorAnswer(message);
      session.turns.push(
        { role: "user", text: message },
        { role: "assistant", text: answer },
      );
      session.expiresAt = new Date(Date.now() + 30 * 86400000);
      await session.save();
      if (req.user?.id)
        await AIConversation.create({
          user: req.user.id,
          sessionId: session.sessionId,
          message,
          intent: session.intent || {},
          answer,
          recommendedProducts: [],
          latencyMs: Date.now() - started,
        });
      return res.json({
        conversationId: session.sessionId,
        conversationReset: false,
        mode: session.mode,
        intent: session.intent || {},
        missingCriteria: [],
        optionalCriteria: [],
        answer,
        products: [],
        diamonds: [],
      });
    }
    const previous: any = session.intent || {};
    const context = JSON.stringify({
      criteria: previous,
      turns: session.turns.slice(-8).map(({ role, text }) => ({ role, text })),
    });
    const extracted =
      reply?.kind === "search"
        ? reply.intent
        : conversational
          ? extractLocalIntent(message)
          : await extractIntent(message, context);
    const diamondRequest =
      /kim cương|diamond|4cs|carat|clarity|\bcut\b|\bcolor\b/i.test(message);
    const explicitDiamondSwitch =
      /kim cương rời|chuyển.*(?:kim cương|4cs)/i.test(message);
    const isDiamond =
      !extracted.category &&
      !/không.*kim cương/i.test(message) &&
      (session.mode === "diamond" ||
        explicitDiamondSwitch ||
        (!previous.category && diamondRequest));
    const mode = isDiamond ? "diamond" : "advisor";
    const switched =
      mode !== session.mode ||
      Boolean(
        (conversational || comparing) &&
        extracted.category &&
        (previous.category !== extracted.category ||
          comparing ||
          catalogSearch) &&
        !/\b(giu nguyen|nhu cu|nhu tren|van voi)\b/.test(question),
      );
    const intent: any = mergeIntent(switched ? {} : previous, extracted);
    if (extracted.budgetMax != null)
      intent.exclusiveMax = /\b(duoi|it hon|nho hon|thap hon)\b/.test(question);
    if (more && product && !isDiamond && !intent.category)
      intent.category = product.category;
    if (clearsAdvisorMaterial(message)) delete intent.material;
    const removable: Record<string, string[]> = {
      "phong cách": ["style"],
      "loại đá": ["stone", "excludeStone"],
      dịp: ["occasion"],
      "ngân sách": ["budgetMin", "budgetMax"],
    };
    for (const [label, keys] of Object.entries(removable)) {
      if (
        new RegExp(
          `(?:bỏ|không cần)(?: giới hạn| ràng buộc| tiêu chí)?\\s*${label}`,
          "i",
        ).test(message)
      )
        for (const key of keys) delete intent[key];
    }
    if (isDiamond)
      Object.assign(intent, diamondCriteria(message, switched ? {} : previous));
    if (req.body.weights === null) delete intent.weights;
    else if (req.body.weights !== undefined && !isDiamond)
      intent.weights = req.body.weights;
    if (!isDiamond) resolveWeights(intent);
    const seen = new Set<string>(more && !switched ? session.seenIds : []);
    // Older sessions stored summaries without product IDs.
    if (
      more &&
      !switched &&
      !isDiamond &&
      !seen.size &&
      session.lastResults.length
    ) {
      const names = session.lastResults
        .map((item) => item.name)
        .filter(Boolean);
      const previousIds = await Product.distinct("_id", {
        name: { $in: names },
      });
      for (const id of previousIds) seen.add(String(id));
    }
    if (more && product && !isDiamond) seen.add(String(product._id));
    const missingCriteria: string[] = [];
    if (
      !more &&
      !isDiamond &&
      !intent.category &&
      !intent.material &&
      !intent.stone &&
      !usd?.budgetMax
    )
      missingCriteria.push("category");
    if (
      (isDiamond || (!more && !comparing && !catalogSearch && !rerank)) &&
      !intent.budgetMax
    )
      missingCriteria.push("budgetMax");
    if (isDiamond && !intent.targetCarat) missingCriteria.push("targetCarat");
    let products: any[] = [],
      diamonds: any[] = [],
      alternativeProducts = false,
      answer: string;
    if (missingCriteria.length) {
      const questions: Record<string, string> = {
        category:
          "Bạn muốn tìm loại trang sức nào (nhẫn, dây chuyền, bông tai…)?",
        budgetMax: "Ngân sách tối đa của bạn là bao nhiêu?",
        targetCarat: "Bạn mong muốn kim cương khoảng bao nhiêu carat?",
      };
      answer = missingCriteria.map((key) => questions[key]).join(" ");
    } else if (isDiamond) {
      diamonds = await rankDiamonds({ ...intent, limit: 5 }, seen);
      answer = diamonds.length
        ? advisorRecommendationAnswer(`Kim cương ${diamonds[0].code}`)
        : "Hiện chưa có kim cương còn hàng trong ngân sách này. Bạn muốn tăng ngân sách tối đa không?";
    } else {
      if (req.user?.id) await rebuildPreference(req.user.id);
      const recommendations = await recommendForAdvisor(
        req.user?.id || "",
        5,
        intent,
        seen,
        conversational || comparing || rerank,
      );
      products = recommendations.products;
      alternativeProducts = recommendations.similar;
      const exactPrice =
        recommendations.closestPrice === undefined
          ? ""
          : `Mẫu còn hàng khớp với tiêu chí của bạn có giá từ ${recommendations.closestPrice.toLocaleString("vi-VN")} ₫.`;
      if (alternativeProducts)
        answer = `${exactPrice || "Mình chưa tìm được mẫu khớp đủ tiêu chí."} Các mẫu dưới đây cùng loại và trong ngân sách, với chất liệu hoặc đá khác để bạn tham khảo.`;
      else if ((conversational || comparing) && products.length) {
        const count = recommendations.total;
        const intro =
          count > products.length
            ? "Có " +
              count +
              " mẫu phù hợp. Đây là " +
              products.length +
              " mẫu đứng đầu, bạn có thể nhắn “xem thêm” để xem tiếp."
            : "Có " + count + " mẫu phù hợp.";
        answer =
          count === 1
            ? compareResults(products.map(resultSummary), message)
            : intro +
              " " +
              (comparing
                ? compareResults(products.map(resultSummary), message)
                : `Mình gợi ý “${products[0].name}” vì mẫu này đứng đầu theo các tiêu chí bạn chọn.`);
      } else if (products.length)
        answer = advisorRecommendationAnswer(products[0].name);
      else if (comparing)
        answer =
          "Hiện không có mẫu nào còn hàng đáp ứng đủ tiêu chí để so sánh.";
      else if (exactPrice)
        answer = `${exactPrice} Bạn muốn điều chỉnh ngân sách hay đổi tiêu chí?`;
      else
        answer =
          "Danh mục hiện chưa có mẫu còn hàng đáp ứng các tiêu chí này. Bạn muốn đổi loại trang sức, chất liệu hay loại đá?";
    }
    const results = isDiamond ? diamonds : products;
    if (more && !missingCriteria.length) {
      if (!results.length && seen.size)
        answer =
          "Mình đã gửi hết các mẫu còn hàng phù hợp rồi. Bạn muốn thử chất liệu khác hay đổi khoảng giá?";
      else if (results.length && !alternativeProducts)
        answer =
          (seen.size ? "Mình tìm được thêm " : "Mình chọn được ") +
          results.length +
          (isDiamond ? " viên kim cương" : " mẫu") +
          " còn hàng để bạn tham khảo nè.";
      else if (alternativeProducts && !intent.budgetMax)
        answer =
          "Bạn xem thử các mẫu cùng loại nhưng khác chất liệu hoặc loại đá này nhé.";
    }
    for (const item of results) seen.add(String(item._id));
    session.seenIds = Array.from(seen);
    if (usd?.budgetMax) answer = usd.note + " " + answer;
    if (!more || results.length)
      session.lastResults = results.map(resultSummary);
    session.mode = mode;
    session.intent = intent;
    session.turns.push(
      { role: "user", text: message },
      { role: "assistant", text: answer },
    );
    session.expiresAt = new Date(Date.now() + 30 * 86400000);
    await session.save();
    if (req.user?.id)
      await AIConversation.create({
        user: req.user.id,
        sessionId: session.sessionId,
        message,
        intent,
        answer,
        recommendedProducts: products.map((p) => p._id),
        latencyMs: Date.now() - started,
      });
    const optionalCriteria = !isDiamond
      ? ["material", "style", "occasion"].filter((key) => !intent[key])
      : [];
    res.json({
      conversationId: session.sessionId,
      conversationReset: false,
      mode,
      intent,
      missingCriteria,
      optionalCriteria,
      ...(!isDiamond
        ? {
            automaticWeights: resolveWeights({ ...intent, weights: undefined }),
          }
        : {}),
      answer,
      products,
      diamonds,
      ...(alternativeProducts ? { alternativeProducts } : {}),
    });
  } catch (error: any) {
    if (error.name === "VersionError")
      return res.status(409).json({
        message: "Hội thoại vừa được cập nhật. Vui lòng gửi lại tin nhắn",
      });
    next(error);
  }
};
