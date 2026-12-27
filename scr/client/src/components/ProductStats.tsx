import type { Product } from "../types/product";

export function byRating(a: Product, b: Product) {
  return (
    (b.rating || 0) - (a.rating || 0) ||
    (b.reviewCount || 0) - (a.reviewCount || 0) ||
    Number(!!b.featured) - Number(!!a.featured) ||
    (b.sold || 0) - (a.sold || 0) ||
    (a.salePrice ?? a.price) - (b.salePrice ?? b.price)
  );
}

type Stats = Pick<Product, "rating" | "reviewCount" | "sold">;
export function ProductStats({ product }: { product: Stats }) {
  const { rating, reviewCount, sold } = product;
  if (sold == null && !rating) return null;
  return (
    <div className="product-stats">
      {!!rating && (
        <span className="rating-score">
          ★ {rating.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}
          {reviewCount ? " (" + reviewCount + ")" : ""}
        </span>
      )}
      {sold != null && <span>Đã bán {sold.toLocaleString("vi-VN")}</span>}
    </div>
  );
}
