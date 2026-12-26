import { readStoredObject } from "../lib/storage";
import { token } from "../lib/api";
import { matchesSearch } from "../../../server/src/services/catalog-search";
import { collections, matchesCollection } from "../lib/collections";
import CatalogFilters from "../components/CatalogFilters";
import { MAX_BUDGET } from "../lib/catalogFilters";
import Image from "../components/Image";
import ProductBuyButton from "../components/ProductBuyButton";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Heart, Search, SlidersHorizontal } from "lucide-react";
import { request } from "../lib/api";
import type { Product } from "../types/product";
import { categories } from "../lib/commerce";
import { getWishlist, toggleWishlist } from "../store/wishlist";
import { trackBehavior } from "../lib/behavior";

const PAGE_SIZE = 9;
const price = (p: Product) => Number(p.salePrice ?? p.price);

export default function Shop({
  allProducts = false,
}: {
  allProducts?: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(
    () => window.matchMedia("(min-width: 761px)").matches,
  );
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Record<string, number>>({});
  const [hasShowcaseSales, setHasShowcaseSales] = useState(false);
  const [salesLoading, setSalesLoading] = useState(true);
  const [salesError, setSalesError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [wishlist, setWishlist] = useState(getWishlist);
  const category = params.get("category") || "";
  const selectedMaterials = params.getAll("material");
  const stone = params.get("stone") || "";
  const collection = params.get("collection") || "";
  const group = params.get("group");
  const groupLabel =
    group === "featured"
      ? "Sản phẩm nổi bật"
      : group === "bestSeller"
        ? "Best seller"
        : group === "hotDeal"
          ? "Deal hot"
          : "";
  const offersOnly = params.get("promotion") === "active";
  const collectionInfo = collections[collection];
  const collectionLabels = Object.fromEntries(
    Object.entries(collections).map(([key, value]) => [key, value.title]),
  );
  const materials = useMemo(
    () =>
      [...new Set(products.map((p) => p.material))].sort((a, b) =>
        a.localeCompare(b, "vi"),
      ),
    [products],
  );
  const stones = useMemo(
    () =>
      [...new Set(products.map((p) => p.stone || "Không đính đá"))].sort(
        (a, b) => a.localeCompare(b, "vi"),
      ),
    [products],
  );
  const search = params.get("search") || "";
  useEffect(() => {
    if (!search.trim()) return;
    const timer = setTimeout(
      () => trackBehavior("SEARCH", { query: search }),
      600,
    );
    return () => clearTimeout(timer);
  }, [search]);
  const sort = params.get("sort") || "featured";
  const readPrice = (key: string, fallback: number) => {
    const value = Number(params.get(key) ?? fallback);
    return Number.isFinite(value)
      ? Math.max(0, Math.min(MAX_BUDGET, value))
      : fallback;
  };
  const maxPrice = readPrice("maxPrice", MAX_BUDGET);
  const minPrice = Math.min(readPrice("minPrice", 0), maxPrice);
  const inStock = params.get("stock") === "available";
  const selectedSizes = params.getAll("size");
  const occasions = params.getAll("occasion");
  const requestedPage = Number(params.get("page"));
  const page = Number.isFinite(requestedPage)
    ? Math.max(1, Math.floor(requestedPage))
    : 1;

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setNotice("");
    request("/products", { signal: controller.signal })
      .then((data) => {
        if (active) setProducts(data);
      })
      .catch(() => {
        if (active) {
          setProducts([]);
          setNotice(
            "Không tải được sản phẩm từ cửa hàng. Vui lòng thử lại sau",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    setSalesLoading(true);
    setSalesError(false);
    request("/products/home-highlights", { signal: controller.signal })
      .then((data) => {
        if (!active) return;
        setHasShowcaseSales(
          data.sales.some(
            (sale: { showcaseOrders: number }) => sale.showcaseOrders > 0,
          ),
        );
        setSales(
          Object.fromEntries(
            data.sales.map(
              (sale: {
                product: string;
                orders: number;
                quantity: number;
                showcaseOrders: number;
              }) => [sale.product, sale.orders ?? sale.quantity],
            ),
          ),
        );
      })
      .catch(() => {
        if (active) {
          setSales({});
          setSalesError(true);
        }
      })
      .finally(() => {
        if (active) setSalesLoading(false);
      });
    const update = () => setWishlist(getWishlist());
    window.addEventListener("wishlistchange", update);
    return () => {
      active = false;
      controller.abort();
      window.removeEventListener("wishlistchange", update);
    };
  }, [attempt]);

  function change(key: string, value: string) {
    scrollAfterPagination.current = key === "page";
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== "page") next.delete("page");
        return next;
      },
      {
        preventScrollReset: true,
        replace: key === "minPrice" || key === "maxPrice",
      },
    );
  }
  function toggle(key: string, value: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      const values = next.getAll(key);
      next.delete(key);
      (values.includes(value)
        ? values.filter((item) => item !== value)
        : [...values, value]
      ).forEach((item) => next.append(key, item));
      next.delete("page");
      return next;
    });
  }
  const filtered = useMemo(() => {
    const result = products.filter(
      (p) =>
        (!groupLabel ||
          (group === "featured"
            ? true
            : group === "bestSeller"
              ? (sales[p._id] || 0) > 0
              : p.salePrice != null && p.salePrice < p.price)) &&
        (!category || p.category === category) &&
        (!selectedMaterials.length || selectedMaterials.includes(p.material)) &&
        (!stone || (p.stone || "Không đính đá") === stone) &&
        (!offersOnly || (p.salePrice != null && p.salePrice < p.price)) &&
        matchesCollection(p, collection) &&
        (!inStock || p.stock > 0) &&
        (!selectedSizes.length ||
          selectedSizes.some(
            (s) =>
              p.sizeStocks?.some((row) => row.size === s && row.stock > 0) ??
              p.sizes?.includes(s),
          )) &&
        (!occasions.length || occasions.some((x) => p.occasion?.includes(x))) &&
        price(p) >= minPrice &&
        price(p) <= maxPrice &&
        matchesSearch(
          `${p.name} ${p.category} ${p.material} ${p.stone || ""}`,
          search,
        ),
    );
    return result.sort((a, b) =>
      sort === "price-asc"
        ? price(a) - price(b)
        : sort === "price-desc"
          ? price(b) - price(a)
          : sort === "name"
            ? a.name.localeCompare(b.name, "vi")
            : group === "bestSeller"
              ? (sales[b._id] || 0) - (sales[a._id] || 0) ||
                Object.keys(sales).indexOf(a._id) -
                  Object.keys(sales).indexOf(b._id)
              : group === "hotDeal"
                ? price(a) / a.price - price(b) / b.price
                : Number(!!b.featured) - Number(!!a.featured) ||
                  price(a) - price(b),
    );
  }, [products, sales, category, params.toString(), maxPrice, search, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(Math.floor(page), pages);
  const shown = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const pageStart = Math.max(1, Math.min(currentPage - 1, pages - 2));
  const visiblePages = Array.from({ length: pages }, (_, i) => i + 1).filter(
    (n) => n === 1 || n === pages || (n >= pageStart && n <= pageStart + 2),
  );
  const resultsRef = useRef<HTMLDivElement>(null);
  const scrollAfterPagination = useRef(false);
  useEffect(() => {
    if (!scrollAfterPagination.current) return;
    scrollAfterPagination.current = false;
    resultsRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [currentPage]);
  return (
    <main className="shop-page">
      <div className="shop-breadcrumb">
        <Link to="/">Trang chủ</Link>
        <span>/</span>
        <b>{allProducts ? "Sản phẩm" : "Bộ sưu tập"}</b>
        {token() &&
          readStoredObject<{ role?: string }>("mira_user", {}).role ===
            "admin" && (
            <Link className="admin-entry" to="/admin">
              Quản trị →
            </Link>
          )}
      </div>
      <section className="shop-intro">
        <Image
          className="catalog-cover"
          src={
            "/editorial/" +
            (category === "Bông tai"
              ? "earrings"
              : category === "Dây chuyền"
                ? "necklaces"
                : category === "Vòng tay"
                  ? "bracelets"
                  : "rings") +
            ".jpg"
          }
          alt=""
        />
        <span>
          {group === "bestSeller" && hasShowcaseSales
            ? "BẢNG XẾP HẠNG MINH HỌA"
            : allProducts
              ? "SẢN PHẨM MIRA"
              : "BỘ SƯU TẬP MIRA"}
        </span>
        <h1>
          {groupLabel
            ? groupLabel
            : offersOnly
              ? "Ưu đãi trang sức"
              : allProducts
                ? "Tất cả sản phẩm"
                : category ||
                  collectionLabels[collection] ||
                  "Bộ sưu tập trang sức MIRA"}
        </h1>
        {group !== "bestSeller" && (
          <p>
            {groupLabel
              ? `Khám phá tất cả sản phẩm ${groupLabel} được MIRA chọn lọc`
              : offersOnly
                ? "Khám phá các sản phẩm đang có giá ưu đãi tại MIRA. Giá hiển thị theo chương trình hiện hành của từng sản phẩm"
                : allProducts
                  ? "Khám phá toàn bộ nhẫn, dây chuyền, bông tai, vòng tay, lắc chân, charm và bộ trang sức MIRA"
                  : collectionInfo?.description ||
                    "Chọn thiết kế theo danh mục, chất liệu và ngân sách của bạn"}
          </p>
        )}
        <div>
          <b>{filtered.length}</b>
          <small>SẢN PHẨM</small>
        </div>
      </section>
      {!allProducts && collectionInfo && (
        <aside className="collection-guide">
          <span>{collectionInfo.note}</span>
          <Link
            to={
              collection === "cuoi"
                ? "/appointments?interest=Trang%20s%E1%BB%A9c%20c%C6%B0%E1%BB%9Bi"
                : collection === "bac" || collection === "ngoc-trai"
                  ? "/jewelry-care"
                  : "/appointments"
            }
          >
            {collection === "bac" || collection === "ngoc-trai"
              ? "Cẩm nang bảo quản"
              : "Đặt lịch tư vấn"}{" "}
            →
          </Link>
        </aside>
      )}
      {allProducts && (
        <nav className="product-categories" aria-label="Danh mục sản phẩm">
          <button
            className={!category ? "active" : ""}
            aria-pressed={!category}
            onClick={() => change("category", "")}
          >
            Tất cả sản phẩm
          </button>
          {categories.map((value) => (
            <button
              key={value}
              className={category === value ? "active" : ""}
              aria-pressed={category === value}
              onClick={() =>
                change("category", category === value ? "" : value)
              }
            >
              {value}
            </button>
          ))}
        </nav>
      )}
      <button
        className="mobile-filter-toggle"
        aria-expanded={filtersOpen}
        onClick={() => setFiltersOpen((current) => !current)}
      >
        <SlidersHorizontal size={16} />
        {filtersOpen ? "Đóng bộ lọc" : "Lọc sản phẩm"}
      </button>
      <section className="catalog">
        <aside className={`filters ${filtersOpen ? "is-open" : ""}`}>
          <CatalogFilters
            prices={products.map(price)}
            minPrice={minPrice}
            sizes={[...new Set(products.flatMap((p) => p.sizes || []))].sort(
              (a, b) => a.localeCompare(b, "vi", { numeric: true }),
            )}
            occasions={[...new Set(products.flatMap((p) => p.occasion || []))]}
            categories={categories}
            stones={stones}
            materials={materials}
            params={params}
            maxPrice={maxPrice}
            change={change}
            toggle={toggle}
            reset={() => setParams({})}
          />
        </aside>
        <div className="catalog-main" ref={resultsRef}>
          <div className="catalog-search">
            <Search size={15} />
            <input
              id="catalog-search"
              aria-label="Tìm sản phẩm"
              value={search}
              onChange={(e) => change("search", e.target.value)}
              placeholder="Tìm tên trang sức, chất liệu..."
            />
          </div>
          {(category ||
            selectedMaterials.length > 0 ||
            minPrice > 0 ||
            inStock ||
            selectedSizes.length > 0 ||
            occasions.length > 0 ||
            maxPrice < MAX_BUDGET ||
            stone ||
            search ||
            collection ||
            offersOnly ||
            groupLabel) && (
            <div className="active-filters">
              <span>
                Đang lọc:{" "}
                {[
                  category,
                  ...selectedMaterials,
                  ...selectedSizes.map((s) => "Cỡ " + s),
                  ...occasions,
                  inStock ? "Còn hàng" : "",
                  minPrice
                    ? "Từ " + minPrice.toLocaleString("vi-VN") + "₫"
                    : "",
                  ...(maxPrice < MAX_BUDGET
                    ? [`Tối đa ${maxPrice.toLocaleString("vi-VN")}₫`]
                    : []),
                  stone,
                  search,
                  collectionLabels[collection],
                  offersOnly ? "Đang có ưu đãi" : "",
                  groupLabel,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <button onClick={() => setParams({})}>Xóa bộ lọc</button>
            </div>
          )}
          {notice && (
            <div className="catalog-notice" role="alert">
              <p>{notice}</p>
              <button onClick={() => setAttempt((value) => value + 1)}>
                Thử lại
              </button>
            </div>
          )}
          <div className="catalog-toolbar">
            <div>
              <b>{shown.length}</b> / {filtered.length} tác phẩm
            </div>
            <label>
              SẮP XẾP:{" "}
              <select
                aria-label="Sắp xếp"
                value={sort}
                onChange={(e) => change("sort", e.target.value)}
              >
                <option value="featured">Nổi bật</option>
                <option value="price-asc">Giá tăng dần</option>
                <option value="price-desc">Giá giảm dần</option>
                <option value="name">Tên A–Z</option>
              </select>
            </label>
          </div>
          {loading || (group === "bestSeller" && salesLoading) ? (
            <p role="status">Đang tải bộ sưu tập...</p>
          ) : group === "bestSeller" && salesError ? (
            <div className="catalog-notice" role="alert">
              <p>Không tải được dữ liệu bán chạy.</p>
              <button onClick={() => setAttempt((value) => value + 1)}>
                Thử lại
              </button>
            </div>
          ) : notice ? null : !shown.length ? (
            <section className="lux-empty">
              <h2>Không có sản phẩm phù hợp</h2>
              <button onClick={() => setParams({})}>Đặt lại bộ lọc</button>
            </section>
          ) : (
            <div className="shop-grid">
              {shown.map((p) => (
                <article className="shop-card" key={p._id}>
                  <div className="shop-photo">
                    <span className="stock-flag" hidden={p.stock > 0}>
                      Hết hàng
                    </span>
                    <Link to={`/product/${p.slug}`}>
                      <Image
                        src={p.images?.[0] || "/placeholder.svg"}
                        alt={p.name}
                        loading="lazy"
                      />
                    </Link>
                    {p.stock > 0 && p.promotion && (
                      <span>
                        {p.promotion.type === "flash_sale"
                          ? "FLASH SALE"
                          : "ƯU ĐÃI"}
                      </span>
                    )}
                    <button
                      aria-label={`Yêu thích ${p.name}`}
                      aria-pressed={wishlist.includes(p._id)}
                      onClick={() => toggleWishlist(p._id)}
                    >
                      <Heart
                        size={17}
                        fill={
                          wishlist.includes(p._id) ? "currentColor" : "none"
                        }
                      />
                    </button>
                  </div>
                  <small>
                    {p.category} · {p.material} · {p.stone || "Không đính đá"}
                  </small>
                  <Link to={`/product/${p.slug}`}>
                    <h3>{p.name}</h3>
                  </Link>
                  <div className="card-bottom">
                    <strong>{price(p).toLocaleString("vi-VN")}₫</strong>
                    {p.salePrice != null && p.salePrice < p.price && (
                      <del className="original-price">
                        {p.price.toLocaleString("vi-VN")}₫
                      </del>
                    )}
                    <Link to={`/product/${p.slug}`}>Xem chi tiết →</Link>
                  </div>
                  <ProductBuyButton product={p} />
                </article>
              ))}
            </div>
          )}
          {pages > 1 && (
            <nav className="pagination" aria-label="Phân trang">
              <button
                disabled={currentPage === 1}
                onClick={() => change("page", String(currentPage - 1))}
              >
                ‹
              </button>
              {visiblePages.map((number, index) => (
                <Fragment key={number}>
                  {index > 0 && number > visiblePages[index - 1] + 1 && (
                    <span aria-hidden="true">…</span>
                  )}
                  <button
                    className={currentPage === number ? "active" : ""}
                    aria-current={currentPage === number ? "page" : undefined}
                    onClick={() => change("page", String(number))}
                  >
                    {number}
                  </button>
                </Fragment>
              ))}
              <button
                disabled={currentPage === pages}
                onClick={() => change("page", String(currentPage + 1))}
              >
                ›
              </button>
            </nav>
          )}
        </div>
      </section>
    </main>
  );
}
