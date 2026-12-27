import {
  consultationTurn,
  isBudgetOnly,
  nextQuestion,
  personalAdvice,
  describeChoice,
} from "../services/advisor-consultation.js";
import {
  advisorPrice,
  giftAdviceForResults,
} from "../services/advisor-criteria.js";
import {
  requestedLinks,
  mentionedResults,
  linkedProducts,
} from "../services/advisor-links.js";
import {
  compareResults,
  understatedGift,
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
import { rankDiamonds, diamondCriteria } from "../services/diamond.service.js";
import AIConversation from "../models/AIConversation.js";
import AdvisorSession from "../models/AdvisorSession.js";
import { resolveWeights } from "../services/dss.service.js";
import {
  advisorRecommendationAnswer,
  asksForMore,
  shortShoppingReply,
  wantsAnyProduct,
  classifyAdvisorMessage,
  casualReply,
  requestsProductContext,
  refersToOpenProduct,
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
    const links =
      conversational && session.mode !== "diamond"
        ? requestedLinks(
            question,
            session.turns.at(-1)?.text ?? "",
            session.lastResults,
            session.lastTopic,
            session.lastProductId,
          )
        : undefined;
    const reaction = messageType.greetingOnly
      ? "Chào bạn, mình là MIRA 👋 Bạn cần mình tư vấn gì?"
      : casualReply(message);
    const local = extractLocalIntent(message);
    const pending = conversational && session.lastTopic === "consult";
    const excludeSearch =
      conversational && !!local.excludeMaterial &&
      !!(local.category || local.budgetMax || local.budgetMin || pending ||
        session.lastTopic === "catalog" || /\b(tim|mua|goi y|cho xem)\b/.test(question)) &&
      !/\b(viet|dich|giai thich|tai sao|phan biet|bao quan|ve sinh)\b/.test(question);
    const choosingBracelet = pending && session.askedBraceletType;
    if (choosingBracelet && !local.category) {
      const choice = question.match(/^(?:(?:minh|tui|chon|lay|deo|o|co) )*(tay|chan)\b/);
      if (choice) local.category = choice[1] === "tay" ? "Lắc tay" : "Lắc chân";
    }
    const explicitProduct =
      Boolean(slug) &&
      (req.body.selectedSuggestion === true || refersToOpenProduct(message));
    const budgetOnly = conversational && !explicitProduct &&
      session.mode !== "diamond" && isBudgetOnly(question, local);
    const changeMaterial = conversational && !explicitProduct &&
      /^(?:(?:doi|xem|thu|cho xem|con|vay) )?(?:chat lieu|kim loai) khac\b/.test(question);
    const budgetSearch =
      conversational &&
      !explicitProduct &&
      !wantsAnyProduct(message) &&
      !asksForMore(message) &&
      !local.category &&
      (local.budgetMax != null || local.budgetMin != null) &&
      /\b(sp|san pham|trang suc|mon do|mau)\b/.test(question) &&
      !/\b(viet|dich|giai thich|tinh toan|so sanh|khong muon|khong can)\b/.test(
        question,
      );
    const anyProduct =
      conversational && (budgetSearch || wantsAnyProduct(message));
    const followUp =
      conversational &&
      (session.lastTopic === "catalog" ||
        (!session.lastTopic &&
          (session.lastResults.length ||
            session.seenIds.length ||
            session.intent?.budgetMax)))
        ? shortShoppingReply(message)
        : undefined;
    const useCatalog =
      !reaction &&
      (messageType.hasRequest ||
        requestsProductContext(message) ||
        asksForMore(message));
    let more =
      followUp === "more" ||
      anyProduct ||
      (asksForMore(message) &&
        Boolean(
          slug ||
          session.lastResults.length ||
          session.seenIds.length ||
          /\b(mau|sp|san pham|thiet ke|trang suc|nhan|bong tai|day chuyen|vong tay)\b/.test(
            question,
          ),
        ));
    const alternatives =
      more ||
      /mau khac|san pham khac|tuong tu|goi y khac|tim khac/.test(question);
    let product;
    if (
      (conversational
        ? explicitProduct || (more && !budgetSearch)
        : useCatalog) &&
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
    // Older sessions kept all search results even after two cards were shown.
    const lastMentioned = mentionedResults(
      session.turns.at(-1)?.text ?? "",
      session.lastResults,
    );
    const shortlist =
      lastMentioned.length >= 2 &&
      lastMentioned.length < session.lastResults.length
        ? session.lastResults.filter((item) => lastMentioned.includes(item))
        : session.lastResults;
    // Refresh both cards together so the comparison uses current sale prices.
    const pairCards =
      conversational && session.mode === "advisor" && session.lastTopic === "catalog" &&
      shortlist.length === 2 && !links && !explicitProduct &&
      /^(?:so sanh(?: giup| cho)?(?: minh| tui| t)?(?: hai| 2| ca hai)?(?: mau| cai| mon| sp| san pham)?(?: nay| do)?|(?:nen )?(?:chon|mua|lay) (?:mau|cai) nao|(?:mau|cai) nao (?:dang mua|hop|re|dep|tot)(?: hon)?)(?: di| voi| nha| nhi| vay| a)*$/.test(question)
        ? await linkedProducts(shortlist)
        : undefined;
    const pair = pairCards?.map(resultSummary);
    const choosing =
      conversational &&
      !links &&
      !explicitProduct &&
      !more &&
      session.mode === "advisor" &&
      session.lastTopic === "catalog" &&
      session.lastResults.length >= 2 &&
      !local.budgetMax &&
      !local.budgetMin &&
      !catalogSearch &&
      !/\b(tim|xem them|doi mau|mau moi|khac|viet|dich|ke chuyen|giai thich)\b/.test(
        question,
      );
    const chooseTwo =
      choosing &&
      /\b(chon|loc|lay|goi y|chot)\b.*\b(2|hai) (mau|mon|sp|san pham|cai)\b/.test(
        question,
      );
    const focused =
      choosing &&
      !chooseTwo &&
      /\b(tinh cach|so thich|phong cach|gu|nhe nhang|thanh lich|diu dang|sang trong|ca tinh|toi gian|don gian|de thuong|nang dong|nu tinh|trung tinh|thanh nhan|co ay thich|ban ay thich|hay mac|hay deo|it deo|tuoi|ban nu|ban nam|nguoi nhan|ban gai|ban trai)\b/.test(
        question,
      );
    const giftAdvice = focused
      ? understatedGift(shortlist, question)
      : undefined;
    const fastSearch =
      catalogSearch &&
      !explicitProduct &&
      !comparing &&
      /\b(tim|cho xem|muon mua|xem mau)\b/.test(question) &&
      !/\b(viet|dich|giai thich|huong dan|cach|tai sao)\b/.test(question);
    const askBraceletType =
      conversational && !explicitProduct && !comparing && !more && !links &&
      !local.category &&
      /(?:^|\b(?:mua|tim|xem|chon|lay|tu van|goi y|co|can|muon|doi sang|mot|chiec|cai) )lac\b/.test(question) &&
      !/\b(?:lien lac|lac duong|lac rang|lac lu|lac dau|dau lac|dich|viet|giai thich|lam tho)\b/.test(question);
    const silverChain =
      session.intent?.category === "Dây chuyền" &&
      session.intent?.material === "Bạc";
    const turn = consultationTurn(question, local, pending);
    const guided =
      conversational &&
      !excludeSearch &&
      turn.start &&
      !explicitProduct &&
      !comparing &&
      !more &&
      !usd &&
      !pending;
    const opening = guided && !local.budgetMax && !local.budgetMin;
    const unspecified =
      /\b(chua biet|khong ro|khong biet|chua ro|chua xac dinh|tuy|bat ky|bat ki|gi cung duoc)\b/.test(
        question,
      );
    const details =
      conversational &&
      !chooseTwo &&
      !focused &&
      !explicitProduct &&
      !comparing &&
      !links &&
      !more &&
      (pending || session.lastTopic === "catalog") &&
      !/\b(viet|dich|huong dan|tai sao|giai thich|cach do|so sanh)\b/.test(
        question,
      ) &&
      Boolean(
        turn.direct ||
        (pending && turn.start) ||
        local.budgetMax ||
        local.budgetMin ||
        local.size ||
        local.engraving ||
        local.recipient ||
        local.gender ||
        (pending &&
          (local.gender ||
            local.occasion ||
            local.style ||
            local.material ||
            local.category ||
            unspecified)) ||
        (unspecified && /\b(dip|gioi tinh|tang ai)\b/.test(question)) ||
        (silverChain &&
          /^(?:ca hai|ca 2|day|mat|day thoi|mat thoi|co day roi|chua co day|xem ca hai|con k|con ko|con khong)$/.test(
            question,
          )),
      );
    const directConversion = usd && (usd.conversion || !usd.budgetMax);
    // Let Gemini distinguish general questions from shopping, even after a search.
    // Keep local catalog actions available when the model is offline.
    const modelReply =
      conversational &&
      !budgetOnly &&
      !changeMaterial &&
      !excludeSearch &&
      !askBraceletType &&
      !reaction &&
      !links &&
      !(guided && local.category) &&
      !opening &&
      !details &&
      !chooseTwo &&
      !giftAdvice &&
      !fastSearch &&
      !anyProduct &&
      !followUp &&
      !directConversion &&
      !usd?.amountOnly &&
      !(more && /^(xem tiep|xem them|them mau|mau khac)$/.test(question))
        ? await converse(
            message,
            session.turns,
            session.intent,
            explicitProduct ? product : undefined,
            pair ?? (focused ? shortlist : session.lastResults),
            usd?.note,
            focused,
          )
        : undefined;
    const action =
      followUp ??
      (modelReply?.kind === "search" ? modelReply.action : undefined);
    const pick = !focused && action === "pick";
    if (action && !focused) more = action === "more";
    let reply = modelReply;
    if (links) reply = { kind: "chat", answer: "" };
    else if (pair) {
      const gap = pair.length === 2 ? Math.abs(pair[0].priceVND - pair[1].priceVND) : 0;
      const answer = modelReply?.kind === "chat" ? modelReply.answer : "";
      const amounts = new Set(
        (answer.match(/\d+(?:[., ]\d{3})*/g) ?? []).map(n => Number(n.replace(/\D/g, ""))),
      );
      const hasPrices = pair.every(p => amounts.has(p.priceVND));
      const unsupportedClaim =
        /\b(vuong viu|khong vuong|it vuong|tray|xuoc|ben bi|ben hon|chong nuoc|giu gia|24 7|khong phai mau)\b/.test(fold(answer));
      reply = {
        kind: "chat",
        answer: pair.length === 2 && hasPrices && !unsupportedClaim && (!gap || amounts.has(gap))
          ? answer
          : compareResults(pair, message, session.intent),
      };
    }
    else if (budgetOnly || changeMaterial || excludeSearch || askBraceletType || opening || details || (guided && local.category))
      reply = { kind: "search", intent: local };
    else if (giftAdvice) reply = { kind: "chat", answer: giftAdvice };
    else if (chooseTwo)
      reply = {
        kind: "chat",
        answer: "Mình chọn hai mẫu này để bạn cân nhắc nhé.",
      };
    else if (focused && modelReply?.kind !== "chat")
      reply = { kind: "chat", answer: compareResults(shortlist, message) };
    else if (followUp) reply = { kind: "search", intent: {} };
    else if (rerank) reply = { kind: "search", intent: {} };
    else if (reaction) reply = { kind: "chat", answer: reaction };
    else if (directConversion && usd)
      reply = { kind: "chat", answer: usd.note };
    else if (!reply && (more || catalogSearch || (comparing && filters)))
      reply = { kind: "search", intent: local };
    else if (!reply && comparing && session.lastResults.length)
      reply = {
        kind: "chat",
        answer: compareResults(session.lastResults, message),
      };
    if (
      usd?.budgetMax &&
      (!modelReply || modelReply.kind === "search") &&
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
      !alternatives &&
      (conversational ? explicitProduct : useCatalog);
    if (product && (reply?.kind === "product" || localProduct)) {
      const answer =
        reply?.kind === "product"
          ? reply.answer
          : productAdvice(product, message);
      session.lastTopic = "product";
      session.lastProductId = String(product._id);
      session.mode = "advisor";
      session.seenIds = Array.from(
        new Set([...session.seenIds, String(product._id)]),
      );
      if (session.lastResults.length < 2)
        session.lastResults = [
          { ...resultSummary(product), id: String(product._id) },
        ];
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
      let answer =
        reply?.kind === "chat"
          ? reply.answer
          : conversational && messageType.kind === "unrelated"
            ? "Mình tạm thời chưa kết nối được với AI để trò chuyện. Bạn thử gửi lại sau một lát nhé."
            : freshAdvisorAnswer(message);
      const cards =
        pairCards ?? (conversational && session.mode !== "diamond"
          ? await linkedProducts(
              links ??
                (chooseTwo
                  ? session.lastResults.slice(0, 2)
                  : focused
                    ? shortlist
                    : mentionedResults(answer, session.lastResults)),
            )
          : []);
      if (links) {
        answer =
          cards.length === 1
            ? "Đây nè, bạn bấm vào “" +
              cards[0].name +
              "” bên dưới để xem chi tiết nhé."
            : cards.length
              ? "Đây là các mẫu mình vừa nhắc đến. Bạn bấm vào từng mẫu để xem chi tiết nhé."
              : "Mình chưa xác định được đúng mẫu. Bạn gửi mình tên hoặc số thứ tự trong danh sách nhé.";
      }
      if (!links && cards.length >= 2)
        session.lastResults = cards.map((item) => ({
          ...resultSummary(item),
          id: String(item._id),
        }));
      session.lastTopic =
        cards.length === 1 ? "product" : cards.length ? "catalog" : "chat";
      session.lastProductId =
        cards.length === 1 ? String(cards[0]._id) : undefined;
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
          recommendedProducts: cards.map((p) => p._id),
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
        products: cards,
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
      !askBraceletType &&
      !anyProduct &&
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
          (catalogSearch && !details)) &&
        !/\b(giu nguyen|nhu cu|nhu tren|van voi)\b/.test(question),
      );
    const base = anyProduct
      ? {
          budgetMin: previous.budgetMin,
          budgetMax: previous.budgetMax,
          exclusiveMax: previous.exclusiveMax,
        }
      : switched
        ? {}
        : previous;
    const intent: any = mergeIntent(
      opening || (askBraceletType && !pending) ? {} : pending && (details || askBraceletType) ? previous : base,
      extracted,
    );
    if (askBraceletType) delete intent.category;
    if (changeMaterial && !local.material && previous.material) {
      intent.excludeMaterial ??= previous.material;
      delete intent.material;
    }
    if (conversational) {
      Object.assign(
        intent,
        Object.fromEntries(
          Object.entries({
            gender: local.gender,
            recipient: local.recipient,
            size: local.size,
            engraving: local.engraving,
          }).filter(([, value]) => value !== undefined),
        ),
      );
      if (unspecified && /\b(dip|tang gi|ly do)\b/.test(question))
        delete intent.occasion;
      if (
        turn.anyGender ||
        (unspecified && /\b(gioi tinh|tang ai)\b/.test(question)) ||
        /\b(nam va nu|ca nam lan nu)\b/.test(question)
      )
        delete intent.gender;
      if (turn.self && !local.gender) delete intent.gender;
      if (intent.category === "Nhẫn" && intent.occasion === "Cưới")
        intent.category = "Nhẫn cưới";
      if (
        silverChain &&
        (/\b(mat thoi|co day roi|chi can mat|da co day)\b/.test(question) ||
          question === "mat")
      )
        intent.category = "Mặt dây chuyền";
    }
    if (extracted.budgetMax != null)
      intent.exclusiveMax = /\b(duoi|it hon|nho hon|thap hon)\b/.test(question);
    if (
      more &&
      !anyProduct &&
      product &&
      !isDiamond &&
      !intent.category &&
      !session.lastResults.length &&
      !session.seenIds.length
    )
      intent.category = product.category;
    if (clearsAdvisorMaterial(message)) {
      delete intent.material;
      delete intent.excludeMaterial;
    }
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
    const seen = new Set<string>(
      more && !budgetSearch && (!switched || anyProduct) ? session.seenIds : [],
    );
    // Older sessions stored summaries without product IDs.
    if (
      more &&
      !budgetSearch &&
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
      !conversational &&
      !more &&
      !isDiamond &&
      !intent.category &&
      !intent.material &&
      !intent.stone &&
      !usd?.budgetMax
    )
      missingCriteria.push("category");
    if (
      (isDiamond ||
        (!conversational &&
          !more &&
          !comparing &&
          !catalogSearch &&
          !rerank)) &&
      !intent.budgetMax
    )
      missingCriteria.push("budgetMax");
    if (isDiamond && !intent.targetCarat) missingCriteria.push("targetCarat");
    let products: any[] = [],
      diamonds: any[] = [],
      alternativeProducts = false,
      answer: string;
    const includePendant =
      conversational &&
      intent.category === "Dây chuyền" &&
      intent.material === "Bạc" &&
      !intent.size &&
      !/\b(chi day|day thoi|khong mat|day rieng)\b/.test(question) &&
      question !== "day";
    const askedBudget = /bao nhiêu|tầm giá/.test(
      session.turns.at(-1)?.text ?? "",
    );
    const askCategory = budgetOnly && !intent.category && !intent.recipient &&
      !intent.gender && !choosingBracelet;
    const askGender =
      !excludeSearch &&
      (guided || budgetOnly || (pending && details && !turn.direct)) &&
      !!intent.category &&
      intent.category !== "Nhẫn cưới" &&
      !intent.gender &&
      !turn.anyGender &&
      !unspecified &&
      !more &&
      !pick &&
      !(pending && session.askedGender) &&
      (intent.category === "Nhẫn" || !!(intent.budgetMax || intent.budgetMin));
    const askNext =
      askCategory ||
      (budgetOnly && choosingBracelet) ||
      askBraceletType ||
      askGender ||
      opening ||
      (pending &&
        details &&
        (!turn.direct || (session.askedGender && turn.anyGender)) &&
        !askedBudget &&
        !intent.budgetMax &&
        !intent.budgetMin &&
        !unspecified &&
        !pick &&
        !more);
    if (askBraceletType || (budgetOnly && choosingBracelet)) {
      answer = "Bạn muốn xem lắc tay hay lắc chân?";
    } else if (askCategory) {
      const budget = intent.budgetMax ?? intent.budgetMin;
      const range = intent.budgetMax == null ? "từ " : intent.exclusiveMax ? "dưới " : "tầm ";
      const excluded = intent.excludeMaterial
        ? ", mình vẫn loại các mẫu bằng " + intent.excludeMaterial.toLowerCase()
        : "";
      answer = "Ngân sách " + range + budget.toLocaleString("vi-VN") + " ₫" + excluded +
        " nhé. Bạn muốn xem nhẫn, dây chuyền, bông tai hay loại trang sức nào khác?";
    } else if (askGender) {
      answer =
        "Bạn muốn xem " +
        intent.category.toLowerCase() +
        " nam, nữ hay cả hai?";
    } else if (askNext) {
      answer = nextQuestion(intent, pending && !choosingBracelet, includePendant, turn.gift);
    } else if (missingCriteria.length) {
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
      const recommendations = await recommendForAdvisor(
        req.user?.id || "",
        pick
          ? 1
          : conversational &&
              !more &&
              !comparing &&
              intent.recipient &&
              !intent.category &&
              intent.gender
            ? 2
            : 5,
        {
          ...intent,
          giftChat: conversational && !comparing && !pick,
          includePendant,
          includeWedding:
            conversational &&
            !comparing &&
            intent.category === "Nhẫn" &&
            (!intent.occasion || intent.occasion === "Quà tặng") &&
            !intent.gender &&
            !intent.size &&
            !/\b(nhan thuong|khong (?:phai )?nhan cuoi)\b/.test(question),
        },
        seen,
        conversational || comparing || rerank,
        conversational && !intent.category,
        pick
          ? new Set(session.lastResults.map((item) => item.id).filter(Boolean))
          : undefined,
      );
      products = recommendations.products;
      alternativeProducts = recommendations.similar;
      const exactPrice =
        recommendations.closestPrice === undefined
          ? ""
          : `Mẫu còn hàng khớp với tiêu chí của bạn có giá từ ${recommendations.closestPrice.toLocaleString("vi-VN")} ₫.`;
      if (!products.length && intent.excludeMaterial && !more) {
        const category = (intent.category || "trang sức").toLowerCase();
        const gender = intent.gender ? " " + intent.gender.toLowerCase() : "";
        const limit = intent.budgetMax != null
          ? (intent.exclusiveMax ? " dưới " : " tối đa ") +
            intent.budgetMax.toLocaleString("vi-VN") + " ₫"
          : "";
        const excluded = intent.excludeMaterial.toLowerCase();
        answer = changeMaterial
          ? "Mình đã kiểm tra các chất liệu khác ngoài " + excluded +
            ". Với ngân sách này, shop chưa có mẫu " + category + gender + " nào phù hợp."
          : "Hiện shop không có mẫu " + category + gender + " nào" + limit +
            " đáp ứng yêu cầu không dùng " + excluded + ".";
        if (recommendations.closestPrice != null) {
          const extra = recommendations.closestPrice - intent.budgetMax;
          const material = recommendations.closestMaterial;
          answer += (material ? " Mẫu " + material + " có giá thấp nhất là " : " Mức thấp nhất hiện có là ") +
            recommendations.closestPrice.toLocaleString("vi-VN") + " ₫, cao hơn ngân sách " +
            extra.toLocaleString("vi-VN") + " ₫.";
          if (changeMaterial) answer += " Bạn muốn giữ ngân sách và xem lại " + excluded +
            ", hay tăng ngân sách để xem các chất liệu khác?";
        }
      } else if (alternativeProducts)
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
            : comparing
              ? intro +
                " " +
                compareResults(products.map(resultSummary), message)
              : intro;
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
    if (
      conversational &&
      products.length &&
      !comparing &&
      !alternativeProducts
    ) {
      const price = advisorPrice;
      const lowest = products.reduce((a, b) => (price(a) <= price(b) ? a : b));
      const limit = intent.budgetMax
        ? " " +
          (intent.exclusiveMax ? "dưới " : "không quá ") +
          intent.budgetMax.toLocaleString("vi-VN") +
          " ₫"
        : "";
      const types = [...new Set(products.map((p) => p.category.toLowerCase()))];
      const describe = (p: any) =>
        p.name + " (" + price(p).toLocaleString("vi-VN") + " ₫)";
      if (more && !intent.category) {
        answer =
          "Mình tìm được " +
          products.length +
          " mẫu" +
          limit +
          (types.length > 1 ? ", gồm " + types.join(", ") : "") +
          ".";
      }
      if (products.length > 1) {
        if (products.some((p) => price(p) > price(lowest)))
          answer +=
            " Trong nhóm này, " + describe(lowest) + " có giá thấp nhất.";
        else
          answer +=
            " Các mẫu này cùng giá " +
            price(lowest).toLocaleString("vi-VN") +
            " ₫.";
        const other = products.find((p) => p.category !== lowest.category);
        if (other)
          answer +=
            " Nếu muốn đổi kiểu, bạn có thể xem " + describe(other) + ".";
      }
    }
    if (
      conversational &&
      products.length &&
      !comparing &&
      !alternativeProducts &&
      (pick || more || budgetSearch)
    ) {
      const first = products[0];
      const cost = advisorPrice(first).toLocaleString("vi-VN") + " ₫";
      const intro = pick
        ? "Mình chọn " + first.name + " (" + cost + ") cho bạn nhé."
        : "Mình thích nhất " + first.name + " (" + cost + ") trong nhóm này.";
      if (pick) {
        answer = personalAdvice(products, intent) ?? intro;
        if (!answer.includes("?") && intent.budgetMax > advisorPrice(first))
          answer +=
            " Bạn vẫn còn dư " +
            (intent.budgetMax - advisorPrice(first)).toLocaleString("vi-VN") +
            " ₫ so với ngân sách.";
      } else if (budgetSearch) {
        answer =
          intro +
          (products.length > 1
            ? " Mình gửi thêm vài lựa chọn cùng tầm giá để bạn so sánh nhé."
            : "");
      } else if (more && seen.size) {
        answer =
          "Còn nè! Mình tìm thêm được " +
          products.length +
          " mẫu. Bạn thử xem " +
          first.name +
          " (" +
          cost +
          ") nhé.";
      }
    }
    if (conversational && !pick && !comparing && products.length) {
      const advice = giftAdviceForResults(products, intent);
      if (
        intent.gender &&
        products.every((p) => !p.gender || p.gender === "Chưa xác định")
      ) {
        answer =
          "Mình chưa thấy mẫu nào ghi rõ dành cho " +
          intent.gender.toLowerCase() +
          " theo yêu cầu của bạn. " +
          (products.length === 1
            ? "Mẫu dưới đây chưa ghi giới tính, bạn xem thử kiểu dáng nhé."
            : "Các mẫu dưới đây chưa ghi giới tính, bạn xem thử kiểu dáng nhé.");
      } else if (advice) answer = advice;
      else if (intent.size || intent.engraving)
        answer =
          "Mình đã lọc " +
          products.length +
          " mẫu" +
          (intent.size ? " còn hàng ở kích thước " + intent.size : "") +
          (intent.engraving ? " có hỗ trợ khắc" : "") +
          ". Bạn xem thử nhé.";
      else if (
        includePendant &&
        products.every((p) => p.category === "Mặt dây chuyền")
      )
        answer =
          "Mẫu này là mặt dây bán riêng, chưa bao gồm dây đeo. Nếu đã có dây, bạn có thể cân nhắc mẫu này.";
      else if (!more || budgetSearch)
        answer = personalAdvice(products, intent) ?? answer;
    }
    if (
      conversational &&
      !askNext &&
      !more &&
      !isDiamond &&
      !products.length &&
      !comparing &&
      !missingCriteria.length
    ) {
      if (intent.size)
        answer =
          "Mình chưa tìm được mẫu còn đúng cỡ " +
          intent.size +
          " và hợp các tiêu chí bạn vừa nói. Bạn muốn giữ cỡ này và thử chất liệu khác không?";
      else if (intent.engraving)
        answer =
          "Mình chưa thấy mẫu nào hỗ trợ khắc mà vẫn hợp yêu cầu của bạn. Bạn có muốn xem các mẫu không khắc trong cùng tầm giá không?";
    }
    if (pick) for (const id of session.seenIds) seen.add(id);
    for (const item of results) seen.add(String(item._id));
    session.seenIds = Array.from(seen);
    if (usd?.budgetMax) answer = usd.note + " " + answer;
    if (!more || results.length)
      session.lastResults = results.map((item) => ({
        ...resultSummary(item),
        id: String(item._id),
      }));
    session.askedBraceletType = askBraceletType || (budgetOnly && choosingBracelet);
    session.askedGender =
      askNext && (askGender || (pending && session.askedGender === true));
    session.lastTopic = askNext ? "consult" : "catalog";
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
      ...(askGender ? { askingGender: true } : {}),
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
