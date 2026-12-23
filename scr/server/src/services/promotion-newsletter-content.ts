import type Promotion from "../models/Promotion.js";

const labels = {
  voucher: "Voucher mới",
  discount: "Ưu đãi mới",
  flash_sale: "Flash sale",
};
const money = new Intl.NumberFormat("vi-VN");
const time = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  dateStyle: "short",
  timeStyle: "short",
});

type PromotionContent = Pick<
  InstanceType<typeof Promotion>,
  | "type"
  | "name"
  | "code"
  | "discountType"
  | "value"
  | "minSubtotal"
  | "maxDiscount"
  | "allProducts"
  | "startsAt"
  | "endsAt"
>;

export function promotionNewsletterContent(
  promotion: PromotionContent,
  origin: string,
) {
  const discount =
    promotion.discountType === "percent"
      ? `${promotion.value}%`
      : `${money.format(promotion.value)}₫`;
  const label = labels[promotion.type];
  const link = new URL(
    promotion.type === "voucher" ? "/cart" : "/products",
    origin,
  );
  return {
    subject: `${label} từ MIRA — ${promotion.name}`,
    message: [
      `${label}: ${promotion.name}`,
      `Mức giảm: ${discount}`,
      ...(promotion.code && promotion.type === "voucher"
        ? [`Mã voucher: ${promotion.code}`]
        : []),
      ...(promotion.minSubtotal > 0
        ? [`Giá trị đơn tối thiểu: ${money.format(promotion.minSubtotal)}₫`]
        : []),
      ...(promotion.maxDiscount > 0
        ? [`Giảm tối đa: ${money.format(promotion.maxDiscount)}₫`]
        : []),
      ...(promotion.allProducts
        ? []
        : ["Áp dụng cho các sản phẩm thuộc chương trình."]),
      ...(promotion.endsAt
        ? [
            `Thời gian: ${time.format(promotion.startsAt)} đến ${time.format(promotion.endsAt)} (giờ Việt Nam)`,
          ]
        : []),
      `${promotion.type === "voucher" ? "Dùng mã ở giỏ hàng" : "Xem sản phẩm MIRA"}: ${link.href}`,
    ].join("\n"),
  };
}
