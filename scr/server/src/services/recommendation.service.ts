import { allowed, fit, present } from "./assistant/ranking.js";
import { advisorPrice, fitsGift } from "./advisor-criteria.js";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import UserPreference from "../models/UserPreference.js";
import { predictInterest } from "./ml.service.js";
import {
  activeProductPromotions,
  promotedProduct,
} from "./promotion.service.js";
import { clamp, resolveWeights, scoreCriteria } from "./dss.service.js";
import { normalizeAdvisorText } from "./advisor-message.js";

function matchesMaterial(material: string, requested: string) {
  const criterion = normalizeAdvisorText(requested);
  return (material || "").split("/").some((part) => {
    const label = normalizeAdvisorText(part);
    if (label === criterion) return true;
    if (criterion === "bac 925")
      return /^(?:bac\s*925|(?:925 |sterling )silver|silver 925)\b/.test(label);
    if (criterion === "bac")
      return /^(?:bac(?:\b|(?=\d))|(?:(?:925|sterling) )?silver\b)/.test(label);
    if (/^vang(?: (?:trang|hong|vang))?$/.test(criterion))
      return label.startsWith(`${criterion} `);
    const goldPurity = criterion.match(/^vang (\d+k)$/)?.[1];
    if (goldPurity)
      return new RegExp(`^vang(?: trang| hong| vang)? ${goldPurity}$`).test(
        label,
      );
    if (criterion === "bach kim" || criterion === "platinum")
      return /^(?:bach kim|platinum)(?:\s|$)/.test(label);
    return false;
  });
}

function categoryKey(category: string) {
  const label = normalizeAdvisorText(category);
  return label === "lac tay" ? "vong tay" : label;
}

function matchesStone(stone: string, requested: string) {
  const criterion = normalizeAdvisorText(requested);
  return (stone || "").split(/[,/;+]/).some((part) => {
    const label = normalizeAdvisorText(part);
    return (
      label === criterion ||
      (criterion === "khong dinh da" && label === "khong")
    );
  });
}

const norm = (map: any, key: string) => {
  const values = map instanceof Map ? Object.fromEntries(map) : map || {};
  return Object.keys(values).length
    ? Number(values[key] || 0) /
        Math.max(1, ...Object.values(values).map(Number))
    : 0.5;
};
async function recommendationCandidates(userId: string, criteria: any) {
  for (const key of ["budgetMin", "budgetMax"]) {
    if (
      criteria[key] !== undefined &&
      (!Number.isFinite(criteria[key]) || criteria[key] < 0)
    )
      throw Object.assign(new Error("Ngân sách không hợp lệ"), { status: 400 });
  }
  if (
    criteria.budgetMin != null &&
    criteria.budgetMax != null &&
    criteria.budgetMin > criteria.budgetMax
  )
    throw Object.assign(new Error("Khoảng ngân sách không hợp lệ"), {
      status: 400,
    });
  const weights = resolveWeights(criteria);
  const categories: string[] =
    criteria.slots?.category?.strength === "REQUIRED"
      ? [...criteria.slots.category.values]
      : [];
  if (categories.some((x) => ["Vòng tay", "Lắc tay"].includes(x)))
    categories.push("Vòng tay", "Lắc tay");
  if (criteria.includeWedding) categories.push("Nhẫn cưới");
  if (criteria.includePendant) categories.push("Mặt dây chuyền");
  const [pref, products, promotions] = await Promise.all([
    mongoose.isValidObjectId(userId)
      ? UserPreference.findOne({ user: userId }).lean()
      : Promise.resolve(null),
    Product.find({
      ...(categories.length ? { category: { $in: categories } } : {}),
      stock: { $gt: 0 },
      visible: { $ne: false },
    })
      .maxTimeMS(5000)
      .lean(),
    activeProductPromotions(),
  ]);
  return {
    pref,
    products: products.map((p) => promotedProduct(p, promotions)),
    weights,
  };
}

const priceOf = advisorPrice;

function withinBudget(product: any, criteria: any) {
  return (
    (criteria.budgetMax == null ||
      (criteria.exclusiveMax
        ? priceOf(product, criteria) < criteria.budgetMax
        : priceOf(product, criteria) <= criteria.budgetMax)) &&
    (criteria.budgetMin == null ||
      (criteria.exclusiveMin
        ? priceOf(product, criteria) > criteria.budgetMin
        : priceOf(product, criteria) >= criteria.budgetMin))
  );
}

function matchesRequestedDetails(product: any, criteria: any) {
  return (
    (!criteria.material ||
      matchesMaterial(product.material, criteria.material)) &&
    (!criteria.stone || matchesStone(product.stone, criteria.stone))
  );
}

function matchesCategoryAndExclusions(product: any, criteria: any) {
  return (
    (!criteria.category ||
      categoryKey(product.category) === categoryKey(criteria.category)) &&
    (!criteria.excludeMaterial ||
      (product.material &&
        !matchesMaterial(product.material, criteria.excludeMaterial))) &&
    (!criteria.excludeStone ||
      !matchesStone(product.stone, criteria.excludeStone))
  );
}

export async function recommend(userId: string, limit = 8, criteria: any = {}) {
  const { products, pref, weights } = await recommendationCandidates(
    userId,
    criteria,
  );
  const matches = products.filter(
    (p) =>
      matchesCategoryAndExclusions(p, criteria) &&
      withinBudget(p, criteria) &&
      matchesRequestedDetails(p, criteria),
  );
  return rankRecommendations(matches, pref, weights, criteria, limit);
}

export async function recommendForAdvisor(
  userId: string,
  limit: number,
  criteria: any,
  seen: ReadonlySet<string> = new Set(),
  strict = false,
  diversify = false,
  preferredIds?: ReadonlySet<string>,
) {
  const { products, pref, weights } = await recommendationCandidates(
    userId,
    criteria,
  );
  const eligible = products.filter(
    (p) =>
      !seen.has(String(p._id)) &&
      (!criteria.slots || allowed(p, criteria)) &&
      fitsGift(
        p,
        criteria.slots?.gender?.strength === "INFERRED"
          ? { ...criteria, gender: undefined }
          : criteria,
      ) &&
      (criteria.slots ||
        matchesCategoryAndExclusions(p, criteria) ||
        (((criteria.includeWedding && p.category === "Nhẫn cưới") ||
          (criteria.includePendant && p.category === "Mặt dây chuyền")) &&
          matchesCategoryAndExclusions(p, {
            ...criteria,
            category: undefined,
          }))),
  );
  const within = eligible.filter((p) => withinBudget(p, criteria));
  const matches = within.filter(
    (p) => criteria.slots || matchesRequestedDetails(p, criteria),
  );
  const preferred =
    preferredIds && matches.filter((p) => preferredIds.has(String(p._id)));
  // Offer substitutes in the requested category and budget when no exact item is available.
  const similar =
    !criteria.slots &&
    !strict &&
    !matches.length &&
    Boolean(criteria.category) &&
    within.length > 0;
  // Keep substitutes that preserve as many requested details as possible.
  const detailsMatched = (product: any) =>
    Number(
      Boolean(criteria.material) &&
        matchesMaterial(product.material, criteria.material),
    ) +
    Number(
      Boolean(criteria.stone) && matchesStone(product.stone, criteria.stone),
    );
  const bestDetailCount = similar
    ? within.reduce(
        (best, product) => Math.max(best, detailsMatched(product)),
        0,
      )
    : 0;
  const closestPrice = matches.length
    ? undefined
    : eligible.reduce<number | undefined>((closest, p) => {
        const price = priceOf(p, criteria);
        return matchesRequestedDetails(p, criteria) &&
          price > criteria.budgetMax &&
          (closest === undefined || price < closest)
          ? price
          : closest;
      }, undefined);
  return {
    products: rankRecommendations(
      similar
        ? within.filter(
            (product) => detailsMatched(product) === bestDetailCount,
          )
        : preferred
          ? preferred
          : matches,
      pref,
      weights,
      criteria,
      limit,
      diversify,
    ),
    total: matches.length,
    candidates: matches,
    similar,
    closestPrice,
    closestMaterial:
      closestPrice == null
        ? undefined
        : eligible.find(
            (p) =>
              priceOf(p, criteria) === closestPrice &&
              matchesRequestedDetails(p, criteria),
          )?.material,
  };
}

function rankRecommendations(
  products: any[],
  pref: Awaited<ReturnType<typeof recommendationCandidates>>["pref"],
  weights: ReturnType<typeof resolveWeights>,
  criteria: any,
  limit: number,
  diversify = false,
) {
  const minimum = products.reduce(
    (v, p) => Math.min(v, priceOf(p, criteria)),
    Infinity,
  );
  const ranked = products
    .map((p) => {
      const price = priceOf(p, criteria);
      const hasBudget =
        criteria.budgetMax != null || criteria.budgetMin != null;
      const target =
        criteria.budgetTarget ??
        (criteria.budgetMin > 0 && criteria.budgetMax != null
          ? criteria.budgetMin + (criteria.budgetMax - criteria.budgetMin) / 2
          : hasBudget
            ? undefined
            : criteria.slots
              ? undefined
              : pref?.priceMax);
      const priceFit =
        criteria.optimization === "cheapest"
          ? minimum / Math.max(price, 1)
          : target != null
            ? clamp(1 - Math.abs(price - target) / Math.max(target, 1))
            : // A ceiling is a limit, not a spending target. Half the points
              // reward staying within it, the rest reward the unused share.
              criteria.budgetMax > 0
              ? 0.5 + 0.5 * clamp(1 - price / criteria.budgetMax)
              : hasBudget
                ? 1
                : 0.5;
      const categoryMatch = criteria.category
        ? 1
        : norm(pref?.categories, p.category);
      const materialMatch = criteria.material
        ? Number(matchesMaterial(p.material, criteria.material))
        : norm(pref?.materials, p.material);
      const styleMatch = criteria.style
        ? Number(
            normalizeAdvisorText(p.style || "") ===
              normalizeAdvisorText(criteria.style),
          )
        : norm(pref?.styles, p.style);
      const rating = p.rating > 0 ? clamp(p.rating / 5) : 0.5;
      const occasions: unknown[] = Array.isArray(p.occasion)
        ? p.occasion
        : [p.occasion];
      const scored = scoreCriteria(
        {
          category: criteria.slots
            ? fit(p, criteria, ["category"], 0)
            : categoryMatch,
          material: criteria.slots
            ? fit(p, criteria, ["material", "stone"], 0)
            : materialMatch,
          price: priceFit,
          style: criteria.slots
            ? fit(
                p,
                criteria,
                ["style", "color", "gender", "additionalNeeds"],
                0,
              )
            : styleMatch,
          occasion: criteria.slots
            ? fit(p, criteria, ["occasion"], 0)
            : criteria.occasion
              ? Number(
                  occasions.some(
                    (occasion) =>
                      typeof occasion === "string" &&
                      normalizeAdvisorText(occasion) ===
                        normalizeAdvisorText(criteria.occasion),
                  ),
                )
              : 0.5,
          rating,
        },
        weights,
      );
      const mlScore = predictInterest({
        categoryMatch,
        materialMatch,
        styleMatch,
        priceFit,
        rating,
      });
      return {
        ...p,
        ...scored,
        mlScore: mlScore === null ? null : Math.round(mlScore * 100),
        recommendationMode: "contextual-dss",
        reasons: scored.scoreParts
          .filter((part) => part.value >= 0.7 && part.weight > 0)
          .sort((a, b) => b.contribution - a.contribution)
          .slice(0, 3)
          .map(
            (part) =>
              `${part.label}: ${Math.round(part.value * 100)}/100, đóng góp ${part.contribution.toFixed(1)} điểm`,
          ),
      };
    })
    .sort(
      (a, b) =>
        b.rankingValue - a.rankingValue ||
        (a.salePrice ?? a.price) - (b.salePrice ?? b.price) ||
        String(a._id).localeCompare(String(b._id)),
    );
  if (criteria.slots) return present(ranked, criteria, limit);
  // Preserve the ranking within each category and fill remaining slots in rank order.
  if (diversify) {
    const first = new Map<string, (typeof ranked)[number]>();
    for (const item of ranked) {
      if (!first.has(item.category)) first.set(item.category, item);
    }
    ranked.sort(
      (a, b) =>
        Number(first.get(b.category) === b) -
        Number(first.get(a.category) === a),
    );
  }
  if (criteria.giftChat) {
    const priority = new Set<(typeof ranked)[number]>();
    const take = (test: (p: any) => boolean) => {
      const found = ranked.find(test);
      if (found) priority.add(found);
    };
    if (criteria.gender)
      take((p) => p.gender === criteria.gender && p.category !== "Nhẫn cưới");
    if (!criteria.gender) {
      take((p) => p.gender === "Nữ" && p.category !== "Nhẫn cưới");
      take((p) => p.gender === "Nam" && p.category !== "Nhẫn cưới");
    }
    if (criteria.includeWedding) {
      take((p) => p.category === "Nhẫn");
      take((p) => p.category === "Nhẫn cưới");
    }
    if (criteria.includePendant) {
      take((p) => p.category === "Dây chuyền");
      take((p) => p.category === "Mặt dây chuyền");
    }
    if (criteria.occasion) take((p) => p.occasion?.includes(criteria.occasion));
    ranked.sort((a, b) => Number(priority.has(b)) - Number(priority.has(a)));
    if (
      criteria.recipient &&
      criteria.recipient !== "self" &&
      !criteria.category
    ) {
      const needsAccessory = (item: (typeof ranked)[number]) =>
        ["Charm", "Mặt dây chuyền"].includes(item.category);
      ranked.sort(
        (a, b) => Number(needsAccessory(a)) - Number(needsAccessory(b)),
      );
    }
  }
  return ranked
    .slice(
      0,
      Number.isFinite(limit) ? Math.max(1, Math.min(50, Math.floor(limit))) : 8,
    )
    .map(({ rankingValue, ...product }) => product);
}

// Legacy Advisor renders this as a separate, explicitly non-matching group.
// Relax only metal/stone positives. Never relax exclusions or budget/size.
export async function suggestAlternatives(userId: string, criteria: any) {
  const slots = structuredClone(criteria.slots);
  for (const f of ["material", "stone"])
    if (slots[f]?.strength === "REQUIRED") slots[f].strength = "PREFERRED";
  const group = await recommendForAdvisor(
    userId,
    5,
    { ...criteria, slots, material: undefined, stone: undefined },
    new Set(),
    true,
  );
  return group.products
    .map((p) => ({
      ...p,
      alternative: true,
      unmetCriteria: ["material", "stone"].filter(
        (f) => criteria[f] && !fit(p, criteria, [f as "material" | "stone"], 0),
      ),
    }))
    .filter((p) => p.unmetCriteria.length);
}
