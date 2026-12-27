import { budgetOf } from "./assistant/budget.js";
import { giftDetails } from "./advisor-criteria.js";
import storeConfig from "../data/storeConfig.json" with { type: "json" };
import { normalizeAdvisorText } from "./advisor-message.js";

export type Intent = {
  category?: string;
  recipient?: string;
  gender?: string;
  size?: string;
  engraving?: boolean;
  material?: string;
  excludeMaterial?: string;
  stone?: string;
  excludeStone?: string;
  style?: string;
  occasion?: string;
  budgetTarget?: number;
  priceAny?: boolean;
  exclusiveMin?: boolean;
  exclusiveMax?: boolean;
  optimization?: string;
  budgetMin?: number;
  budgetMax?: number;
  priorities?: string[];
};
const goldMaterial = /vàng(?: (trắng|hồng|vàng))?(?:\s+(\d{2})\s*k\b)?/i;

const fallback = (message: string): Intent => {
  const m = message.toLowerCase();
  const normalized = normalizeAdvisorText(message);
  const withoutDiamond = /không(?:\s+\S+){0,2}\s+kim cương/.test(m);
  const negative = normalized.match(
    /\b(?:(?:khong|ko|k|hong|khum)(?: phai| lay| muon| thich| chon| dung| deo| mua| can)?|tru|ngoai tru|dung goi y|bo qua)(?: la)?(?: nhan| lac tay| lac chan| bong tai| day chuyen)?(?: lam tu| bang| chat lieu)? (bac(?: ?925)?|silver|vang(?: trang| hong)?(?: \d{2}k)?|bach kim|platinum)\b/,
  );
  const excludeMaterial =
    negative &&
    (negative[1].includes("925")
      ? "Bạc 925"
      : /^(bac|silver)$/.test(negative[1])
        ? "Bạc"
        : negative[1].startsWith("vang")
          ? negative[1]
              .replace("vang", "Vàng")
              .replace("trang", "trắng")
              .replace("hong", "hồng")
              .replace("k", "K")
          : "Bạch kim");
  const positive = negative ? normalized.replace(negative[0], "") : normalized;
  const gold = positive.includes("vang") && m.match(goldMaterial);
  let material: string | undefined;
  if (/\bbac(?:\b|(?=925\b))/.test(positive)) {
    material = /\bbac\s*925\b/.test(positive) ? "Bạc 925" : "Bạc";
  } else if (/\b(?:platinum|bach kim)\b/.test(positive)) {
    material = /\b950\b/.test(m) ? "Platinum 950" : "Bạch kim";
  } else if (gold) {
    const [, color, purity] = gold;
    material = [
      "Vàng",
      color && color[0].toUpperCase() + color.slice(1),
      purity && `${purity}K`,
    ]
      .filter(Boolean)
      .join(" ");
  }
  return {
    ...giftDetails(message),
    category: m.includes("nhẫn cưới")
      ? "Nhẫn cưới"
      : normalized.includes("mat day chuyen")
        ? "Mặt dây chuyền"
        : /\blac (?:bac |vang )?tay\b/.test(normalized)
          ? "Lắc tay"
          : m.includes("bộ trang sức")
            ? "Bộ trang sức"
            : /\blac (?:bac |vang )?chan\b/.test(normalized)
              ? "Lắc chân"
              : m.includes("charm")
                ? "Charm"
                : m.includes("nhẫn") || /\bnhan\b/.test(m)
                  ? "Nhẫn"
                  : normalized.includes("day chuyen") ||
                      normalized.includes("mat day")
                    ? "Dây chuyền"
                    : m.includes("vòng tay")
                      ? "Vòng tay"
                      : m.includes("bông tai") || m.includes("hoa tai")
                        ? "Bông tai"
                        : undefined,
    material,
    excludeMaterial: excludeMaterial ?? undefined,
    stone: m.includes("ngọc trai")
      ? "Ngọc trai"
      : m.includes("ruby") || m.includes("hồng ngọc")
        ? "Ruby"
        : m.includes("sapphire")
          ? "Sapphire"
          : m.includes("emerald") || m.includes("ngọc lục bảo")
            ? "Emerald"
            : m.includes("thạch anh tím")
              ? "Thạch anh tím"
              : m.includes("zircon")
                ? "Zircon"
                : /không đính đá|không đá|trơn/.test(m)
                  ? "Không đính đá"
                  : !withoutDiamond && m.includes("kim cương")
                    ? "Kim cương"
                    : undefined,
    excludeStone: withoutDiamond ? "Kim cương" : undefined,
    style: /tối giản|đơn giản/.test(m)
      ? "Tối giản"
      : /cổ điển/.test(m)
        ? "Cổ điển"
        : /hiện đại/.test(m)
          ? "Hiện đại"
          : undefined,
    occasion: /đám cưới|lễ cưới|ngày cưới/.test(m)
      ? "Cưới"
      : m.includes("cầu hôn")
        ? "Cầu hôn"
        : m.includes("sinh nhật")
          ? "Sinh nhật"
          : m.includes("kỷ niệm")
            ? "Kỷ niệm"
            : /hằng ngày|hàng ngày/.test(m)
              ? "Đeo hằng ngày"
              : /quà tặng|tặng/.test(m)
                ? "Quà tặng"
                : undefined,
    ...budgetOf(message),
    priorities: /ưu tiên|quan trọng/.test(m)
      ? Object.entries({
          price: /ngân sách|rẻ|giá(?!n|cắt)/.test(m) && !/đánh giá/.test(m),
          style: /phong cách|thiết kế/.test(m),
          material: /chất liệu/.test(m),
          occasion: /dịp/.test(m),
          rating: /đánh giá/.test(m),
        })
          .filter(([, value]) => value)
          .map(([key]) => key)
      : undefined,
  };
};
export const extractLocalIntent = fallback;
export function cleanIntent(value: any): Intent {
  const result: any = {};
  const allowed: Record<string, string[]> = {
    gender: ["Nam", "Nữ"],
    category: storeConfig.categories,
    stone: [
      "Kim cương",
      "Ngọc trai",
      "Ruby",
      "Sapphire",
      "Emerald",
      "Thạch anh tím",
      "Zircon",
      "Không đính đá",
    ],
  };
  for (const key of [
    "category",
    "recipient",
    "gender",
    "size",
    "material",
    "excludeMaterial",
    "stone",
    "excludeStone",
    "style",
    "occasion",
  ]) {
    if (
      typeof value?.[key] === "string" &&
      value[key].trim() &&
      value[key].length <= 100 &&
      (!allowed[key] || allowed[key].includes(value[key]))
    )
      result[key] = value[key].trim();
  }
  for (const key of ["budgetMin", "budgetMax"]) {
    if (
      typeof value?.[key] === "number" &&
      Number.isFinite(value[key]) &&
      value[key] >= 0
    )
      result[key] = value[key];
  }
  if (typeof value?.engraving === "boolean") result.engraving = value.engraving;
  if (Array.isArray(value?.priorities))
    result.priorities = value.priorities
      .filter((key: any) =>
        [
          "category",
          "material",
          "price",
          "style",
          "occasion",
          "rating",
        ].includes(key),
      )
      .slice(0, 6);
  return result;
}
