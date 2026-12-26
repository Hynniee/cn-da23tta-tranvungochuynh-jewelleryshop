import { createPortal } from "react-dom";
import { TicketPercent, X, ChevronRight } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { request } from "../lib/api";
type Offer = {
  code: string;
  name: string;
  saving: number;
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
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { quote } = promotion;
  const amount = quote?.originalSubtotal;
  const automatic = quote?.automatic;
  const threshold = quote?.automaticSaving || 0;
  useEffect(() => {
    if (!open || amount == null) return;
    const c = new AbortController();
    setLoading(true);
    setError("");
    request("/promotions/available?subtotal=" + amount + "&page=" + page, {
      signal: c.signal,
    })
      .then((data) => {
        if (!c.signal.aborted) {
          setOffers(data.rows);
          setTotal(data.total);
        }
      })
      .catch(() => {
        if (!c.signal.aborted)
          setError("Chưa tải được danh sách mã. Vui lòng mở lại sau.");
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [open, page, amount]);
  function show() {
    setPage(1);
    setOffers([]);
    setTotal(0);
    setOpen(true);
    dialog.current?.showModal();
  }
  const selected = quote?.voucher?.code;
  return (
    <section className="voucher-field" aria-label="Ưu đãi đơn hàng">
      <div className="offer-header">
        <label htmlFor="voucher-code">Mã ưu đãi</label>
        <button
          type="button"
          disabled={!quote || promotion.loading}
          onClick={show}
        >
          <TicketPercent size={17} />
          Chọn voucher
          <ChevronRight size={15} />
        </button>
      </div>
      <div className="voucher-input">
        <div>
          <input
            id="voucher-code"
            maxLength={32}
            value={promotion.code}
            placeholder="Nhập mã voucher"
            disabled={promotion.loading}
            onChange={(e) => promotion.setCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                promotion.apply();
              }
            }}
          />
          {(promotion.code || promotion.appliedCode) && (
            <button
              className="clear-code"
              type="button"
              aria-label="Xóa mã ưu đãi"
              disabled={promotion.loading}
              onClick={promotion.remove}
            >
              <X size={16} />
            </button>
          )}
        </div>
        <button
          type="button"
          disabled={
            promotion.loading ||
            (!promotion.code.trim() && !promotion.appliedCode)
          }
          onClick={() => promotion.apply()}
        >
          {promotion.loading ? "Đang tính…" : "Áp dụng"}
        </button>
      </div>
      {promotion.error && (
        <p role="alert" className="voucher-error">
          {promotion.error}{" "}
          {promotion.appliedCode && (
            <button
              type="button"
              className="skip-code"
              onClick={promotion.remove}
            >
              Bỏ mã
            </button>
          )}
        </p>
      )}
      {selected && (
        <div role="status" className="offer-result">
          Đã áp dụng {selected} · Giảm {money(quote!.voucher!.discount)}
        </div>
      )}
      {automatic && (
        <div role="status" className="offer-result">
          <b>
            {automatic.name} · Giảm {money(automatic.discount)}
          </b>
          <br />
          Đã tính vào giá sản phẩm.
          {quote.selectedCode && (
            <>
              {" "}
              Mã {quote.selectedCode} chưa dùng vì không giúp giảm thêm tổng
              thanh toán.
            </>
          )}
        </div>
      )}
      <small>
        Mỗi đơn dùng một ưu đãi. MIRA so sánh mã bạn chọn với giá ưu đãi và
        Flash Sale để giữ tổng thanh toán thấp nhất.
      </small>
      {createPortal(
        <dialog
          className="offer-picker"
          ref={dialog}
          aria-labelledby="offer-title"
          onClose={() => setOpen(false)}
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog.current?.close();
          }}
        >
          <div>
            <header>
              <div>
                <h2 id="offer-title">Chọn voucher</h2>
                <p>
                  Chọn một mã để thay mã hiện tại. Mức giảm tính trên giá gốc.
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng danh sách voucher"
                onClick={() => dialog.current?.close()}
              >
                <X size={20} />
              </button>
            </header>
            <section key={page} aria-live="polite">
              {loading ? (
                <p>Đang tìm mã ưu đãi…</p>
              ) : error ? (
                <p>{error}</p>
              ) : !offers.length ? (
                <p>
                  Hiện chưa có mã để chọn. Nếu có mã riêng, bạn có thể nhập trực
                  tiếp.
                </p>
              ) : (
                offers.map((o, i) => {
                  const missing = Math.max(0, o.minSubtotal - (amount || 0));
                  const active = selected === o.code;
                  const better = o.saving > threshold;
                  const best = page === 1 && i === 0 && better;
                  return (
                    <article
                      key={o.code}
                      className={active ? "chosen" : best ? "best" : ""}
                    >
                      <div>
                        <strong>{o.name}</strong>
                        <code>{o.code}</code>
                      </div>
                      <p>
                        Giảm{" "}
                        {o.discountType === "percent"
                          ? o.value + "%"
                          : money(o.value)}
                        {o.maxDiscount > 0 &&
                          " · Tối đa " + money(o.maxDiscount)}
                        {o.minSubtotal > 0 &&
                          " · Đơn từ " + money(o.minSubtotal)}
                      </p>
                      {o.tiers?.map((t) => (
                        <p key={t.minSubtotal}>
                          Đơn từ {money(t.minSubtotal)} giảm{" "}
                          {o.discountType === "percent"
                            ? t.value + "%"
                            : money(t.value)}
                        </p>
                      ))}
                      <small>
                        Hết hạn{" "}
                        {new Date(o.endsAt).toLocaleString("vi-VN", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </small>
                      <footer>
                        <b>
                          {missing
                            ? "Mua thêm " + money(missing)
                            : !better
                              ? "Ưu đãi tự động có lợi hơn hoặc bằng"
                              : (best ? "Tốt nhất · " : "") +
                                "Giảm " +
                                money(o.saving)}
                        </b>
                        <button
                          type="button"
                          disabled={active || !better || promotion.loading}
                          onClick={() => {
                            promotion.apply(o.code);
                            dialog.current?.close();
                          }}
                        >
                          {active ? "Đã chọn" : "Dùng mã"}
                        </button>
                      </footer>
                    </article>
                  );
                })
              )}
            </section>
            {total > 6 && (
              <nav aria-label="Phân trang voucher">
                <button
                  type="button"
                  disabled={loading || page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  Trước
                </button>
                <span>
                  Trang {page} / {Math.ceil(total / 6)}
                </span>
                <button
                  type="button"
                  disabled={loading || page * 6 >= total}
                  onClick={() => setPage(page + 1)}
                >
                  Sau
                </button>
              </nav>
            )}
          </div>
        </dialog>,
        document.body,
      )}
    </section>
  );
}
