import { productQuestion } from "./references.js";
import { inventoryAdvice, stylingAdvice } from "../product-advice.js";
import Product from "../../models/Product.js";
import { compareResults, resultSummary } from "../advisor-followup.js";
import { fold } from "../catalog-search.js";
import {
  activeProductPromotions,
  promotedProduct,
} from "../promotion.service.js";

export async function cartReply(
  ids: unknown,
  message: string,
  previous: string,
) {
  const result = (
    answer: string,
    products: ReturnType<typeof promotedProduct>[] = [],
  ) => ({
    answer,
    products,
    diamonds: [],
    cartContext: true,
    tasks: [products.length > 1 ? "COMPARE_PRODUCTS" : "PRODUCT_DETAIL"],
    strategy: "ADVISE_ONLY",
  });
  if (!Array.isArray(ids) || ids.length > 100)
    return result(
      "Mình chưa đọc được giỏ hàng. Bạn thử chọn tối đa 100 mẫu nhé.",
    );
  if (!ids.length)
    return result(
      "Giỏ hàng của bạn đang trống. Thêm vài mẫu bạn thích rồi mình sẽ so sánh giúp bạn nhé.",
    );
  const valid = [
    ...new Set(
      ids.filter(
        (id): id is string =>
          typeof id === "string" && /^[a-f0-9]{24}$/i.test(id),
      ),
    ),
  ];
  const [rows, promotions] = await Promise.all([
    Product.find({ _id: { $in: valid }, visible: { $ne: false } }).lean(),
    activeProductPromotions(),
  ]);
  const byId = new Map(
    rows.map((p) => [String(p._id), promotedProduct(p, promotions)]),
  );
  const cart = valid.flatMap((id) => byId.get(id.toLowerCase()) ?? []);
  if (!cart.length)
    return result(
      "Mình chưa tìm thấy mẫu nào trong giỏ còn hiển thị. Bạn mở lại giỏ để cập nhật sản phẩm nhé.",
    );
  const q = fold(message);
  const request =
    /^(?:o |la |trong |o trong )?gio(?: hang)?(?: cua (?:minh|toi))?(?: a| do| ay| ma| nhe)?$/.test(
      q,
    )
      ? fold(previous)
      : q;
  const category = request.match(
    /\b(nhan cuoi|nhan|day chuyen|bong tai|lac tay|vong tay|lac chan|charm)\b/,
  )?.[0];
  const gold = /\bnhan (?:cuoi )?vang\b/.test(request);
  const selected = cart.filter(
    (p) =>
      (!category || fold(p.category).startsWith(category)) &&
      (!gold || /\b(vang|gold)\b/.test(fold(p.material))),
  );
  if (!selected.length)
    return result(
      "Mình chưa thấy mẫu đúng mô tả trong giỏ. Bạn có thể nhắn “xem giỏ hàng” để xem các mẫu còn lại.",
    );
  const products = selected.slice(0, 10);
  const question = productQuestion(q);
  if (question.availability || question.sizes || question.styling) {
    const answer = products
      .map((p) =>
        question.styling
          ? stylingAdvice(p)
          : inventoryAdvice(
              p,
              question.sizes,
              question.size,
              question.quantity,
            ),
      )
      .join("\n\n");
    return {
      ...result(answer, products),
      tasks: [
        question.styling
          ? "PRODUCT_DETAIL"
          : question.sizes
            ? "CHECK_SIZE"
            : "CHECK_AVAILABILITY",
      ],
    };
  }
  const intro =
    selected.length > products.length
      ? `Mình đang xem 10 trong số ${selected.length} mẫu phù hợp trong giỏ. `
      : `Trong giỏ của bạn có ${products.length} mẫu phù hợp. `;
  const details =
    products.length === 1
      ? [
          products[0].name,
          products[0].material,
          products[0].stone,
          resultSummary(products[0]).priceVND.toLocaleString("vi-VN") +
            (products[0].category === "Nhẫn cưới" ? " ₫/cặp" : " ₫"),
        ]
          .filter(Boolean)
          .join(" · ") + ". Thêm một mẫu khác để mình so sánh nhé."
      : compareResults(products.map(resultSummary), request);
  return result(intro + details, products);
}
