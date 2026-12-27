import Product from "../models/Product.js";
import { fold } from "./catalog-search.js";
import {
  activeProductPromotions,
  promotedProduct,
} from "./promotion.service.js";

type Result = { id?: string; name?: string; priceVND?: number };

export function mentionedResults(text: string, results: Result[]) {
  const line = " " + fold(text) + " ";
  const matches = results.filter(
    (item) => item.name && line.includes(" " + fold(item.name) + " "),
  );
  // Prefer the complete name when another product name is its prefix.
  return matches.filter(
    (item) =>
      !matches.some(
        (other) =>
          other !== item &&
          fold(other.name!).startsWith(fold(item.name!) + " "),
      ),
  );
}

export function requestedLinks(
  question: string,
  previous: string,
  results: Result[],
  topic?: string | null,
  productId?: string | null,
): Result[] | undefined {
  const link = /\b(link|duong dan|lien ket)\b/.test(question);
  const show =
    /^(?:(?:sp|san pham|mau|cai|em|mon) (?:do |day |nay )?)?(?:dau|o dau|dau roi|xem o dau|mua o dau|cho (?:t|minh|tui) xem)(?: vay| the| a| nhi| ne| di| ban| shop| roi)*$/.test(
      question,
    );
  if (!link && !show) return;
  if (
    link &&
    /\b(youtube|facebook|tiktok|instagram|website|google|bai viet)\b/.test(
      question,
    )
  )
    return;
  const named = mentionedResults(question, results);
  if (named.length) return named;
  const index = question.match(
    /\b(?:mau|sp|san pham|cai|mon) (?:thu |so )?(\d+)\b/,
  );
  if (index) return results.slice(Number(index[1]) - 1, Number(index[1]));
  if (topic === "product" && productId) return [{ id: productId }];
  const mentioned = mentionedResults(previous, results);
  if (mentioned.length && !/\b(tat ca|ca danh sach)\b/.test(question))
    return mentioned;
  if (results.length && (topic === "catalog" || topic === "product" || !topic))
    return results;
}

export async function linkedProducts(items: Result[]) {
  if (!items.length) return [];
  const [rows, promotions] = await Promise.all([
    Product.find({
      visible: { $ne: false },
      $or: [
        { _id: { $in: items.map((i) => i.id).filter(Boolean) } },
        {
          name: {
            $in: items
              .filter((i) => !i.id)
              .map((i) => i.name)
              .filter(Boolean),
          },
        },
      ],
    }).lean(),
    activeProductPromotions(),
  ]);
  const products = rows.map((row) => promotedProduct(row, promotions));
  return items
    .flatMap((item) => {
      const matches = products.filter((p) =>
        item.id ? String(p._id) === item.id : p.name === item.name,
      );
      if (matches.length === 1) return matches;
      const samePrice = matches.filter(
        (p) => (p.salePrice ?? p.price) === item.priceVND,
      );
      return samePrice.length === 1 ? samePrice : [];
    })
    .filter((p, i, list) => list.indexOf(p) === i);
}
