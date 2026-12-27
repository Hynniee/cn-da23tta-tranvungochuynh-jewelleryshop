import { fold } from "../catalog-search.js";
export function budgetOf(message: string) {
  const q = fold(message);
  if (
    /\b(?:gia|ngan sach) (?:nao cung duoc|khong quan trong|khong gioi han)|\b(?:bo|khong can) (?:gioi han )?(?:gia|ngan sach)\b/.test(
      q,
    )
  )
    return { priceAny: true };
  if (/\bre nhat|gia thap nhat/.test(q) && !/\d/.test(q))
    return { optimization: "cheapest" };
  const text = message
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/(\d{1,3}(?:[., ]\d{3})+)(?=d\b)/g, (v) => v.replace(/\D/g, ""))
    .replace(/vang(?: trang| hong)?\s*\d{1,2}\s*k\b/g, "")
    .replace(/(\d+)\s*(?:trieu|tr)\s*(\d{1,3})\b/g, "$1.$2 trieu")
    .replace(
      /(\d+)\s*(?:-|–|den|toi)\s*(\d+)\s*(trieu|tr\b|nghin|ngan|k\b)/g,
      "$1 $3 den $2 $3",
    )
    .replace(/\b\d{1,3}(?:[., ]\d{3})+\b(?=\s*(?:d|vnd|₫|\b|$))/g, (v) =>
      v.replace(/\D/g, ""),
    )
    .replace(/(\d)[.,](\d{3})(?=d)/g, "$1$2");
  const amounts = [
    ...text.matchAll(
      /\b(?:(\d+(?:[.,]\d+)?)\s*(trieu|tr|m|nghin|ngan|k)\b|(\d{5,})(?!\d))/g,
    ),
  ];
  const out: Record<string, any> = {};
  for (const [i, m] of amounts.entries()) {
    const value = m[3]
      ? Number(m[3])
      : Math.round(
          Number(m[1].replace(",", ".")) *
            (/nghin|ngan|k/.test(m[2]) ? 1000 : 1e6),
        );
    const before = text.slice(0, m.index).trim();
    if (
      (/(?:^| )(?:tren|hon|tu|toi thieu|it nhat)$/.test(before) &&
        !/(?:nho|it|thap) hon$/.test(before)) ||
      (!i && amounts.length > 1 && !/duoi|toi da/.test(before))
    ) {
      out.budgetMin = value;
      out.exclusiveMin = /(tren|hon)$/.test(before);
    } else if (
      /(?:tam|khoang|quanh|xap xi)$/.test(before) &&
      !/(do lai|tro xuong|toi da)/.test(q)
    )
      out.budgetTarget = value;
    else {
      out.budgetMax = value;
      out.exclusiveMax = /(duoi|it hon|thap hon|nho hon)$/.test(before);
    }
  }
  if (/\bre nhat|gia thap nhat/.test(q)) out.optimization = "cheapest";
  return out;
}
export function conflict(c: any) {
  return (
    ["budgetMin", "budgetMax", "budgetTarget"].some(
      (k) => c[k] != null && (!Number.isSafeInteger(c[k]) || c[k] < 0),
    ) ||
    c.budgetMin > c.budgetMax ||
    (c.budgetMin != null &&
      c.budgetMin === c.budgetMax &&
      (c.exclusiveMin || c.exclusiveMax))
  );
}
