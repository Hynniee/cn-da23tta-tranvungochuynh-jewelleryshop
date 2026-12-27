import type { PromotionQuote } from "../controllers/usePromotionQuote";
import { standardShippingFee } from "../lib/commerce";
import "./order-breakdown.css";

type Props = {
  quote: PromotionQuote | null;
  subtotal: number;
  shipping: number;
};

export default function OrderBreakdown({ quote, subtotal, shipping }: Props) {
  const goods = quote?.originalSubtotal ?? subtotal;
  // Automatic offers are already included in subtotal. Vouchers are deducted separately.
  const discount = goods - subtotal + (quote?.discountTotal ?? 0);
  const delivery = goods > 0 ? Math.max(standardShippingFee, shipping) : shipping;
  const rows = [
    ["Tổng tiền hàng", goods],
    ["Giảm giá", -discount],
    ["Phí vận chuyển", delivery],
    ["Giảm giá phí vận chuyển", shipping - delivery],
  ] as const;

  return (
    <dl className="order-breakdown">
      {rows.map(([label, amount]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd className={amount < 0 ? "saving" : undefined}>
            {amount < 0 && "−"}{Math.abs(amount).toLocaleString("vi-VN")}₫
          </dd>
        </div>
      ))}
    </dl>
  );
}
