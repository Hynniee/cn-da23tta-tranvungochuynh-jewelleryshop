import Product from "../models/Product.js";
import {
  activeProductPromotions,
  promotedProduct,
} from "./promotion.service.js";
import Diamond from "../models/Diamond.js";
const CUT = ["Fair", "Good", "Very Good", "Excellent"];
const COLOR = [
  "Z",
  "Y",
  "X",
  "W",
  "V",
  "U",
  "T",
  "S",
  "R",
  "Q",
  "P",
  "O",
  "N",
  "M",
  "L",
  "K",
  "J",
  "I",
  "H",
  "G",
  "F",
  "E",
  "D",
];
const CLARITY = [
  "I3",
  "I2",
  "I1",
  "SI2",
  "SI1",
  "VS2",
  "VS1",
  "VVS2",
  "VVS1",
  "IF",
  "FL",
];
const diamondWeights = { carat: 0.4, cut: 0.3, color: 0.2, clarity: 0.1 };
const diamondLabels = {
  carat: "Carat",
  cut: "Giác cắt",
  color: "Màu",
  clarity: "Độ tinh khiết",
};
function gradeScore(grades: string[], value: string) {
  // For a reported range, use its lower grade, never the better endpoint.
  const scores = value
    .split("-")
    .map((part) =>
      grades.findIndex(
        (grade) => grade.toLowerCase() === part.trim().toLowerCase(),
      ),
    );
  return Math.max(0, Math.min(...scores)) / (grades.length - 1);
}

async function jewelryCandidates(max: number) {
  const [products, promotions] = await Promise.all([
    Product.find({
      visible: { $ne: false },
      stock: { $gt: 0 },
      carat: { $gt: 0 },
      $or: [
        { stone: /kim cương/i },
        { gemstone: /kim cương/i },
        { gemstones: /kim cương/i },
      ],
    }).lean(),
    activeProductPromotions(),
  ]);
  return products.flatMap((raw) => {
    const p = promotedProduct(raw, promotions);
    const price = p.salePrice ?? p.price;
    if (price > max || !p.cut || !p.color || !p.clarity) return [];
    return [
      {
        _id: p._id,
        code: p.name as string,
        slug: p.slug as string,
        carat: p.carat as number,
        cut: p.cut as string,
        color: p.color as string,
        clarity: p.clarity as string,
        price: Number(price),
        stock: p.stock,
      },
    ];
  });
}
export function diamondCriteria(message: string, previous: any = {}) {
  const next: any = {
    targetCarat: previous.targetCarat,
    weights: {
      ...diamondWeights,
      ...previous.weights,
    },
  };
  const carat = message.match(/(\d+(?:[.,]\d+)?)\s*(?:carat|ct)\b/i);
  if (carat) next.targetCarat = Number(carat[1].replace(",", "."));
  const priority = message
    .match(
      /ưu tiên\s+(carat|trọng lượng|cut|giác cắt|color|màu|clarity|độ tinh khiết)/i,
    )?.[1]
    .toLowerCase();
  if (priority) {
    const key = /carat|trọng/.test(priority)
      ? "carat"
      : /cut|giác/.test(priority)
        ? "cut"
        : /color|màu/.test(priority)
          ? "color"
          : "clarity";
    next.weights = {
      carat: 0.15,
      cut: 0.15,
      color: 0.15,
      clarity: 0.15,
      [key]: 0.55,
    };
  }
  return next;
}
type DiamondCriterion = keyof typeof diamondWeights;
const criteria = Object.keys(diamondWeights) as DiamondCriterion[];

export async function rankDiamonds(
  input: any = {},
  seen: ReadonlySet<string> = new Set(),
  includeJewelry = false,
) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Object.assign(new Error("Tiêu chí xếp hạng không hợp lệ"), {
      status: 400,
    });
  if (
    input.weights !== undefined &&
    (!input.weights ||
      typeof input.weights !== "object" ||
      Array.isArray(input.weights))
  )
    throw Object.assign(new Error("Trọng số 4Cs không hợp lệ"), {
      status: 400,
    });
  const w = { ...diamondWeights };
  for (const criterion of criteria) {
    const value = input.weights?.[criterion];
    if (value === undefined) continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0)
      throw Object.assign(
        new Error("Trọng số 4Cs phải là số hữu hạn không âm"),
        { status: 400 },
      );
    w[criterion] = value;
  }
  const max = Number(input.budgetMax ?? Number.MAX_SAFE_INTEGER);
  const target = Number(input.targetCarat ?? 1);
  const sum = Object.values(w).reduce((a, b) => a + b, 0);
  if (
    !Number.isFinite(max) ||
    max <= 0 ||
    !Number.isFinite(target) ||
    target <= 0 ||
    !Number.isFinite(sum) ||
    sum <= 0
  )
    throw Object.assign(
      new Error("Ngân sách, carat mục tiêu và tổng trọng số phải lớn hơn 0"),
      { status: 400 },
    );
  for (const criterion of criteria) w[criterion] /= sum;
  const [loose, jewelry] = await Promise.all([
    Diamond.find({
      price: {
        [input.exclusiveMax ? "$lt" : "$lte"]: max,
        ...(input.budgetMin != null
          ? { [input.exclusiveMin ? "$gt" : "$gte"]: input.budgetMin }
          : {}),
      },
      stock: { $gt: 0 },
    }).lean(),
    includeJewelry ? jewelryCandidates(max) : [],
  ]);
  return [...loose, ...jewelry]
    .filter((d) => !seen.has(String(d._id)))
    .map((d) => {
      const carat = Math.max(0, 1 - Math.abs(d.carat - target) / target);
      const values = {
        carat,
        cut: gradeScore(CUT, d.cut),
        color: gradeScore(COLOR, d.color),
        clarity: gradeScore(CLARITY, d.clarity),
      };
      const scoreParts = criteria.map((criterion) => ({
        criterion,
        label: diamondLabels[criterion],
        value: values[criterion],
        weight: w[criterion],
        contribution: values[criterion] * w[criterion] * 100,
      }));
      const total = scoreParts.reduce((s, part) => s + part.contribution, 0);
      return {
        ...d,
        score: Math.round(total),
        rankingValue: total,
        scoreParts,
        weights: w,
      };
    })
    .sort(
      (a, b) =>
        b.rankingValue - a.rankingValue ||
        a.price - b.price ||
        a.code.localeCompare(b.code),
    )
    .slice(
      0,
      Number.isFinite(input.limit)
        ? Math.max(1, Math.min(50, Math.floor(input.limit)))
        : 5,
    )
    .map(({ rankingValue, ...diamond }) => diamond);
}
