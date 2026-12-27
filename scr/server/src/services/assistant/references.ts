import {
  linkedProducts,
  mentionedResults,
  requestedLinks,
} from "../advisor-links.js";
import {
  resultSummary,
  compareResults,
  understatedGift,
} from "../advisor-followup.js";
import { advisorPrice } from "../advisor-criteria.js";
import { productAdvice } from "../product-advice.js";
import { fold } from "../catalog-search.js";
import { budgetOf } from "./budget.js";
import { match } from "./ranking.js";
import type { Task } from "./plan.js";
export function resolve(
  q: string,
  items: any[],
  active?: string,
  refs: number[] = [],
) {
  const ordinals = ["", "mot", "hai", "ba", "bon", "nam"];
  const positions = [
    ...q.matchAll(
      /\b(?:mau|cai|chiec|mon|sp|san pham|va|voi) (?:thu |so )?(dau tien|dau|cuoi cung|cuoi|nhat|mot|hai|ba|bon|nam|\d{1,2})\b/g,
    ),
  ].map((m) =>
    /^cuoi/.test(m[1])
      ? items.length
      : /^(dau|nhat)/.test(m[1])
        ? 1
        : Number(m[1]) || ordinals.indexOf(m[1]),
  );
  const indexes = positions.length ? positions : refs;
  if (indexes.length)
    return indexes.every((i) => i > 0 && i <= items.length)
      ? indexes.map((i) => items[i - 1])
      : [];
  const named = mentionedResults(q, items);
  if (named.length) return named;
  if (/\b(hai|2) mau (nay|do|vua roi)\b/.test(q))
    return items.length === 2 ? items : [];
  const price = budgetOf(q).budgetMax;
  if (price) return items.filter((i) => i.priceVND === price);
  if (/\b(re hon|re nhat)\b/.test(q))
    return items.filter(
      (i) => i.priceVND === Math.min(...items.map((x) => x.priceVND)),
    );
  const color = q.match(/\bmau (do|hong|trang|den|xanh|tim)\b/)?.[1];
  if (color) return items.filter((i) => match(i, "color", color));
  if (active) return [items.find((i) => i.id === active) ?? { id: active }];
  return items.length === 1 ? items : [];
}
export async function referenceTool(
  session: any,
  message: string,
  tasks: Task[],
  refs: number[],
  open: any,
  size?: string,
) {
  const q = fold(message),
    compare = tasks.includes("COMPARE_PRODUCTS"),
    link = tasks.includes("GET_PRODUCT_LINK");
  const items: any[] = /luc nay|danh sach truoc/.test(q)
    ? (session.resultSets.at(-2)?.items ?? session.lastResults)
    : session.lastResults;
  const selected = resolve(
    q,
    items,
    /luc nay|danh sach truoc/.test(q) ? undefined : session.lastProductId,
    refs,
  );
  const numbered =
    /\b(?:mau|cai|chiec|mon|sp) (?:thu |so )?(?:\d+|dau|cuoi|hai|ba|bon|nam)\b/.test(
      q,
    ) || refs.length;
  const explicit =
    numbered ||
    !!mentionedResults(q, items).length ||
    /mau \d+|re hon|re nhat|mau (do|trang|hong|den|xanh)/.test(q);
  const requested =
    link && !explicit
      ? (requestedLinks(
          q,
          session.turns.at(-1)?.text ?? "",
          items,
          session.lastTopic,
          session.lastProductId,
        ) ?? selected)
      : compare && !explicit && !/hai mau|2 mau/.test(q)
        ? items
        : selected;
  const ambiguous =
    "Bạn muốn xem mẫu nào? Gửi mình số thứ tự trong danh sách nhé.";
  if (
    !open &&
    (!requested.length ||
      (!link && !compare && requested.length !== 1) ||
      (compare && requested.length < 2))
  )
    return { answer: ambiguous, products: [] };
  const products: any[] = open ? [open] : await linkedProducts(requested);
  if (!open && products.length !== requested.length)
    return {
      answer:
        "Có mẫu không còn hiển thị hoặc chưa xác định được. Bạn gửi lại đường dẫn nhé.",
      products: [],
    };
  for (const p of products) {
    p.priceVND = advisorPrice(p, session.intent);
    p.priceUnit =
      p.category === "Nhẫn cưới" && session.intent?.pair !== "single"
        ? "cặp"
        : "chiếc";
  }
  const p = products[0],
    blocks: string[] = [];
  if (compare)
    blocks.push(
      (!q.includes("so sanh") &&
        understatedGift(products.map(resultSummary), q)) ||
        compareResults(products.map(resultSummary), message, session.intent),
    );
  if (link) blocks.push("Bạn bấm vào tên mẫu bên dưới để xem chi tiết nhé.");
  if (tasks.includes("EXPLAIN_RECOMMENDATION")) {
    const reasons = items.find((x) => x.id === String(p._id))?.reasons;
    blocks.push(
      reasons?.length
        ? "Ở lần xếp hạng đó, " +
            p.name +
            " có các đóng góp DSS sau. " +
            reasons.join(". ")
        : "Mình không còn bảng điểm của lần gợi ý đó.",
    );
  }
  if (tasks.includes("CHECK_SIZE") && size) {
    const row = p.sizeStocks?.find(
      (r: any) => r.size === size || r.size === size + " cm",
    );
    blocks.push(
      p.name +
        (p.stock <= 0
          ? " đang hết hàng."
          : p.inventoryEstimated || !row
            ? " chưa có dữ liệu xác minh tồn cỡ " + size + "."
            : row.stock > 0
              ? " còn cỡ " + size + "."
              : " đã hết cỡ " + size + "."),
    );
  }
  if (tasks.includes("CHECK_SIZE") && !size)
    blocks.push(productAdvice(p, "size"));
  if (tasks.includes("CHECK_PRICE"))
    blocks.push(
      products
        .map(
          (x) =>
            x.name +
            " giá " +
            x.priceVND.toLocaleString("vi-VN") +
            " ₫/" +
            x.priceUnit +
            ".",
        )
        .join(" "),
    );
  if (
    tasks.includes("CHECK_AVAILABILITY") ||
    (compare && products.some((x) => !x.stock))
  )
    blocks.push(
      products
        .map(
          (x) =>
            x.name +
            (x.stock ? " còn " + x.stock + " chiếc." : " đã hết hàng."),
        )
        .join(" "),
    );
  if (
    !blocks.length ||
    (tasks.includes("PRODUCT_DETAIL") && !size && !tasks.includes("CHECK_SIZE"))
  )
    blocks.push(productAdvice(p, message));
  return { answer: blocks.join("\n"), products };
}
