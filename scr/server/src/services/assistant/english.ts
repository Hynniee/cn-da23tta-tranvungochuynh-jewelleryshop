import { fold } from "../catalog-search.js";

// Map English shopping terms to the same catalogue vocabulary used by collect().
const terms: [RegExp, string][] = [
  [/\bwedding (?:rings?|bands?)\b/gi, "nhẫn cưới"],
  [/\brings?\b/gi, "nhẫn"],
  [/\bnecklaces?\b/gi, "dây chuyền"],
  [/\bpendants?\b/gi, "mặt dây chuyền"],
  [/\bearrings?\b/gi, "bông tai"],
  [/\bbracelets?\b/gi, "lắc tay"],
  [/\bbangles?\b/gi, "vòng tay"],
  [/\banklets?\b/gi, "lắc chân"],
  [/\b(?:sterling silver|925 silver)\b/gi, "bạc 925"],
  [/\bsilver\b/gi, "bạc"],
  [/\bwhite gold\b/gi, "vàng trắng"],
  [/\brose gold\b/gi, "vàng hồng"],
  [/\bgold\b/gi, "vàng"],
  [/\bdiamonds?\b/gi, "kim cương"],
  [/\bpearls?\b/gi, "ngọc trai"],
  [/\b(?:for )?(?:my |a )?(?:best |close )?friend\b/gi, "tặng bạn mình"],
  [/\bfor (?:my )?(?:mother|mom|mum)\b/gi, "tặng mẹ mình"],
  [/\bfor (?:my )?(?:girlfriend|boyfriend|partner)\b/gi, "tặng người yêu"],
  [/\bfor myself\b/gi, "cho bản thân"],
  [/\bbirthday\b/gi, "sinh nhật"],
  [/\banniversary\b/gi, "kỷ niệm"],
  [/\bminimal(?:ist)?\b/gi, "tối giản"],
  [/\belegant\b/gi, "thanh lịch"],
  [/\bclassic\b/gi, "cổ điển"],
  [/\b(?:around|about|roughly|approximately|close to)\b/gi, "khoảng"],
  [/\b(?:up to|at most|no more than|maximum|max)\b/gi, "tối đa"],
  [/\b(?:under|below|less than)\b/gi, "dưới"],
  [/\b(?:above|over|more than)\b/gi, "trên"],
  [/\b(?:million|mil)\b/gi, "triệu"],
  [/\bcheapest\b/gi, "rẻ nhất"],
  [/\b(?:without|excluding)\b/gi, "không dùng"],
];
export function englishShopping(message: string) {
  const q = fold(message);
  if (
    !/\b(rings?|necklaces?|earrings?|pendants?|bracelets?|anklets?|bangles?|show me|i want|i need|recommend|looking for|my budget|under|around|up to|below|how about|at most|cheapest|about|less than)\b/.test(
      q,
    )
  )
    return;
  if (
    /\b(nhan|day chuyen|bong tai|tim|cho minh|tu van|goi y|mau nay|gia|con hang|phoi do|trong gio)\b/.test(
      q,
    )
  )
    return;
  if (
    !/\b(rings?|necklaces?|earrings?|pendants?|bracelets?|anklets?|bangles?|silver|gold|jewelry|jewellery|vnd|usd|dollars?|million|budget)\b/.test(
      q,
    ) &&
    !/\$\s*\d/.test(message)
  )
    return;
  if (
    /\b(how many|in stock|what size|which size|how to|how do|how much is|what is|compare|cart|return policy)\b/.test(
      q,
    )
  )
    return;
  const translated = terms.reduce(
    (text, [pattern, value]) => text.replace(pattern, value),
    message,
  );
  return {
    message: "tìm " + translated,
    fresh:
      /\b(i want|i need|looking for|buy|show me|recommend|find me)\b/.test(q) &&
      /\b(rings?|necklaces?|earrings?|pendants?|bracelets?|anklets?|bangles?)\b/.test(
        q,
      ),
    friend: /\bfriend\b/.test(q),
    around: /\b(around|about|roughly|approximately|close to)\b/.test(q),
  };
}

export function englishRecommendation(
  products: any[],
  friend: boolean,
  target?: number,
  max?: number,
  exclusive?: boolean,
) {
  const money = (n: number) => n.toLocaleString("en-US") + " VND";
  if (!products.length)
    return "I couldn't find an in-stock match. Would you like to change the budget or material?";
  const first = products[0];
  const price = first.priceVND ?? first.salePrice ?? first.price;
  const budget = target
    ? "around " + money(target)
    : max
      ? (exclusive ? "under " : "up to ") + money(max)
      : "";
  return [
    friend
      ? "For your friend, I’d suggest " + first.name + "."
      : "I’d suggest " + first.name + ".",
    "It costs " +
      money(price) +
      (first.priceUnit === "cặp" ? " per pair" : "") +
      ".",
    budget ? "I used a budget of " + budget + "." : "",
    first.category === "Nhẫn" && friend
      ? "If you’re unsure of their ring size, check a ring they wear on the same finger."
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}
export function englishDetail(message: string) {
  const q = fold(message);
  const ordinal = q.match(/\b(first|second|third|fourth|fifth)\b/)?.[1];
  const ref = ordinal
    ? "mẫu thứ " +
      (["first", "second", "third", "fourth", "fifth"].indexOf(ordinal) + 1)
    : /\b(each|all|both)\b/.test(q)
      ? "mỗi mẫu"
      : "";
  const size = q.match(/\bsize (\d{1,2})\b/)?.[1];
  if (
    /\b(what sizes?|which sizes?|available sizes?|size \d{1,2})\b/.test(q) &&
    /\b(available|left|in stock|what sizes|which sizes|do you have|how many)\b/.test(
      q,
    )
  )
    return {
      message: ref + " còn size " + (size ?? "nào"),
      kind: "sizes",
      size,
    };
  if (
    /\b(how many|stock level|in stock|quantity)\b/.test(q) &&
    /\b(left|remaining|available|stock|do you have|quantity)\b/.test(q)
  )
    return { message: ref + " còn bao nhiêu sản phẩm", kind: "stock" };
  if (
    /\b(how (?:should|can|do) i (?:style|wear)|what (?:should|can|do) i wear with)\b/.test(
      q,
    )
  )
    return { message: ref + " phối đồ thế nào", kind: "styling" };
}

export function englishDetailAnswer(
  products: any[],
  request: NonNullable<ReturnType<typeof englishDetail>>,
) {
  if (!products.length)
    return "Which item do you mean? Please give me its number in the list.";
  return products
    .map((p) => {
      if (request.kind === "styling") {
        const category = fold(p.category);
        const tip = /tay/.test(category)
          ? "try a white shirt with rolled-up sleeves and wear your watch on the other wrist"
          : /nhan/.test(category)
            ? "try a cream blazer and leave the adjacent fingers bare so the ring stands out"
            : /tai/.test(category)
              ? "try a boat neckline and tie your hair back to highlight the earrings"
              : "try a simple solid-colour outfit and keep other accessories minimal";
        return "With " + p.name + ", " + tip + ".";
      }
      if (!Number.isSafeInteger(p.stock) || p.stock < 0)
        return p.name + ": stock could not be verified.";
      if (!p.stock) return p.name + ": out of stock.";
      if (request.kind === "stock")
        return p.name + ": " + p.stock + " in stock.";
      if (p.inventoryEstimated || !p.sizeStocks?.length)
        return p.name + ": I can't verify stock by size.";
      const rows = p.sizeStocks.filter(
        (r: { size: string }) =>
          !request.size ||
          r.size === request.size ||
          r.size === request.size + " cm",
      );
      if (!rows.length) return p.name + ": I can't verify that size.";
      const sizes = rows
        .filter((r: { stock: number }) => r.stock > 0)
        .map(
          (r: { size: string; stock: number }) =>
            r.size + " (" + r.stock + " left)",
        );
      return (
        p.name +
        (sizes.length
          ? ": available sizes: " + sizes.join(", ") + "."
          : ": out of stock in the requested size.")
      );
    })
    .join("\n\n");
}
