import { fold } from "./catalog-search.js";

type Detail = {
  name: string;
  category: string;
  material: string;
  stone?: string;
  style?: string;
  occasion?: string[];
  price: number;
  salePrice?: number;
  stock: number;
  sizeStocks?: { size: string; stock: number }[];
  inventoryEstimated?: boolean;
  engravingAllowed?: boolean;
};

const styling: Record<string, string> = {
  Nhẫn: "Bạn có thể đeo riêng để làm điểm nhấn hoặc phối cùng một chiếc nhẫn trơn mảnh.",
  "Nhẫn cưới":
    "Nếu chọn nhẫn đôi, bạn nên đo riêng ngón áp út của từng người để chọn cỡ vừa tay.",
  "Bông tai":
    "Bạn thử vén tóc sau tai và phối với dây chuyền mảnh để đôi bông tai nổi bật hơn.",
  "Dây chuyền":
    "Bạn thử phối với áo cổ V hoặc cổ tròn rộng để dây nằm gọn trên phần cổ áo.",
  "Mặt dây chuyền":
    "Bạn nên kiểm tra độ rộng của khoen mặt dây trước khi chọn dây đeo đi cùng.",
  "Vòng tay":
    "Nếu đeo cùng đồng hồ, bạn có thể đeo vòng ở tay còn lại để hạn chế cọ xát.",
  "Lắc chân":
    "Bạn có thể phối với quần trên mắt cá và giày quai thấp để lộ phần lắc.",
  Charm: "Bạn nên kiểm tra kích thước lỗ charm có vừa với dây đang dùng không.",
};

export function productAdvice(product: Detail, message: string) {
  const question = fold(message);
  const money = (amount: number) => amount.toLocaleString("vi-VN") + "₫";
  const price = product.salePrice ?? product.price;
  const details = [product.material, product.stone, product.style]
    .filter(Boolean)
    .join(" · ");
  const intro = [product.name, details].filter(Boolean).join(" · ") + ".";
  const pricing =
    "Giá hiện tại là " +
    money(price) +
    (product.category === "Nhẫn cưới" ? "/chiếc" : "") +
    (price < product.price ? ", giảm từ " + money(product.price) : "") +
    ".";
  const sizes =
    product.sizeStocks?.filter((row) => row.stock > 0).map((row) => row.size) ||
    [];
  const stock =
    product.stock > 0
      ? `Mẫu này còn ${product.stock} sản phẩm.`
      : "Mẫu này đang hết hàng.";
  const sizeInfo =
    !product.stock || !sizes.length
      ? ""
      : product.inventoryEstimated
        ? "Mình cần kiểm tra lại tồn kho từng cỡ. Bạn muốn tìm cỡ nào?"
        : "Các cỡ còn hàng gồm " + sizes.join(", ") + ".";
  const answer = (...parts: string[]) =>
    [intro, ...parts].filter(Boolean).join(" ");

  if (
    /\b(size|kich co|do tay|con hang|ton kho|con co|het hang)\b/.test(question)
  )
    return answer(stock, sizeInfo);
  if (/\b(bao quan|ve sinh)\b/.test(question))
    return answer(
      "Lau nhẹ bằng khăn mềm sau khi đeo, tránh hóa chất và cất riêng để hạn chế trầy xước.",
    );
  if (/\bkhac (chu|ten|ngay)\b/.test(question))
    return answer(
      product.engravingAllowed == null
        ? "Mình chưa xác minh được khả năng khắc."
        : product.engravingAllowed
          ? "Mẫu này hỗ trợ khắc theo yêu cầu."
          : "Mẫu này không hỗ trợ khắc.",
    );
  if (
    /\b(gia|khuyen mai|bao nhieu tien|bao nhieu vay|gia bao nhieu|uu dai)\b/.test(
      question,
    ) ||
    question === "bao nhieu"
  )
    return answer(pricing, stock);
  return answer(
    pricing,
    stock,
    product.occasion?.length
      ? "Mẫu này phù hợp cho " + product.occasion.join(", ") + "."
      : "",
    styling[product.category] ||
      "Bạn có thể phối với trang phục đơn sắc để làm nổi bật trang sức.",
    product.stock > 0
      ? "Bạn định mua để đeo hay làm quà tặng?"
      : "Bạn muốn mình gợi ý mẫu tương tự còn hàng không?",
  );
}
