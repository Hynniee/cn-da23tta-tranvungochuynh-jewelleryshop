import { fold } from "../catalog-search.js";
import { advisorPrice } from "../advisor-criteria.js";
import type { Field, State } from "./criteria.js";
type Product = Record<string, any>;
export function available(p: Product, f: string) {
  const data =
    f === "size"
      ? p.inventoryEstimated
        ? []
        : p.sizeStocks?.filter((r: any) => r.stock > 0).map((r: any) => r.size)
      : f === "additionalNeeds"
        ? p.tags
        : f === "engraving"
          ? p.engravingAllowed
          : p[f];
  return (Array.isArray(data) ? data : [data])
    .filter(
      (x) =>
        x != null &&
        String(x).trim() &&
        !/^(?:chua xac dinh|khong ro|unknown|n a)$/.test(fold(String(x))),
    )
    .map(String);
}
export function match(p: Product, f: string, v: string) {
  const wanted = fold(v);
  return available(p, f).some((x) => {
    const actual = fold(x);
    if (f === "category")
      return (
        actual.replace("lac tay", "vong tay") ===
        wanted.replace("lac tay", "vong tay")
      );
    if (f === "size") return actual === wanted || actual === wanted + " cm";
    if (f === "color") return (" " + actual + " ").includes(" " + wanted + " ");
    if (f === "stone" && wanted === "khong dinh da")
      return /^khong( (gan |dinh |co )?da)?$/.test(actual);
    return x.split(/[,/;+]/).some((part) => {
      const key = fold(part);
      if (key === wanted) return true;
      if (f === "material") {
        if (wanted === "bac")
          return /^(bac(\b|\d)|((sterling|925) )?silver\b)/.test(key);
        if (wanted === "bac 925")
          return /^(bac ?925|925 silver|silver 925|sterling silver)\b/.test(
            key,
          );
        if (wanted === "bach kim" || wanted === "platinum")
          return /^(bach kim|platinum)\b/.test(key);
        if (wanted.startsWith("vang"))
          return (
            key.startsWith(wanted + " ") ||
            key.replace(/^vang (hong|trang|vang) /, "vang ") === wanted
          );
      }
      return false;
    });
  });
}
export function allowed(p: Product, c: State) {
  for (const f of [
    "category",
    "material",
    "stone",
    "gender",
    "color",
    "size",
    "engraving",
    "style",
    "occasion",
    "additionalNeeds",
  ] as Field[]) {
    const s = c.slots[f];
    if (!s) continue;
    if (
      s.excluded.length &&
      (!available(p, f).length || s.excluded.some((x) => match(p, f, x)))
    )
      return false;
    if (s.strength !== "REQUIRED" || !s.values.length) continue;
    if (
      f === "category" &&
      ((c.includeWedding && p.category === "Nhẫn cưới") ||
        (c.includePendant && p.category === "Mặt dây chuyền"))
    )
      continue;
    if (!s.values.some((x) => match(p, f, x))) return false;
  }
  return true;
}
export function fit(p: Product, c: State, keys: Field[], fallback: number) {
  if (
    keys.includes("category") &&
    ((c.includeWedding && p.category === "Nhẫn cưới") ||
      (c.includePendant && p.category === "Mặt dây chuyền"))
  )
    return 1;
  const active = keys.filter((f) => c.slots[f]?.values.length);
  if (!active.length) return fallback;
  return (
    active.reduce(
      (sum, f) => sum + Number(c.slots[f]!.values.some((v) => match(p, f, v))),
      0,
    ) / active.length
  );
}
export function present(ranked: Product[], c: State, limit: number) {
  const pool = ranked.map((p, i) => ({ ...p, dssRank: i + 1 }) as Product);
  const price = (p: Product) => advisorPrice(p, c);
  if (c.optimization === "cheapest") pool.sort((a, b) => price(a) - price(b));
  else if (c.budgetTarget && !c.weights)
    pool.sort(
      (a, b) =>
        Math.abs(price(a) - c.budgetTarget) -
        Math.abs(price(b) - c.budgetTarget),
    );
  const diversify =
    !c.weights && !c.budgetTarget && !c.optimization && !c.comparing;
  const dims = (
    [
      "category",
      "gender",
      "occasion",
      "material",
      "style",
      "color",
      "stone",
    ] as Field[]
  ).filter((f) => (c.slots[f]?.values.length ?? 0) !== 1);
  if (c.includeWedding || c.includePendant) dims.push("category");
  const prices = pool.map(price).sort((a, b) => a - b);
  const features = (p: Product) => {
    const values = dims.flatMap((f) =>
      available(p, f)
        .slice(0, 1)
        .map(
          (v) =>
            [
              f + ":" + v,
              f === "category" ? 5 : f === "gender" ? 4 : 1,
            ] as const,
        ),
    );
    if (
      !c.budgetMin &&
      !c.budgetMax &&
      !c.budgetTarget &&
      c.slots.budgetMax?.strength !== "ANY"
    )
      values.push([
        "price:" +
          Number(price(p) > prices[Math.floor(prices.length / 3)]) +
          Number(price(p) > prices[Math.floor((prices.length * 2) / 3)]),
        1,
      ]);
    return values;
  };
  const used = new Set<string>(),
    result: Product[] = [];
  while (result.length < limit && pool.length) {
    let best = 0,
      utility = -Infinity,
      gain = 0;
    if (diversify)
      for (const [i, p] of pool.entries()) {
        if (pool[0].rankingValue - p.rankingValue > 10) break;
        const bonus = features(p).reduce(
          (sum, [k, w]) => sum + (used.has(k) ? 0 : w),
          0,
        );
        const value = p.rankingValue + (result.length ? bonus : 0);
        if (value > utility) {
          best = i;
          utility = value;
          gain = bonus;
        }
      }
    const [row] = pool.splice(best, 1);
    for (const [key] of features(row)) used.add(key);
    const { rankingValue, ...p } = row;
    result.push({
      ...p,
      presentationRank: result.length + 1,
      diversityGain: gain,
      selectionReason:
        c.optimization === "cheapest"
          ? "cheapest"
          : c.budgetTarget && !c.weights
            ? "target"
            : best
              ? "diversity"
              : "dss",
      priceVND: price(row),
      priceUnit:
        p.category === "Nhẫn cưới" && c.pair !== "single" ? "cặp" : "chiếc",
    });
  }
  return result;
}
