import { available } from "./ranking.js";
import { type State, type Field } from "./criteria.js";
import { nextQuestion } from "../advisor-consultation.js";
export function ask(c: State, f: Field, text: string) {
  c.slots[f] = {
    values: [],
    excluded: [],
    strength: "UNKNOWN",
    turn: c.turn,
    source: "explicit",
    ...c.slots[f],
    status: "ASKED",
  };
  return { followUp: text, questionField: f, askingGender: f === "gender" };
}
export function adaptive(
  c: State,
  rows: any[],
  guided: boolean,
  pending: boolean,
  budgetOnly: boolean,
  gift: boolean,
  direct: boolean,
) {
  if (c.stopAsking || direct) return;
  const missing = (f: Field) =>
    !c.slots[f] || c.slots[f]?.status === "NOT_ASKED";
  const priced =
    c.budgetMax ||
    c.budgetMin ||
    c.budgetTarget ||
    c.slots.budgetMax?.strength === "ANY";
  if (c.category === "Nhẫn cưới" && priced && missing("pair"))
    return {
      ...ask(
        c,
        "pair",
        "Ngân sách này dành cho một chiếc hay cả cặp nhẫn cưới?",
      ),
      only: true,
    };
  if (
    budgetOnly &&
    missing("category") &&
    !c.recipient &&
    !c.gender &&
    c.budgetMax
  )
    return {
      ...ask(
        c,
        "category",
        "Ngân sách " +
          c.budgetMax.toLocaleString("vi-VN") +
          " ₫" +
          (c.excludeMaterial
            ? ", mình vẫn loại " + c.excludeMaterial.toLowerCase()
            : "") +
          ". Bạn muốn xem nhẫn, dây chuyền hay loại trang sức nào khác?",
      ),
      only: true,
    };
  if (guided || pending) {
    if (
      missing("gender") &&
      c.category &&
      c.category !== "Nhẫn cưới" &&
      (c.category === "Nhẫn" || priced) &&
      !c.recipient?.includes("gai")
    )
      return {
        ...ask(
          c,
          "gender",
          "Bạn muốn xem " + c.category.toLowerCase() + " nam, nữ hay cả hai?",
        ),
        only: !c.recipient,
      };
    if (!priced && missing("budgetMax")) {
      const field =
        !pending && !c.recipient && !c.gender && !c.occasion
          ? "recipient"
          : "budgetMax";
      if (missing(field))
        return {
          ...ask(
            c,
            field,
            nextQuestion(
              c,
              pending,
              c.category === "Dây chuyền" && c.material === "Bạc",
              gift,
            ),
          ),
          only: true,
        };
    }
  }
  if (!rows.length || (c.slots.style?.values.length && priced && c.category))
    return;
  const options: [Field, number, string][] = [
    ["category", 9, "Bạn thích loại trang sức nào nhất trong các mẫu này?"],
    ["gender", 8, "Bạn muốn xem mẫu cho nam, nữ hay cả hai?"],
    [
      "size",
      7,
      /tay/i.test(c.category || "")
        ? "Bạn có biết kích thước cổ tay của người đeo không?"
        : "Bạn biết ni nhẫn của người đeo chưa?",
    ],
    ["style", 6, "Bạn thích kiểu đơn giản hay nổi bật hơn?"],
    ["material", 5, "Bạn thích chất liệu nào hơn?"],
    ["occasion", 4, "Bạn muốn đeo hằng ngày hay trong dịp đặc biệt?"],
    ["budgetMax", 3, "Bạn dự định dành khoảng bao nhiêu cho món này?"],
  ];
  let best = 0,
    chosen: [Field, string] | undefined;
  for (const [f, w, text] of options) {
    if (
      !missing(f) ||
      (f === "size" && !/nhẫn|tay/i.test(c.category || "")) ||
      (f === "budgetMax" && priced)
    )
      continue;
    const values = rows.map((p) =>
      f === "budgetMax" ? [p.salePrice ?? p.price] : available(p, f),
    );
    const count = new Set(values.flat()).size;
    if (count < 2 && !(f === "size" && count)) continue;
    const score = (w * values.filter((a) => a.length).length) / rows.length;
    if (score > best) {
      best = score;
      chosen = [f, text];
    }
  }
  if (chosen) return { ...ask(c, ...chosen), only: false };
}
