import OrderBreakdown from "../components/OrderBreakdown";
import { useState } from "react";
import { freeShippingFrom } from "../lib/commerce";
import { selectedStock } from "../lib/inventory";
import Image from "../components/Image";
import { Link } from "react-router-dom";
import { ArrowLeft, CircleAlert, Trash2 } from "lucide-react";
import { useCartController } from "../controllers/useCartController";
import usePromotionQuote from "../controllers/usePromotionQuote";
import VoucherField from "../components/VoucherField";
import "./cart-summary.css";
import { cartHasValidSizes, exceedsStock } from "../store/cart";

const money = (value: number) => `${value.toLocaleString("vi-VN")}₫`;

export default function Cart() {
  const {
    cart,
    checking,
    notice,
    inStock,
    subtotal: cartSubtotal,
    shipping: cartShipping,
    total: cartTotal,
    updateQuantity,
    updateSize,
    canIncrease,
  } = useCartController();
  const validSizes = cartHasValidSizes(cart);
  const promotion = usePromotionQuote(cart, !checking && validSizes && inStock);
  const issues = cart.flatMap((item, index) => {
    if (checking) return [];
    const invalid =
      item.sizeOptions?.length && !item.sizeOptions.includes(item.size);
    const remote = promotion.stockIndex === index;
    if (!invalid && !remote && !exceedsStock(cart, item)) return [];
    const reason = invalid
      ? "Chọn lại kích cỡ"
      : remote
        ? "Không đủ tồn kho"
        : item.stock === 0
          ? "Đã hết hàng"
          : "Chỉ còn " + item.stock + " chiếc";
    return [
      {
        index,
        reason,
        label: item.name + (item.size ? " · Cỡ " + item.size : ""),
      },
    ];
  });
  const [issuePage, setIssuePage] = useState(0);
  const activeIssue = issues.length
    ? issues[issuePage % issues.length]
    : undefined;
  function jumpTo(index: number) {
    const row = document.getElementById("cart-line-" + index);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({
      block: "center",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  const subtotal = promotion.quote?.subtotal ?? cartSubtotal;
  const shipping = promotion.quote?.shippingFee ?? cartShipping;
  const total = promotion.quote?.total ?? cartTotal;

  return (
    <main className="lux-cart-page">
      <div className="lux-cart-layout">
        <div className="cart-column">
          <div className="page-kicker">GIỎ HÀNG MIRA</div>
          <div className="cart-title-row">
            <div>
              <h1>Giỏ hàng của bạn</h1>
              <p>
                {cart.reduce((sum, item) => sum + item.quantity, 0)} sản phẩm
              </p>
            </div>
            <Link to="/products">
              <ArrowLeft size={14} /> Tiếp tục khám phá
            </Link>
          </div>

          {notice && <p role="alert">{notice}</p>}
          {!cart.length ? (
            <section className="lux-empty">
              <span>◇</span>
              <h2>Giỏ hàng đang trống</h2>
              <p>Chọn trang sức để thêm vào giỏ hàng.</p>
              <Link to="/products" className="gold-btn">
                KHÁM PHÁ BỘ SƯU TẬP
              </Link>
            </section>
          ) : (
            <section className="lux-cart-items">
              {cart.map((item, index) => (
                <article
                  id={"cart-line-" + index}
                  tabIndex={-1}
                  className={
                    "lux-cart-item" +
                    (issues.some((issue) => issue.index === index)
                      ? " cart-shortage"
                      : "")
                  }
                  key={`${item._id}-${item.size}-${index}`}
                >
                  <Image src={item.image} alt={item.name} />
                  <div className="cart-item-copy">
                    <small>MIRA · FINE JEWELRY</small>
                    <h3>{item.name}</h3>
                    <p>
                      {[
                        item.material || "Trang sức MIRA",
                        item.stone,
                        item.carat ? `${item.carat} ct` : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {!!item.sizeOptions?.length && (
                      <label className="cart-size-picker">
                        Kích cỡ
                        <select
                          aria-label={`Kích cỡ ${item.name}`}
                          value={item.size}
                          onChange={(event) =>
                            updateSize(index, event.target.value)
                          }
                        >
                          <option value="" disabled>
                            Chọn kích cỡ
                          </option>
                          {item.sizeOptions.map((value) => (
                            <option
                              key={value}
                              value={value}
                              disabled={
                                selectedStock(
                                  {
                                    stock: item.stock ?? 0,
                                    sizeStocks: item.sizeStocks,
                                  },
                                  value,
                                ) <= 0
                              }
                            >
                              {value}
                              {item.sizeStocks?.length
                                ? ` · Còn ${selectedStock({ stock: item.stock ?? 0, sizeStocks: item.sizeStocks }, value)}`
                                : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {issues
                      .filter((issue) => issue.index === index)
                      .map((issue) => (
                        <span key={index} className="line-warning">
                          <CircleAlert size={15} />
                          {issue.reason}
                        </span>
                      ))}
                    {item.engraving && <em>Khắc: “{item.engraving}”</em>}
                    <strong>
                      {money(
                        promotion.quote?.items[index]?.price ?? item.price,
                      )}
                    </strong>
                  </div>
                  <div className="lux-qty">
                    <button
                      onClick={() => updateQuantity(index, item.quantity - 1)}
                    >
                      −
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      disabled={!canIncrease(index)}
                      onClick={() => updateQuantity(index, item.quantity + 1)}
                    >
                      +
                    </button>
                  </div>
                  <button
                    className="lux-remove"
                    onClick={() => updateQuantity(index, 0)}
                    aria-label="Xóa sản phẩm"
                  >
                    <Trash2 size={17} />
                  </button>
                </article>
              ))}
            </section>
          )}
        </div>
        {!!cart.length && (
          <aside className="lux-summary">
            <section className="summary-details">
              <span className="page-kicker">THÔNG TIN ĐƠN HÀNG</span>
              <h2>Tóm tắt đơn hàng</h2>
              <section className="shipping-goal">
                <progress
                  max={freeShippingFrom}
                  value={Math.min(subtotal, freeShippingFrom)}
                />
                <small>
                  {subtotal >= freeShippingFrom
                    ? "Đơn hàng được miễn phí vận chuyển"
                    : "Mua thêm " +
                      money(freeShippingFrom - subtotal) +
                      " để được miễn phí vận chuyển"}
                </small>
              </section>
              {!issues.length && <VoucherField promotion={promotion} />}
              <small className="summary-note">
                Đã bao gồm VAT, bảo hiểm vận chuyển và hồ sơ giám định.
              </small>
              <OrderBreakdown quote={promotion.quote} subtotal={subtotal} shipping={shipping} />
            </section>
            <section className="summary-actions">
              {activeIssue && (
                <section
                  className="cart-issues"
                  role="alert"
                  aria-label="Sản phẩm cần kiểm tra"
                >
                  <button
                    type="button"
                    onClick={() => jumpTo(activeIssue.index)}
                  >
                    <CircleAlert size={16} aria-hidden="true" />
                    <span>
                      {activeIssue.label} · {activeIssue.reason}
                    </span>
                    <b>Kiểm tra →</b>
                  </button>
                  {issues.length > 1 && (
                    <button
                      type="button"
                      className="issue-next"
                      onClick={() =>
                        setIssuePage((issuePage + 1) % issues.length)
                      }
                    >
                      Mục {(issuePage % issues.length) + 1}/{issues.length} ·
                      Xem tiếp →
                    </button>
                  )}
                </section>
              )}
              <div className="lux-total">
                <span>Tổng thanh toán</span>
                <b>{money(total)}</b>
              </div>

              {validSizes &&
              inStock &&
              !checking &&
              !notice &&
              promotion.quote &&
              !promotion.loading ? (
                <Link to="/checkout" className="summary-checkout">
                  Tiến hành thanh toán
                </Link>
              ) : activeIssue ? (
                <button
                  type="button"
                  className="summary-checkout"
                  onClick={() => jumpTo(activeIssue.index)}
                >
                  Kiểm tra {issues.length} mục trong giỏ
                </button>
              ) : (
                <button className="summary-checkout" disabled>
                  {checking
                    ? "Đang kiểm tra…"
                    : !validSizes
                      ? "Chọn kích cỡ để tiếp tục"
                      : "Kiểm tra giỏ hàng"}
                </button>
              )}
            </section>
          </aside>
        )}
      </div>
    </main>
  );
}
