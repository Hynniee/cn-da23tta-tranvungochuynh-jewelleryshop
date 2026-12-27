import { fold } from "../catalog-search.js";
import { extractLocalIntent } from "../gemini.service.js";

import { clearsAdvisorMaterial } from "../advisor-message.js";
import config from "../../data/storeConfig.json" with { type: "json" };

export const fields = [
  "category",
  "material",
  "stone",
  "color",
  "style",
  "occasion",
  "gender",
  "recipient",
  "size",
  "age",
  "additionalNeeds",
  "engraving",
  "budgetMin",
  "budgetMax",
  "budgetTarget",
  "optimization",
  "pair",
] as const;
export type Field = (typeof fields)[number];
export type Strength =
  "REQUIRED" | "EXCLUDED" | "PREFERRED" | "INFERRED" | "ANY" | "UNKNOWN";
export type Collection =
  | "NOT_ASKED"
  | "ASKED"
  | "ANSWERED"
  | "CUSTOMER_UNSURE"
  | "DECLINED"
  | "NOT_APPLICABLE";
export type Update = {
  field: Field;
  operation: "KEEP" | "SET" | "REPLACE" | "ADD" | "REMOVE" | "CLEAR";
  strength: Strength;
  value: string[];
  operator?: string;
  status?: Collection;
};
type Slot = {
  strength: Strength;
  values: string[];
  excluded: string[];
  status: Collection;
  turn: number;
  source: "explicit" | "inferred" | "legacy";
  scope?: string;
};
export type State = {
  style?: string;
  occasion?: string;
  budgetMax?: number;
  slots: Partial<Record<Field, Slot>>;
  turn: number;
  stopAsking?: boolean;
  priorities?: string[];
  weights?: unknown;
  exclusiveMin?: boolean;
  exclusiveMax?: boolean;
  [key: string]: any;
};
const blank = (): Slot => ({
  strength: "UNKNOWN",
  values: [],
  excluded: [],
  status: "NOT_ASKED",
  turn: 0,
  source: "legacy",
});
export function update(
  field: Field,
  value: unknown,
  strength: Strength = "REQUIRED",
  operation: Update["operation"] = "SET",
): Update {
  return {
    field,
    value: value == null ? [] : [String(value)],
    strength,
    operation,
  };
}
function legacy(old: any) {
  const slots: State["slots"] = {};
  for (const f of fields) {
    const excluded =
      f === "material"
        ? old.excludeMaterial
        : f === "stone"
          ? old.excludeStone
          : null;
    if (old[f] != null || excluded)
      slots[f] = {
        ...blank(),
        strength: old[f] != null ? "REQUIRED" : "EXCLUDED",
        status: "ANSWERED",
        values: old[f] != null ? [String(old[f])] : [],
        excluded: excluded ? [excluded] : [],
      };
  }
  return slots;
}
export function reduceState(previous: any, updates: Update[], q = ""): State {
  const c: State = {
    ...previous,
    turn: (previous.turn || 0) + 1,
    slots: structuredClone(previous.slots ?? legacy(previous)),
  };
  const apply = (u: Update) => {
    const { field: f, value: v, operation: op, strength: s } = u;
    if (op === "KEEP") return;
    const slot = c.slots[f] ?? blank();
    const exclude = s === "EXCLUDED";
    const key = exclude ? "excluded" : "values";
    const before = slot[key];
    if (op === "REPLACE") {
      slot.values = [];
      slot.excluded = [];
    }
    if (op === "CLEAR" || s === "ANY") {
      slot.values = [];
      slot.excluded = [];
      slot.strength = s;
    } else if (op === "REMOVE")
      slot[key] = before.filter((x) => !v.includes(x));
    else if (v.length) {
      slot[key] = [...new Set([...(op === "ADD" ? before : []), ...v])];
      if (exclude) {
        slot.values = slot.values.filter(
          (x) =>
            !v.includes(x) && !v.some((y) => fold(x).startsWith(fold(y) + " ")),
        );
      } else {
        slot.strength = s;
        slot.excluded = slot.excluded.filter(
          (x) =>
            !v.includes(x) && !v.some((y) => fold(y).startsWith(fold(x) + " ")),
        );
      }
    }
    if (slot.values.length > 16 || slot.excluded.length > 16)
      throw Object.assign(new Error("Vui lòng thu gọn danh sách tiêu chí."), {
        status: 400,
      });
    if (!slot.values.length && slot.strength !== "ANY")
      slot.strength = slot.excluded.length ? "EXCLUDED" : "UNKNOWN";
    slot.status = u.status ?? "ANSWERED";
    slot.turn = c.turn;
    slot.source = s === "INFERRED" ? "inferred" : "explicit";
    c.slots[f] = slot;
    if (f === "budgetMin") c.exclusiveMin = u.operator === "GT";
    if (f === "budgetMax") c.exclusiveMax = u.operator === "LT";
  };
  for (const u of updates) apply(u);
  const category = c.slots.category?.values.join("|");
  if (
    category !==
      (previous.slots?.category?.values.join("|") ?? previous.category) &&
    (previous.slots?.category?.values.length || previous.category) &&
    !updates.some((u) => u.field === "size")
  )
    apply({ ...update("size", null, "UNKNOWN", "CLEAR"), status: "NOT_ASKED" });
  if (c.slots.size) c.slots.size.scope = category;
  if (c.slots.pair && category !== "Nhẫn cưới") delete c.slots.pair;
  for (const f of fields) {
    const slot = c.slots[f];
    delete c[f];
    if (
      slot?.values.length === 1 &&
      (![
        "material",
        "category",
        "stone",
        "gender",
        "color",
        "size",
        "engraving",
      ].includes(f) ||
        slot.strength === "REQUIRED" ||
        (f === "gender" && slot.strength === "INFERRED"))
    )
      c[f] = f.startsWith("budget")
        ? Number(slot.values[0])
        : f === "engraving"
          ? slot.values[0] === "true"
          : slot.values[0];
  }
  c.excludeMaterial = c.slots.material?.excluded[0];
  c.excludeStone = c.slots.stone?.excluded[0];
  if (c.slots.budgetMax?.strength === "ANY")
    c.priorities = c.priorities?.filter((x) => x !== "price");
  if (
    /\b(khong (?:muon )?(?:tra loi|hoi them)|dung hoi|khoi hoi|cu .*?(?:xem|goi y)|cu goi y|xem het|xem luon)\b/.test(
      q,
    )
  )
    c.stopAsking = true;
  c.currency = "VND";
  return c;
}
const vocabulary: Partial<Record<Field, string[]>> = {
  category: config.categories,
  material: [
    "Bạc 925",
    "Bạc",
    "Vàng trắng",
    "Vàng hồng",
    "Vàng",
    "Bạch kim",
    "Platinum",
  ],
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
  color: ["Trắng", "Đen", "Hồng", "Đỏ", "Xanh", "Tím", "Vàng"],
  style: [
    "Tối giản",
    "Cổ điển",
    "Hiện đại",
    "Thanh lịch",
    "Cá tính",
    "Sang trọng",
    "Nổi bật",
  ],
  additionalNeeds: ["Nhẹ", "Dễ phối đồ", "Điều chỉnh kích thước"],
  occasion: ["Sinh nhật", "Cầu hôn", "Kỷ niệm", "Dự tiệc"],
};
export function collect(message: string, previous: any = {}) {
  const q = fold(message);
  const local = extractLocalIntent(message);
  const changes: Update[] = [];
  const add = (u: Update) => changes.push(u);
  const any = (f: Field) => add(update(f, null, "ANY", "CLEAR"));
  const budget = local;
  if (budget.priceAny)
    for (const f of [
      "budgetMin",
      "budgetMax",
      "budgetTarget",
      "optimization",
    ] as const)
      any(f);
  else
    for (const f of [
      "budgetMin",
      "budgetMax",
      "budgetTarget",
      "optimization",
    ] as const)
      if (budget[f] != null)
        add({
          ...update(
            f,
            budget[f],
            f === "budgetTarget" ? "PREFERRED" : "REQUIRED",
          ),
          operator:
            f === "budgetMin" && budget.exclusiveMin
              ? "GT"
              : f === "budgetMax" && budget.exclusiveMax
                ? "LT"
                : undefined,
        });
  for (const [key, options] of Object.entries(vocabulary)) {
    const f = key as Field;
    const alternatives = options.map(fold).sort((a, b) => b.length - a.length);
    const pattern = new RegExp("\\b(" + alternatives.join("|") + ")\\b", "g");
    let last: Update | undefined;
    for (const match of q.matchAll(pattern)) {
      const before = q.slice(0, match.index).trim();
      let value = options.find((x) => fold(x) === match[0])!;
      if (
        f === "category" &&
        match[0] === "nhan" &&
        /người nhận|xác nhận|nhận hàng/i.test(message) &&
        !/nhẫn/i.test(message)
      )
        continue;
      if (
        f === "color" &&
        ["tim", "den", "hong", "do"].includes(match[0]) &&
        !/(mau|thich|khong|uu tien|hoac|va)$/.test(before) &&
        !message.toLowerCase().includes(value.toLowerCase())
      )
        continue;
      if (
        (f === "material" &&
          before.endsWith("mau") &&
          match[0] === "vang" &&
          !/mẫu vàng/i.test(message)) ||
        (f === "color" &&
          (before.endsWith("vang") ||
            (match[0] === "vang" &&
              (!before.endsWith("mau") || /mẫu vàng/i.test(message))) ||
            (match[0] === "trang" &&
              q.slice(match.index).startsWith("trang suc"))))
      )
        continue;
      if (f === "material" && match[0].startsWith("vang")) {
        const purity = q
          .slice(match.index + match[0].length)
          .match(/^ (\d{1,2}) ?k\b/)?.[1];
        if (purity) value += " " + purity + "K";
      }
      const negative =
        /(?:^| )(?:khong|ko|k|hong|khum|tru|ngoai tru|bo qua|dung)(?: (?:lay|phai|muon|thich|chon|dung|deo|mua|can|la|co|dinh|bang|mau|chat lieu|nhan|san pham|goi y)){0,4}$/.test(
          before,
        );
      const soft =
        /(?:uu tien|thich|neu co|cang tot)(?: mau| chat lieu| la)?$/.test(
          before,
        );
      const strength = negative
        ? "EXCLUDED"
        : soft ||
            (["style", "occasion", "additionalNeeds"].includes(f) &&
              !/(bat buoc|phai|chi lay)$/.test(before))
          ? "PREFERRED"
          : "REQUIRED";
      if (
        last &&
        last.strength === "PREFERRED" &&
        !negative &&
        q.slice(match.index).includes("cung duoc")
      )
        continue;
      const u = update(
        f,
        value,
        strength,
        (last && last.strength === strength) || negative ? "ADD" : "SET",
      );
      if (last && /(?: va| hoac| hay)$/.test(before) && !negative) {
        u.strength = last.strength;
        u.operation = "ADD";
      }
      add(u);
      last = u;
    }
  }
  for (const f of [
    "category",
    "material",
    "stone",
    "style",
    "occasion",
    "size",
    "engraving",
    "recipient",
    "gender",
  ] as const) {
    const v = local[f];
    if (
      !v ||
      changes.some((x) => x.field === f) ||
      (f === "occasion" && v === "Quà tặng" && previous.occasion)
    )
      continue;
    if (f === "material" && /màu vàng/i.test(message)) continue;
    if (
      f === "category" &&
      /người nhận/i.test(message) &&
      !/nhẫn/i.test(message)
    )
      continue;
    add(
      update(
        f,
        v,
        f === "style" || f === "occasion"
          ? "PREFERRED"
          : f === "gender" &&
              (/ban (nu|nam)/.test(q) || !/\b(nam|nu)\b/.test(q))
            ? "INFERRED"
            : "REQUIRED",
      ),
    );
  }
  if (
    /\b(khong|ko|tru)(?: lay| chon| phai)? (?:nhan )?(nam|nu)\b/.test(q) &&
    local.gender
  ) {
    const i = changes.findIndex((x) => x.field === "gender");
    if (i >= 0) changes[i] = update("gender", local.gender, "EXCLUDED", "ADD");
  }
  if (
    local.excludeMaterial &&
    !changes.some((x) => x.field === "material" && x.strength === "EXCLUDED")
  )
    add(update("material", local.excludeMaterial, "EXCLUDED", "ADD"));
  if (
    /\b(don gian|toi gian)\b/.test(q) &&
    !changes.some((x) => x.field === "style")
  )
    add(update("style", "Tối giản", "PREFERRED"));
  if (
    /\b(khong dinh da|khong da)\b/.test(q) &&
    !changes.some((x) => x.field === "stone")
  )
    add(update("stone", "Không đính đá"));
  if (/\b(?:tang |sinh nhat |cho )ban (tui|minh|toi)\b/.test(q))
    add(update("recipient", "Bạn bè"));
  if (/\btang ny\b/.test(q)) add(update("recipient", "nguoi yeu"));
  const age = q.match(/\b(\d{1,3}) tuoi\b/);
  if (age) add(update("age", age[1]));
  if (/\bme (minh|tui|toi)\b/.test(q)) add(update("recipient", "me"));
  if (/\b(ca cap|mot cap|cho cap)\b/.test(q)) add(update("pair", "pair"));
  if (/\b(mot chiec|tung chiec|moi chiec)\b/.test(q))
    add(update("pair", "single"));
  if (
    clearsAdvisorMaterial(message) ||
    /khong can (?:bac|vang) nua|chat lieu .*cung (?:duoc|dc)/.test(q)
  )
    any("material");
  if (
    /\b(nam nu|nam va nu|ca nam lan nu|gioi tinh nao cung duoc|nam hay nu cung duoc)\b/.test(
      q,
    ) ||
    (previous.slots?.gender?.status === "ASKED" && /^ca (hai|2)$/.test(q))
  )
    any("gender");
  for (const [f, label] of Object.entries({
    size: "size|kich thuoc|ni",
    style: "phong cach|thich gi",
    gender: "gioi tinh",
    occasion: "dip",
    stone: "loai da",
    color: "mau sac",
    material: "chat lieu",
    category: "loai gi",
  })) {
    if (
      new RegExp(
        "(chua biet|khong biet|khong ro|khong muon noi) (?:ban ay |mua |tang )?(?:" +
          label +
          ")\\b",
      ).test(q)
    )
      add({
        ...update(f as Field, null, "UNKNOWN", "CLEAR"),
        status: q.includes("khong muon") ? "DECLINED" : "CUSTOMER_UNSURE",
      });
    else if (new RegExp("(bo|khong can) (?:" + label + ")\\b").test(q))
      any(f as Field);
  }
  return { local, changes };
}
