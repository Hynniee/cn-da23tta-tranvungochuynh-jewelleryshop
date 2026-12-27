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
  return material.split("/").some((part) => {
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
  return stone.split(/[,/;+]/).some((part) => {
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
  const [pref, products, promotions] = await Promise.all([
    mongoose.isValidObjectId(userId)
      ? UserPreference.findOne({ user: userId }).lean()
      : Promise.resolve(null),
    Product.find({ stock: { $gt: 0 }, visible: { $ne: false } }).lean(),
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
        ? priceOf(product) < criteria.budgetMax
        : priceOf(product) <= criteria.budgetMax)) &&
    (criteria.budgetMin == null || priceOf(product) >= criteria.budgetMin)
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
      (product.material && !matchesMaterial(product.material, criteria.excludeMaterial))) &&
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
      fitsGift(p, criteria) &&
      (matchesCategoryAndExclusions(p, criteria) ||
        (((criteria.includeWedding && p.category === "Nhẫn cưới") ||
          (criteria.includePendant && p.category === "Mặt dây chuyền")) &&
          matchesCategoryAndExclusions(p, {
            ...criteria,
            category: undefined,
          }))),
  );
  const within = eligible.filter((p) => withinBudget(p, criteria));
  const matches = within.filter((p) => matchesRequestedDetails(p, criteria));
  const preferred =
    preferredIds && matches.filter((p) => preferredIds.has(String(p._id)));
  // Offer substitutes in the requested category and budget when no exact item is available.
  const similar =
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
        const price = priceOf(p);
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
        : preferred?.length
          ? preferred
          : matches,
      pref,
      weights,
      criteria,
      limit,
      diversify,
    ),
    total: matches.length,
    similar,
    closestPrice,
    closestMaterial: closestPrice == null ? undefined : eligible.find(
      p => priceOf(p) === closestPrice && matchesRequestedDetails(p, criteria),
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
  const ranked = products
    .map((p) => {
      const price = priceOf(p);
      const hasBudget =
        criteria.budgetMax != null || criteria.budgetMin != null;
      const target =
        criteria.budgetMin > 0 && criteria.budgetMax != null
          ? criteria.budgetMin + (criteria.budgetMax - criteria.budgetMin) / 2
          : hasBudget
            ? undefined
            : pref?.priceMax;
      const priceFit =
        target == null
          ? hasBudget
            ? 1
            : 0.5
          : clamp(1 - Math.abs(price - target) / Math.max(target, 1));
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
          category: categoryMatch,
          material: materialMatch,
          price: priceFit,
          style: styleMatch,
          occasion: criteria.occasion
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
