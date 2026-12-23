import { useState, useEffect } from "react";
import { request } from "../lib/api";
type Offer = {
  code: string;
  name: string;
  value: number;
  discountType: string;
  minSubtotal: number;
  maxDiscount: number;
  endsAt: string;
  tiers?: { minSubtotal: number; value: number }[];
};
const money = (v: number) => v.toLocaleString("vi-VN") + "₫";
import usePromotionQuote from "../controllers/usePromotionQuote";
export default function VoucherField({
  promotion,
}: {
  promotion: ReturnType<typeof usePromotionQuote>;
}) {
  const [offers, setOffers] = useState<Offer[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    request("/promotions/available", { signal: controller.signal })
      .then((data) => {
        if (Array.isArray(data)) setOffers(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const subtotal = promotion.quote?.subtotal;
  return (
    <section className="voucher-field" aria-label="Ưu đãi đơn hàng">
      <label htmlFor="voucher-code">Mã ưu đãi</label>
      <div className="voucher-input">
        <input
          id="voucher-code"
          maxLength={32}
          value={promotion.code}
          onChange={(e) => promotion.setCode(e.target.value.toUpperCase())}
          placeholder="Nhập mã voucher"
          disabled={promotion.loading}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              promotion.apply();
            }
          }}
        />
        {promotion.code && (
          <button
            type="button"
            className="clear-code"
            aria-label="Xóa mã ưu đãi"
            disabled={promotion.loading}
            onClick={promotion.remove}
          >
            ×
          </button>
        )}
        <button
          type="button"
          disabled={promotion.loading}
          onClick={() => promotion.apply()}
        >
          {promotion.loading ? "Đang tính..." : "Áp dụng"}
        </button>
      </div>
      {promotion.quote?.voucher && (
        <p className="voucher-success" role="status">
          Đã áp dụng {promotion.quote.voucher.code}: −
          {promotion.quote.discountTotal.toLocaleString("vi-VN")}₫
        </p>
      )}
      {promotion.error && (
        <p className="voucher-error" role="alert">
          {promotion.error}
        </p>
      )}

      {offers.length > 0 && (
        <details className="available-offers">
          <summary>Chọn mã ưu đãi ({offers.length})</summary>
          {offers.map((offer) => {
            const missing = Math.max(0, offer.minSubtotal - (subtotal ?? 0));
            return (
              <article key={offer.code}>
                <strong>
                  {offer.code} · {offer.name}
                </strong>
                {[offer, ...(offer.tiers || [])].map((t) => (
                  <small key={t.minSubtotal}>
                    Giảm{" "}
                    {offer.discountType === "percent"
                      ? t.value + "%"
                      : money(t.value)}{" "}
                    cho đơn từ {money(t.minSubtotal)}
                  </small>
                ))}
                <small>
                  {offer.maxDiscount
                    ? "Tối đa " + money(offer.maxDiscount) + " · "
                    : ""}
                  Hết hạn {new Date(offer.endsAt).toLocaleString("vi-VN")}
                </small>
                <button
                  type="button"
                  disabled={
                    promotion.loading ||
                    !!(subtotal != null && missing) ||
                    promotion.quote?.voucher?.code === offer.code
                  }
                  onClick={() => promotion.apply(offer.code)}
                >
                  {promotion.quote?.voucher?.code === offer.code
                    ? "Đã áp dụng"
                    : subtotal != null && missing
                      ? "Mua thêm " + money(missing)
                      : "Dùng mã"}
                </button>
              </article>
            );
          })}
        </details>
      )}
      <small>Ưu đãi được kiểm tra lại khi đặt hàng</small>
    </section>
  );
}
