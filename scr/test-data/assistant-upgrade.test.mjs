import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  collect,
  reduceState,
  update,
} from "../server/dist/services/assistant/criteria.js";
import {
  parsePlan,
  reconcile,
} from "../server/dist/services/assistant/plan.js";
import {
  budgetOf,
  conflict,
} from "../server/dist/services/assistant/budget.js";
import {
  allowed,
  present,
  fit,
} from "../server/dist/services/assistant/ranking.js";
import { resolve } from "../server/dist/services/assistant/references.js";
import {
  safeText,
  topics,
} from "../server/dist/services/assistant/response.js";
import { adaptive } from "../server/dist/services/assistant/consultation.js";
import {
  resolveWeights,
  scoreCriteria,
} from "../server/dist/services/dss.service.js";
import { fold } from "../server/dist/services/catalog-search.js";
import { catalogProduct } from "../server/dist/services/product-data.service.js";
const catalog = JSON.parse(
  readFileSync(new URL("../server/src/data/catalog.json", import.meta.url)),
);
const next = (m, c = {}) => reduceState(c, collect(m, c).changes, fold(m));
for (const [m, key, expected] of [
  ["dưới 500k", "exclusiveMax", true],
  ["tối đa 500k", "exclusiveMax", false],
  ["500.000đ", "budgetMax", 500000],
  ["1.500.000 VND", "budgetMax", 1500000],
  ["trên 300k", "exclusiveMin", true],
  ["từ 300k", "exclusiveMin", false],
  ["tầm 500k", "budgetTarget", 500000],
  ["1tr5", "budgetMax", 1500000],
  ["1,5 triệu", "budgetMax", 1500000],
  ["500 nghìn", "budgetMax", 500000],
  ["300k đến 500k", "budgetMin", 300000],
  ["rẻ nhất có thể", "optimization", "cheapest"],
])
  test("Giá " + m, () => assert.equal(budgetOf(m)[key], expected));
test("C08 giữ từng cận và từ chối khoảng rỗng", () => {
  assert.ok(conflict(next("Trên 700k nhưng dưới 300k")));
  assert.ok(conflict(next("dưới 500k", next("từ 500k"))));
  assert.equal(next("tầm 500k").budgetMax, undefined);
  assert.equal(
    next("nâng ngân sách lên 700k", next("từ 300k")).budgetMin,
    300000,
  );
});
test("A07 giá bất kỳ tắt điểm giá", () => {
  const c = next("Giá không quan trọng", next("nhẫn dưới 500k"));
  assert.equal(c.budgetMax, undefined);
  assert.equal(resolveWeights(c).price, 0);
});
test("C01 C02 C03 C05 C06 B03", () => {
  const c = next("Tìm nhẫn hoặc dây chuyền, ưu tiên bạc");
  assert.deepEqual(c.slots.category.values, ["Nhẫn", "Dây chuyền"]);
  assert.equal(c.material, undefined);
  assert.deepEqual(next("Bạc hoặc vàng đều được").slots.material.values, [
    "Bạc",
    "Vàng",
  ]);
  assert.equal(next("thích màu trắng").slots.color.strength, "PREFERRED");
  const excluded = next(
    "không trắng và không đính đá",
    next("không lấy bạc", c),
  );
  assert.deepEqual(excluded.slots.color.excluded, ["Trắng"]);
  assert.equal(excluded.stone, "Không đính đá");
  assert.deepEqual(excluded.slots.material.excluded, ["Bạc"]);
  assert.equal(allowed(catalog[0], excluded), false);
  assert.equal(catalogProduct({ ...catalog[0], stone: null }).stone, null);
});
test("DSS01 soft preference and custom weights", () => {
  const c = next("ưu tiên vàng");
  const p = catalog.find((x) => x.material.startsWith("Vàng"));
  assert.equal(fit(p, c, ["material"], 0), 1);
  assert.equal(fit(catalog[0], c, ["material"], 0), 0);
  assert.ok(allowed(catalog[0], c));
  assert.equal(resolveWeights({ ...c, weights: { rating: 100 } }).rating, 1);
});
test("CC01-05 G01 G02 giữ nhu cầu khi bổ sung người nhận, không hỏi lại size", () => {
  let c = next(
    "Với số tiền 1 triệu thì bạn có thể gợi ý cho tui các vòng tay bạc được không, tui muốn mua tặng sinh nhật bạn tui.",
  );
  assert.equal(c.gender, undefined);
  assert.equal(c.recipient, "Bạn bè");
  for (const m of ["Bạn tui là nữ", "Tui không biết size", "Đơn giản thôi"])
    c = next(m, c);
  assert.deepEqual(
    [
      c.category,
      c.material,
      c.budgetMax,
      c.gender,
      c.occasion,
      c.style,
      c.slots.size.status,
    ],
    [
      "Vòng tay",
      "Bạc",
      1000000,
      "Nữ",
      "Sinh nhật",
      "Tối giản",
      "CUSTOMER_UNSURE",
    ],
  );
  assert.equal(
    adaptive(c, catalog, false, false, false, true, false),
    undefined,
  );
  c = next("thích màu trắng", c);
  assert.deepEqual(next("tặng bạn gái", c).slots.color.values, ["Trắng"]);
});
test("scope and independent reducer operations", () => {
  const a = next("nhẫn bạc size 14 dưới 500k");
  const b = next("đổi sang dây chuyền", a);
  assert.equal(a.size, "14");
  assert.equal(b.size, undefined);
  assert.equal(b.budgetMax, 500000);
  assert.equal(next("không cần bạc nữa", b).material, undefined);
  const both = reduceState(a, [update("material", "Vàng", "REQUIRED", "ADD")]);
  assert.equal(
    reduceState(both, [update("material", "Bạc", "REQUIRED", "REMOVE")])
      .material,
    "Vàng",
  );
  assert.equal(
    next("chất liệu nào cũng được", a).slots.material.strength,
    "ANY",
  );
});
test("CC06-09 AQ03-05", () => {
  assert.ok(next("Cứ cho tui xem hết đi").stopAsking);
  assert.equal(next("Nam nữ gì cũng được").slots.gender.strength, "ANY");
  assert.equal(
    topics(fold("Vòng tay bạc có dễ bị xỉn màu không?"))[0],
    "KNOWLEDGE_QUESTION",
  );
  assert.equal(
    adaptive(next("Cứ gợi ý đi"), catalog, false, false, false, false, false),
    undefined,
  );
  assert.equal(
    adaptive(next("chưa biết mua gì"), [], false, false, false, false, false),
    undefined,
  );
});
test("DV01-12 DSS02 chỉ đa dạng trong nhóm gần điểm, không sửa điểm gốc", () => {
  const c = next("chưa biết mua gì");
  const rows = catalog.map((p, i) => ({
    ...p,
    ...scoreCriteria(
      { rating: i === catalog.length - 1 ? 0 : 1 },
      { rating: 1 },
    ),
  }));
  const result = present(rows, c, 5);
  assert.equal(result.length, 5);
  assert.ok(new Set(result.map((x) => x.category)).size > 1);
  for (const p of result) {
    assert.equal(p.dssScore, rows[p.dssRank - 1].dssScore);
    assert.equal(p.dssScore, 100);
    assert.equal(p.gender, rows[p.dssRank - 1].gender);
  }
  const men = next("chỉ lấy nhẫn nam");
  assert.ok(
    catalog
      .filter((p) => allowed(p, men))
      .every((p) => p.gender === "Nam" && p.category === "Nhẫn"),
  );
});
test("MEM.6 ordinal, last, price ambiguity", () => {
  const items = catalog
    .slice(0, 4)
    .map((p) => ({ ...p, id: p.slug, priceVND: p.price }));
  assert.deepEqual(resolve("mau thu hai co size 14 khong", items), [items[1]]);
  assert.deepEqual(resolve("cai cuoi", items), items.slice(-1));
  assert.deepEqual(resolve("mau thu nam", items), []);
  assert.deepEqual(resolve("mau nay", items), []);
});
test("MOCK1-3 schema, unsupported facts and contradiction", () => {
  assert.equal(parsePlan({ tasks: ["EXECUTE"] }), undefined);
  assert.equal(
    parsePlan({
      tasks: ["SEARCH_PRODUCTS"],
      criteriaUpdates: [{ field: "$where" }],
    }),
    undefined,
  );
  assert.equal(safeText("Mẫu GIẢ-X giá 123.456đ, bảo hành 99 năm."), undefined);
  assert.equal(
    reconcile(
      collect("không lấy bạc").changes,
      [update("material", "Bạc")],
      "khong lay bac",
    ),
    undefined,
  );
});

test("Bounded history of preferences and explicit exclusions survive refinement", () => {
  const c = next("Tìm nhẫn, không lấy bạc và vàng");
  assert.deepEqual(c.slots.material.excluded, ["Bạc", "Vàng"]);
  const keep = next("Tặng mẹ", c);
  assert.deepEqual(keep.slots.material.excluded, c.slots.material.excluded);
  assert.equal(next("chỉ lấy nhẫn nam").gender, "Nam");
  assert.deepEqual(next("không lấy nhẫn nam").slots.gender.excluded, ["Nam"]);
  assert.equal(budgetOf("tối đa 1.500.000đ").budgetMax, 1500000);
});
test("DV02 DV03 DV05 DV06 DV07 DV12 each variation comes from the actual catalog", () => {
  const c = next("tìm trang sức");
  const rows = catalog.map((p, i) => ({
    ...p,
    rankingValue: i === catalog.length - 1 ? 1 : 95,
  }));
  const results = present(rows, c, 4);
  for (const field of ["occasion", "material", "price"])
    assert.ok(new Set(results.map((p) => JSON.stringify(p[field]))).size > 1);
  assert.ok(results.every((p) => p.dssRank < rows.length));
  assert.equal(present(rows.slice(0, 1), c, 5).length, 1);
  assert.ok(results.every((p) => p.gender === undefined));
});
test("AQ01 AQ02 AQ03 AQ04 one useful question, no invented catalog dimensions", () => {
  const c = next("Mua quà sinh nhật cho mẹ dưới 10 triệu");
  const question = adaptive(c, catalog, false, false, false, true, false);
  assert.ok(question);
  assert.equal(question.followUp.split("?").length, 2);
  assert.ok(
    !["gender", "occasion", "budgetMax", "recipient", "size"].includes(
      question.questionField,
    ),
  );
  assert.notEqual(
    adaptive(c, catalog, false, false, false, true, false)?.questionField,
    question.questionField,
  );
  assert.equal(
    adaptive(
      next("không muốn trả lời thêm", c),
      catalog,
      false,
      false,
      false,
      true,
      false,
    ),
    undefined,
  );
});
test("Plan rejects wrong shapes, overlong tool chains, and changes with no supporting evidence", () => {
  assert.equal(parsePlan({ tasks: Array(7).fill("PICK_PRODUCT") }), undefined);
  assert.equal(
    parsePlan({ tasks: ["PRODUCT_DETAIL"], references: [0] }),
    undefined,
  );
  assert.equal(
    parsePlan({
      tasks: ["SEARCH_PRODUCTS"],
      criteriaUpdates: [
        {
          field: "budgetMax",
          operation: "SET",
          strength: "REQUIRED",
          value: "NaN",
        },
      ],
    }),
    undefined,
  );
  assert.equal(
    reconcile([], [update("budgetMax", null, "ANY", "CLEAR")], "tang me"),
    undefined,
  );
  assert.equal(
    reconcile(
      collect("nhẫn bạc").changes,
      [update("material", "Vàng")],
      "nhan bac",
    ),
    undefined,
  );
});
