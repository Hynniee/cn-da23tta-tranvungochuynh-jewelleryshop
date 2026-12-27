import { collect, reduceState, update } from "./criteria.js";
import {
  englishDetail,
  englishDetailAnswer,
  englishShopping,
  englishRecommendation,
} from "./english.js";
import { conflict } from "./budget.js";
import { cartReply } from "./cart.js";
import { reconcile, legacyUpdates, type Task } from "./plan.js";
import { safeText, topics, advice, compose } from "./response.js";
import { referenceTool, productQuestion } from "./references.js";
import { adaptive, ask } from "./consultation.js";
import { converse } from "../conversation.service.js";
import { fold } from "../catalog-search.js";
import { diamondCriteria, rankDiamonds } from "../diamond.service.js";
import { resolveWeights } from "../dss.service.js";
import {
  suggestAlternatives,
  recommendForAdvisor,
} from "../recommendation.service.js";
import {
  compareResults,
  dollarAmount,
  resultSummary,
} from "../advisor-followup.js";
import { giftAdviceForResults } from "../advisor-criteria.js";
import { consultationTurn, isBudgetOnly } from "../advisor-consultation.js";
import {
  casualReply,
  classifyAdvisorMessage,
  asksForMore,
  wantsAnyProduct,
  shortShoppingReply,
  refersToOpenProduct,
  freshAdvisorAnswer,
} from "../advisor-message.js";
import { requestedLinks, mentionedResults } from "../advisor-links.js";
import Product from "../../models/Product.js";
import { productLookup } from "../product-data.service.js";
import {
  activeProductPromotions,
  promotedProduct,
} from "../promotion.service.js";

export async function runAssistant(
  session: any,
  body: any,
  userId: string,
  started: number,
) {
  const original = body.message.trim() as string;
  const canTranslate =
    !body.rerank && !body.selectedSuggestion && !body.cartProductIds;
  const detailInEnglish = canTranslate ? englishDetail(original) : undefined;
  const english =
    canTranslate && !detailInEnglish ? englishShopping(original) : undefined;
  const message = detailInEnglish?.message ?? english?.message ?? original,
    q = fold(message),
    chat = body.channel === "chat",
    old = english?.fresh ? {} : (session.intent ?? {}),
    items = session.lastResults;
  const rerank =
    !chat &&
    body.rerank === true &&
    session.mode === "advisor" &&
    !session.isNew;
  const reply = (answer: string, tasks: Task[] = ["GENERAL_CHAT"]) => ({
    answer,
    tasks,
    products: [],
    diamonds: [],
    strategy: tasks.includes("CLARIFY") ? "ASK_ONLY" : "ADVISE_ONLY",
  });
  if (
    /^(?:hay )?(?:bat dau (?:cuoc )?hoi thoai moi|quen het (?:yeu cau|tieu chi)(?: truoc)?|xoa het (?:yeu cau|tieu chi)|reset)$/.test(
      q,
    )
  ) {
    Object.assign(session, {
      intent: {},
      turns: [],
      seenIds: [],
      lastResults: [],
      resultSets: [],
      lastProductId: undefined,
      lastTopic: "chat",
      mode: "advisor",
      askedBraceletType: false,
      askedGender: false,
    });
    return {
      ...reply("Mình đã xóa các yêu cầu trước. Bạn muốn bắt đầu với món nào?", [
        "RESET_CONTEXT",
      ]),
      conversationReset: true,
    };
  }
  if (body.cartProductIds !== undefined) {
    const previous = session.turns.at(-2)?.text ?? "";
    return cartReply(body.cartProductIds, message, previous);
  }
  const type = classifyAdvisorMessage(message),
    reaction = type.greetingOnly
      ? "Chào bạn, mình là MIRA 👋 Bạn cần mình tư vấn gì?"
      : casualReply(message);
  if (reaction && !rerank) return reply(reaction);
  const pending = !english?.fresh && session.lastTopic === "consult" && chat,
    any = wantsAnyProduct(message),
    short = items.length ? shortShoppingReply(message) : undefined;
  let more = any || asksForMore(message) || short === "more",
    pick = short === "pick";
  const links = requestedLinks(
    q,
    session.turns.at(-1)?.text ?? "",
    items,
    session.lastTopic,
    session.lastProductId,
  );
  const detailQuery = productQuestion(q);
  const stockQuestion =
    detailQuery.availability ||
    (detailQuery.sizes && /\b(con|het|nao|ton kho|co size|co ni)\b/.test(q));
  const direct =
    !rerank &&
    (stockQuestion || detailQuery.styling) &&
    !/\b(tim|loc|goi y them|so sanh|gia va|va gia|bao nhieu tien|huong dan do|cach do|duoi|toi da|ngan sach)\b/.test(
      q,
    );
  const open =
    !(
      direct &&
      items.length &&
      (detailQuery.all ||
        (!body.selectedSuggestion && mentionedResults(q, items).length))
    ) &&
    !english &&
    typeof body.productSlug === "string" &&
    body.productSlug.length <= 250 &&
    body.productSlug &&
    (body.selectedSuggestion ||
      direct ||
      refersToOpenProduct(message) ||
      /tu van them|vua mo|dang xem/.test(q));
  let product;
  if (
    open ||
    (more &&
      typeof body.productSlug === "string" &&
      body.productSlug.length < 251 &&
      !items.length)
  ) {
    const raw = await Product.findOne({
      ...productLookup(body.productSlug),
      visible: { $ne: false },
    }).lean();
    if (raw) product = promotedProduct(raw, await activeProductPromotions());
    else if (open)
      return reply("Mẫu bạn đang xem không còn hiển thị.", ["PRODUCT_DETAIL"]);
  }
  if (
    direct &&
    (open ||
      (session.mode !== "diamond" && (items.length || session.lastProductId)))
  ) {
    const tasks: Task[] = [];
    if (detailQuery.sizes) tasks.push("CHECK_SIZE");
    if (detailQuery.availability) tasks.push("CHECK_AVAILABILITY");
    if (detailQuery.styling) tasks.push("PRODUCT_DETAIL");
    const detail = await referenceTool(
      session,
      message,
      tasks,
      [],
      open ? product : undefined,
      detailQuery.size,
      detailQuery,
    );
    if (detail.products.length === 1) {
      session.lastProductId = String(detail.products[0]._id);
      session.lastTopic = "product";
    }
    if (detailInEnglish)
      detail.answer = englishDetailAnswer(detail.products, detailInEnglish);
    return { ...detail, diamonds: [], tasks, reference: true };
  }
  if (direct && stockQuestion && session.mode !== "diamond")
    return reply(
      detailInEnglish
        ? "Which item would you like me to check?"
        : "Bạn muốn kiểm tra tồn kho mẫu nào? Gửi mình tên hoặc đường dẫn sản phẩm nhé.",
      ["CLARIFY"],
    );
  const usd = await dollarAmount(message);
  if (usd && (usd.conversion || !usd.budgetMax)) {
    if (!english) return reply(usd.note);
    const { changes } = collect(message, old);
    session.intent = reduceState(
      old,
      changes.filter((u) => !u.field.startsWith("budget")),
      q,
    );
    session.mode = "advisor";
    return reply(
      "I couldn’t verify the USD to VND exchange rate. Could you give me your budget in VND?",
      ["CLARIFY"],
    );
  }
  const quickCompare =
    /^(?:so sanh|(?:cai|mau) nao (?:ok|hop|re|dep|tot) hon)(?: di| vay)?$/.test(
      q,
    );
  const ai =
    english ||
    rerank ||
    quickCompare ||
    usd?.amountOnly ||
    /^xem (them|tiep)$/.test(q)
      ? undefined
      : await converse(
          message,
          session.turns,
          old,
          open ? product : undefined,
          items,
          usd?.note,
          false,
          !chat,
        );
  const plan = ai?.kind === "plan" ? ai : undefined;
  const tasks: Task[] = (plan?.tasks ?? []).filter(
    (t) => t !== "RESET_CONTEXT",
  );
  const add = (t: Task) => {
    if (!tasks.includes(t) && tasks.length < 6) tasks.push(t);
  };
  const has = (...types: Task[]) => types.some((t) => tasks.includes(t));
  const localTopics = topics(q);
  if (!open) for (const t of localTopics) add(t);
  const blocks = tasks
    .filter((t) =>
      ["KNOWLEDGE_QUESTION", "PERSONAL_ADVICE", "STORE_POLICY"].includes(t),
    )
    .map((t) => advice(t, q + " " + fold(plan?.topic ?? "")));
  if (
    has("PERSONAL_ADVICE") &&
    !has("SEARCH_PRODUCTS", "RECOMMEND_PRODUCTS", "REFINE_SEARCH") &&
    /ngon tay|dang tay|cach chon nhan cuoi/.test(q) &&
    !/tim |goi y|cho xem|dung hoi|khoi hoi/.test(q) &&
    !old.stopAsking &&
    !old.slots?.style &&
    !old.style &&
    !open
  ) {
    const state = reduceState(old, []);
    const prompt = ask(
      state,
      "style",
      "Bạn thích kiểu trơn tối giản hay muốn có điểm nhấn?",
    );
    session.intent = state;
    return {
      ...reply([...blocks, prompt.followUp].join("\n\n"), tasks),
      ...prompt,
      strategy: "ADVISE_AND_ASK",
    };
  }
  const comparison =
    (!/\bco mau nao dep\b/.test(q) &&
      /\b(so sanh|(?:mau|cai|mon|chiec) nao (?:ok|hop|re|tot|dep|dang)|nen (?:chon|mua) mau nao)\b/.test(
        q,
      )) ||
    has("COMPARE_PRODUCTS");
  const shopping =
    /\b(tim|goi y|cho (?:minh |tui )?xem|mua qua|muon mua|mua tang|co mau|xem mau|mua nhan|mua gi|xem het|khong muon tra loi|dung hoi|khoi hoi)\b/.test(
      q,
    ) || has("SEARCH_PRODUCTS", "REFINE_SEARCH", "RECOMMEND_PRODUCTS");
  if (
    !open &&
    !shopping &&
    localTopics.length &&
    !/chua biet .*mua|phan van/.test(q) &&
    !has(
      "GET_PRODUCT_LINK",
      "CHECK_PRICE",
      "CHECK_SIZE",
      "PRODUCT_DETAIL",
      "CHECK_AVAILABILITY",
      "EXPLAIN_RECOMMENDATION",
    ) &&
    !/\b(mau|cai) (?:thu|so|nay|do|dau|cuoi)\b/.test(q)
  )
    return reply(blocks.join("\n\n"), tasks);
  const shoppingText =
    blocks.length && shopping
      ? message
          .split(/[,?!;]|\s+(?:rồi|và|đồng thời)\s+/i)
          .filter(
            (s) =>
              !topics(fold(s)).length || /tim|goi y|mua|cho xem/.test(fold(s)),
          )
          .join(" ")
      : message;
  const { local, changes } = collect(rerank ? "" : shoppingText, old);
  const turn = consultationTurn(q, local, pending);
  const compareSearch =
    comparison &&
    !plan?.references.length &&
    !!(local.category || local.material || local.budgetMax) &&
    !/\b(mau|cai) (thu|so|\d+|nay|do)\b/.test(q);
  const chooseTwo =
    items.length >= 2 &&
    /\b(chon|loc|lay|goi y|chot)\b.*\b(2|hai) (mau|mon|sp|san pham|cai)\b/.test(
      q,
    );
  const focused =
    items.length === 2 &&
    /\b(nhe nhang|thanh lich|tinh cach|gu cua)\b/.test(q) &&
    !shopping;
  if (links || /\blink\b/.test(q)) add("GET_PRODUCT_LINK");
  if ((comparison && !compareSearch) || focused) add("COMPARE_PRODUCTS");
  if (/\b(tai sao|vi sao|ly do)\b.*\b(goi y|chon|de xuat)\b/.test(q))
    add("EXPLAIN_RECOMMENDATION");
  const referring =
    !!open ||
    /\b(mau|cai|chiec|sp|mon|san pham) (?:nay|do|kia|luc nay|dau|cuoi|thu|so|re hon|\d+(?:k|tr)?|co vien|co da)\b/.test(
      q,
    ) ||
    (!shopping && !local.budgetMax && !!mentionedResults(q, items).length) ||
    plan?.references.length;
  if (
    referring ||
    has("PRODUCT_DETAIL", "CHECK_SIZE", "CHECK_PRICE", "CHECK_AVAILABILITY") ||
    (session.lastProductId && /^(?:gia|con size|con hang|bao nhieu)\b/.test(q))
  ) {
    if (/\b(size|ni|kich thuoc)\b/.test(q)) add("CHECK_SIZE");
    if (/\b(gia|bao nhieu tien)\b/.test(q) && !q.includes("danh gia"))
      add("CHECK_PRICE");
    if (/con hang|ton kho|het hang/.test(q)) add("CHECK_AVAILABILITY");
    if (
      !has(
        "CHECK_SIZE",
        "CHECK_PRICE",
        "CHECK_AVAILABILITY",
        "GET_PRODUCT_LINK",
        "EXPLAIN_RECOMMENDATION",
        "COMPARE_PRODUCTS",
      )
    )
      add("PRODUCT_DETAIL");
  }
  if (
    !compareSearch &&
    !more &&
    !chooseTwo &&
    session.mode !== "diamond" &&
    has(
      "GET_PRODUCT_LINK",
      "COMPARE_PRODUCTS",
      "PRODUCT_DETAIL",
      "CHECK_AVAILABILITY",
      "CHECK_PRICE",
      "CHECK_SIZE",
      "EXPLAIN_RECOMMENDATION",
    )
  ) {
    const detail = await referenceTool(
      session,
      message,
      tasks,
      plan?.references ?? [],
      open ? product : undefined,
      local.size,
    );
    const personal =
      ai?.kind === "product" &&
      product &&
      !has("CHECK_PRICE", "CHECK_AVAILABILITY", "CHECK_SIZE", "STORE_POLICY")
        ? safeText(ai.answer, product)
        : undefined;
    blocks.push(personal || detail.answer);
    if (detail.products.length === 1) {
      session.lastProductId = String(detail.products[0]._id);
      session.lastTopic = "product";
    }
    if (
      !has("SEARCH_PRODUCTS", "RECOMMEND_PRODUCTS", "REFINE_SEARCH") ||
      (referring && !/tim them|tim .*khac|goi y .*khac/.test(q))
    )
      return {
        ...detail,
        diamonds: [],
        answer: blocks.join("\n\n"),
        tasks,
        reference: true,
      };
  }
  if (
    blocks.length &&
    !shopping &&
    !compareSearch &&
    !has("MORE_PRODUCTS") &&
    !/chua biet .*mua|phan van/.test(q)
  )
    return reply(blocks.join("\n\n"), tasks);
  if (has("CLARIFY") && !shopping)
    return reply("Bạn nói rõ hơn điều mình cần ưu tiên được không?", tasks);
  if (
    ai?.kind === "chat" &&
    !shopping &&
    (!changes.length || /viet |dich |ke chuyen/.test(q))
  )
    return reply(
      safeText(ai.answer) ?? "Mình chưa xác minh được thông tin này.",
    );
  more ||=
    has("MORE_PRODUCTS") || (ai?.kind === "search" && ai.action === "more");
  pick ||=
    has("PICK_PRODUCT") || (ai?.kind === "search" && ai.action === "pick");
  const bracelet =
    chat &&
    !local.category &&
    /\blac\b/.test(q) &&
    !/\b(lien lac|lac duong|lac rang|lac lu|dich|viet)\b/.test(q);
  if (pending && session.askedBraceletType && /\b(tay|chan)\b/.test(q))
    changes.push(
      update("category", q.includes("chan") ? "Lắc chân" : "Lắc tay"),
    );
  if (turn.self) changes.push(update("recipient", "self"));
  if (local.recipient && !changes.some((x) => x.field === "recipient"))
    changes.push(update("recipient", local.recipient));
  if (usd?.budgetMax) {
    if (english?.around && !usd.budgetMin)
      changes.push(update("budgetTarget", usd.budgetMax, "PREFERRED"));
    else
      changes.push({
        ...update("budgetMax", usd.budgetMax),
        operator: q.includes("duoi") ? "LT" : "LTE",
      });
    if (usd.budgetMin) changes.push(update("budgetMin", usd.budgetMin));
  }
  if (more && product && !items.length && !old.category && !any)
    changes.push(update("category", product.category));
  if (q.includes("chat lieu khac") && old.material)
    changes.push(update("material", old.material, "EXCLUDED", "ADD"));
  if (old.category === "Dây chuyền" && /^(mat|mat thoi|co day roi)$/.test(q))
    changes.push(update("category", "Mặt dây chuyền"));
  const diamond =
    !local.category &&
    !any &&
    !/khong .*kim cuong/.test(q) &&
    (has("DIAMOND_RECOMMENDATION") ||
      session.mode === "diamond" ||
      /kim cuong roi|carat|4cs/.test(q) ||
      (!old.category && q.includes("kim cuong")));
  if (
    !rerank &&
    !more &&
    !pick &&
    !pending &&
    !bracelet &&
    !chooseTwo &&
    !usd &&
    !shopping &&
    !turn.start &&
    !compareSearch &&
    !has("DIAMOND_RECOMMENDATION") &&
    ai?.kind !== "search" &&
    ((!changes.length &&
      !type.hasRequest &&
      !/giu nguyen|doi phong cach/.test(q)) ||
      /^(viet |dich |ke chuyen|thoi tiet|tu van cach hoc)/.test(q))
  )
    return reply(freshAdvisorAnswer(message));
  const mode = diamond ? "diamond" : "advisor";
  const base = mode !== session.mode ? {} : old;
  if (
    compareSearch &&
    /^so sanh cac /.test(q) &&
    local.category &&
    old.category !== local.category &&
    !local.material &&
    old.material
  )
    changes.push(update("material", old.material, "REQUIRED", "REMOVE"));
  if (any)
    for (const field of ["category", "material"] as const)
      if (!changes.some((u) => u.field === field))
        for (const value of old.slots?.[field]?.values ??
          (old[field] ? [old[field]] : []))
          changes.push(update(field, value, "REQUIRED", "REMOVE"));
  const merged = reconcile(
    changes,
    plan?.criteriaUpdates ??
      (ai?.kind === "search" ? legacyUpdates(ai.intent) : []),
    q,
  );
  if (!merged)
    return reply(
      "Mình hiểu chưa thống nhất các điều kiện. Bạn nhắc lại tiêu chí cần đổi nhé?",
      ["CLARIFY"],
    );
  if (english && merged.some((u) => u.field.startsWith("budget"))) {
    for (const field of [
      "budgetTarget",
      "budgetMax",
      "budgetMin",
      "optimization",
    ] as const) {
      if (base[field] != null && !merged.some((u) => u.field === field))
        merged.push(update(field, null, "UNKNOWN", "CLEAR"));
    }
  }
  const c = reduceState(base, merged, q);
  if (conflict(c))
    return reply(
      "Hai giới hạn ngân sách đang mâu thuẫn. Bạn muốn mức thấp nhất và cao nhất là bao nhiêu?",
      ["CLARIFY"],
    );
  if (local.priorities?.length && c.slots.budgetMax?.strength !== "ANY")
    c.priorities = local.priorities;
  if (plan?.stopAsking) c.stopAsking = true;
  if (diamond) Object.assign(c, diamondCriteria(message, base));
  else if (body.weights === null) delete c.weights;
  else if (body.weights !== undefined) c.weights = body.weights;
  session.intent = c;
  session.mode = mode;
  const seen = new Set<string>(
    more
      ? [...session.seenIds, ...items.map((i: any) => i.id).filter(Boolean)]
      : [],
  );
  if (more && product) seen.add(String(product._id));
  if (more && items.some((i: any) => !i.id))
    for (const id of await Product.distinct("_id", {
      name: { $in: items.filter((i: any) => !i.id).map((i: any) => i.name) },
    }))
      seen.add(String(id));
  if (diamond) {
    add("DIAMOND_RECOMMENDATION");
    const missingCriteria = ["budgetMax", "targetCarat"].filter((f) => !c[f]);
    const diamonds = missingCriteria.length
      ? []
      : await rankDiamonds({ ...c, limit: 5 }, seen);
    const answer = missingCriteria.length
      ? missingCriteria[0] === "budgetMax"
        ? "Ngân sách tối đa của bạn là bao nhiêu?"
        : "Bạn muốn kim cương khoảng bao nhiêu carat?"
      : diamonds.length
        ? "Mình gợi ý kim cương " + diamonds[0].code + " theo điểm 4Cs."
        : "Mình chưa tìm thấy kim cương phù hợp trong ngân sách.";
    return {
      tasks,
      answer: [...blocks, answer].join("\n"),
      diamonds,
      products: [],
      missingCriteria,
      seen,
    };
  }
  const automaticWeights = resolveWeights({ ...c, weights: undefined });
  resolveWeights(c);
  const common = { automaticWeights, diamonds: [], products: [], tasks };
  const question = (
    a: ReturnType<typeof ask>,
    missingCriteria: string[] = [],
  ) => {
    session.lastTopic = "consult";
    add("CLARIFY");
    return {
      ...common,
      ...a,
      missingCriteria,
      answer: [...blocks, a.followUp].join("\n"),
      strategy: "ASK_ONLY",
    };
  };
  session.askedBraceletType = bracelet;
  if (bracelet)
    return question(ask(c, "category", "Bạn muốn xem lắc tay hay lắc chân?"));
  if (
    !chat &&
    !c.category &&
    !c.material &&
    !c.stone &&
    !c.budgetMax &&
    turn.gift &&
    !c.recipient &&
    !c.occasion
  )
    return question(ask(c, "recipient", "Bạn muốn mua quà cho ai?"), [
      "category",
      "budgetMax",
    ]);
  const broadGift =
    chat && !!c.recipient && !c.category && !!c.slots.gender?.values.length;
  const includePendant =
    chat &&
    c.category === "Dây chuyền" &&
    c.material === "Bạc" &&
    !c.size &&
    /ca hai|ca 2/.test(q);
  const includeWedding =
    chat &&
    c.category === "Nhẫn" &&
    !c.gender &&
    !c.size &&
    !compareSearch &&
    !/chi|khong nhan cuoi|nhan thuong/.test(q) &&
    (!c.occasion || c.occasion === "Quà tặng") &&
    !!(pending || turn.start);
  const rec = await recommendForAdvisor(
    userId,
    pick ? 1 : chooseTwo || broadGift ? 2 : 5,
    {
      ...c,
      giftChat: chat,
      includePendant,
      includeWedding,
      comparing: compareSearch,
    },
    seen,
    true,
    false,
    pick || chooseTwo ? new Set(items.map((x: any) => x.id)) : undefined,
  );
  const guided =
    chat &&
    turn.start &&
    !pending &&
    !more &&
    !local.excludeMaterial &&
    !/\b(tim|goi y)\b/.test(q) &&
    !c.budgetTarget;
  const prompt = adaptive(
    c,
    rec.candidates,
    guided || !!(pending && /^(lac )?(tay|chan)( di)?$/.test(q)),
    pending && !/^(lac )?(tay|chan)( di)?$/.test(q),
    chat && isBudgetOnly(q, local),
    turn.gift,
    !!(
      more ||
      pick ||
      rerank ||
      compareSearch ||
      chooseTwo ||
      english ||
      usd ||
      q.includes("chat lieu khac") ||
      changes.some((u) => u.field === "material" && u.strength === "ANY") ||
      (turn.direct &&
        !(
          pending &&
          turn.anyGender &&
          !c.budgetMax &&
          !c.budgetTarget &&
          c.category === "Nhẫn"
        ))
    ),
  );
  if (prompt?.only) return question(prompt);
  const products = rec.products;
  add(
    more
      ? "MORE_PRODUCTS"
      : pick
        ? "PICK_PRODUCT"
        : compareSearch
          ? "COMPARE_PRODUCTS"
          : "SEARCH_PRODUCTS",
  );
  if (usd) blocks.push(usd.note);
  if (!products.length) {
    let no =
      more && seen.size
        ? "Mình đã gửi hết các mẫu còn hàng phù hợp rồi."
        : "Hiện không có mẫu " +
          (c.category ?? "trang sức").toLowerCase() +
          (c.gender ? " " + c.gender.toLowerCase() : "") +
          (c.budgetMax
            ? " trong giới hạn " + c.budgetMax.toLocaleString("vi-VN") + " ₫"
            : "") +
          (c.excludeMaterial
            ? " không dùng " + c.excludeMaterial.toLowerCase()
            : "") +
          " đáp ứng đủ điều kiện.";
    if (q.includes("chat lieu khac"))
      no = "Mình đã kiểm tra chất liệu khác. " + no;
    if (rec.closestPrice != null)
      no +=
        " Mẫu " +
        (rec.closestMaterial ?? "") +
        " thấp nhất là " +
        rec.closestPrice.toLocaleString("vi-VN") +
        " ₫, cao hơn ngân sách " +
        (rec.closestPrice - (c.budgetMax ?? 0)).toLocaleString("vi-VN") +
        " ₫.";
    if (
      !chat &&
      c.category &&
      !more &&
      !pick &&
      !rerank &&
      !compareSearch &&
      (c.stone || c.material) &&
      !/(bat buoc|phai la|chi lay|chi tim|duy nhat)/.test(q)
    ) {
      const alternatives = await suggestAlternatives(userId, c);
      if (alternatives.length) {
        const label =
          "Nhóm thay thế, không khớp đầy đủ " +
          [c.material, c.stone].filter(Boolean).join(" và ") +
          ". Mình vẫn giữ ngân sách và các điều kiện loại trừ.";
        return {
          ...common,
          answer: [...blocks, no, label].join("\n"),
          products: alternatives,
          alternatives,
          matchedProducts: [],
          alternativeProducts: true,
          seen,
          strategy: "ALTERNATIVES_ONLY",
        };
      }
    }
    if (
      !chat &&
      !c.budgetMax &&
      !c.budgetTarget &&
      !c.budgetMin &&
      !c.stopAsking &&
      !c.slots.budgetMax
    )
      return question(
        ask(c, "budgetMax", no + " Ngân sách tối đa của bạn là bao nhiêu?"),
      );
    blocks.push(
      no +
        (c.stopAsking
          ? ""
          : " Bạn có thể điều chỉnh khoảng giá hoặc chất liệu để xem thêm."),
    );
  } else if (compareSearch)
    blocks.push(compareResults(products.map(resultSummary), message, c));
  else {
    const first = products[0];
    const summary = "Có " + rec.total + " mẫu phù hợp. ";
    const gift = giftAdviceForResults(products, c);
    blocks.push(
      !chat && !pick && !c.budgetTarget && !c.optimization
        ? "Theo điểm DSS, “" +
            first.name +
            "” là lựa chọn phù hợp nhất trong nhóm này."
        : pick
          ? "Mình chọn " + first.name + " cho bạn."
          : gift && (includeWedding || includePendant)
            ? gift
            : summary +
              (c.optimization === "cheapest"
                ? "Mẫu có giá thấp nhất là " + first.name + "."
                : c.budgetTarget
                  ? "Mình xếp các mẫu gần mức giá bạn muốn lên trước."
                  : "Mình gợi ý “" +
                    first.name +
                    "” vì mẫu này đứng đầu theo các tiêu chí bạn chọn."),
    );
    if (products.some((p) => p.selectionReason === "diversity"))
      blocks.push(
        "Mình xen kẽ các lựa chọn có điểm gần nhau để bạn dễ so sánh.",
      );
  }
  const followUp = prompt?.followUp;
  const answer = english
    ? englishRecommendation(
        products,
        english.friend || c.recipient === "Bạn bè",
        c.budgetTarget,
        c.budgetMax,
        c.exclusiveMax,
      )
    : plan
      ? await compose(blocks, followUp, prompt?.questionField, started, {
          message,
          tasks,
          criteria: c.slots,
          products: products.map((p) => ({
            name: p.name,
            priceVND: p.priceVND,
            priceUnit: p.priceUnit,
            reasons: p.reasons,
          })),
        })
      : [...blocks, followUp].filter(Boolean).join("\n\n");
  if (pick || chooseTwo) for (const id of session.seenIds) seen.add(id);
  return {
    ...common,
    ...prompt,
    answer,
    products,
    seen,
    strategy: followUp ? "RECOMMEND_AND_ASK" : "RECOMMEND_ONLY",
    optionalCriteria: ["material", "style", "occasion"].filter(
      (k) => !c.slots[k as "style"],
    ),
  };
}
