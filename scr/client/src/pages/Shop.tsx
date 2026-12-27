import { ProductStats, byRating } from "../components/ProductStats";
import { readStoredObject } from "../lib/storage";
import { token } from "../lib/api";
import { matchesSearch } from "../../../server/src/services/catalog-search";
import { collections, matchesCollection } from "../lib/collections";
import CatalogFilters from "../components/CatalogFilters";
import { MAX_BUDGET, PRICE_BINS, PRICE_STEP } from "../lib/catalogFilters";
import Image from "../components/Image";
import ProductBuyButton from "../components/ProductBuyButton";
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Link,
  useLocation,
  useNavigationType,
  useSearchParams,
} from "react-router-dom";
import { Heart, RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { request } from "../lib/api";
import type { Product } from "../types/product";
import { useCategories } from "../controllers/useCategories";
import { getWishlist, toggleWishlist } from "../store/wishlist";
import { trackBehavior } from "../lib/behavior";

const PAGE_SIZE = 9;
// Reserve the previous list height while the API reloads so the browser
// can restore deep scroll positions before product cards are mounted.
let previousList: { key: string; height: number } | undefined;
const price = (p: Product) => Number(p.salePrice ?? p.price);

export default function Shop({
  allProducts = false,
}: {
  allProducts?: boolean;
}) {
  const catalog = useCategories();
  const { key } = useLocation();
  const navigationType = useNavigationType();
  const list = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const page = list.current;
    return () => {
      if (page) previousList = { key, height: page.offsetHeight };
    };
  }, [key]);
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(
    () => window.matchMedia("(min-width: 761px)").matches,
  );
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [wishlist, setWishlist] = useState(getWishlist);
  const selectedCategories = params.getAll("category").filter(Boolean);
  const category = selectedCategories.length === 1 ? selectedCategories[0] : "";
  const selectedMaterials = params.getAll("material");
  const stone = params.get("stone") || "";
  const collection = params.get("collection") || "";
  const group = params.get("group");
  const groupLabel =
    group === "featured"
      ? "Sản phẩm nổi bật"
      : group === "bestSeller"
        ? "Sản phẩm bán chạy nhất"
        : group === "hotDeal"
          ? "Ưu đãi đặc biệt"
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
      [...new Set(products.map((p) => p.stone || "Chưa xác định"))].sort(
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
      ? Math.max(0, Math.min(Math.max(MAX_BUDGET, fallback), value))
      : fallback;
  };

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
        if (key === "maxPrice" && Number(value) === ceiling) next.delete(key);
        else if (value) next.set(key, value);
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
    scrollAfterPagination.current = false;
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        const values = next.getAll(key);
        next.delete(key);
        (values.includes(value)
          ? values.filter((item) => item !== value)
          : [...values, value]
        ).forEach((item) => next.append(key, item));
        next.delete("page");
        return next;
      },
      { preventScrollReset: true },
    );
  }
  const candidates = useMemo(() => {
    return products.filter(
      (p) =>
        (!groupLabel ||
          (group === "featured"
            ? true
            : group === "bestSeller"
              ? (p.sold || 0) > 0
              : p.salePrice != null && p.salePrice < p.price)) &&
        (!selectedCategories.length ||
          selectedCategories.includes(p.category)) &&
        (!selectedMaterials.length || selectedMaterials.includes(p.material)) &&
        (!stone || (p.stone || "Chưa xác định") === stone) &&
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
        matchesSearch(
          `${p.name} ${catalog.label(p.category)} ${p.material} ${p.stone || ""}`,
          search,
        ),
    );
  }, [products, params.toString(), catalog.rows]);
  // The selected price interval highlights the histogram without changing its distribution.
  const prices = candidates.map(price);
  const step = PRICE_STEP * PRICE_BINS;
  const requestedMin = readPrice("minPrice", 0);
  const requestedMax = readPrice("maxPrice", 0);
  const ceiling =
    Math.ceil(Math.max(step, ...prices, requestedMin, requestedMax) / step) *
    step;
  const maxPrice = readPrice("maxPrice", ceiling);
  const minPrice = Math.min(requestedMin, maxPrice);
  const filtered = useMemo(() => {
    return candidates
      .filter((p) => price(p) >= minPrice && price(p) <= maxPrice)
      .sort((a, b) =>
        sort === "price-asc"
          ? price(a) - price(b)
          : sort === "price-desc"
            ? price(b) - price(a)
            : sort === "name"
              ? a.name.localeCompare(b.name, "vi")
              : group === "bestSeller"
                ? (b.sold || 0) - (a.sold || 0) || a._id.localeCompare(b._id)
                : group === "hotDeal"
                  ? price(a) / a.price - price(b) / b.price
                  : byRating(a, b),
      );
  }, [candidates, group, minPrice, maxPrice, sort]);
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
    <main
      ref={list}
      className="shop-page"
      style={
        loading && navigationType === "POP" && previousList?.key === key
          ? { minHeight: previousList.height }
          : undefined
      }
    >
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
      <section className="shop-intro catalog-banner">
        <Image
          className="catalog-cover"
          src={
            "/editorial/" +
            (category === "Bông tai"
              ? "earrings"
              : category === "Dây chuyền" || category === "Mặt dây chuyền"
                ? "necklaces"
                : ["Vòng tay", "Lắc tay", "Lắc chân"].includes(category)
                  ? "bracelets"
                  : category?.startsWith("Nhẫn")
                    ? "rings"
                    : "hero") +
            ".jpg"
          }
          alt=""
        />
        <span>
          {group === "bestSeller"
            ? "LỰA CHỌN TẠI MIRA"
            : allProducts
              ? "SẢN PHẨM MIRA"
              : "BỘ SƯU TẬP MIRA"}
        </span>
        <h1>
          {groupLabel
            ? groupLabel
            : offersOnly
              ? "Ưu đãi trang sức"
              : selectedCategories.length
                ? catalog.label(category) || `${selectedCategories.length} danh mục đã chọn`
                : allProducts
                  ? "Tất cả sản phẩm"
                  : collectionLabels[collection] || "Bộ sưu tập trang sức MIRA"}
        </h1>
        {group !== "bestSeller" && (
          <p>
            {groupLabel
              ? `Khám phá tất cả sản phẩm ${groupLabel} được MIRA chọn lọc`
              : offersOnly
                ? "Khám phá các sản phẩm đang có giá ưu đãi tại MIRA. Giá hiển thị theo chương trình hiện hành của từng sản phẩm"
                : category
                  ? (
                      {
                        Nhẫn: "Từ vòng nhẫn trơn thanh mảnh đến những thiết kế đính đá cho khoảnh khắc đặc biệt.",
                        "Dây chuyền":
                          "Chọn độ dài và mặt dây để tạo điểm nhấn vừa vặn với đường cổ.",
                        "Bông tai":
                          "Những điểm sáng nhỏ bên gương mặt, từ dáng nụ đến khuyên dài.",
                        "Vòng tay":
                          "Phối một chiếc vòng thanh mảnh hoặc kết hợp nhiều lớp theo cách của bạn.",
                        "Lắc tay":
                          "Chọn kiểu mắt dây và độ dài phù hợp để lắc tay ôm nhẹ cổ tay.",
                        "Nhẫn cưới":
                          "Khám phá những thiết kế đồng điệu dành cho hai người.",
                      } as Record<string, string>
                    )[category] ||
                    "Tìm thiết kế phù hợp với phong cách và ngân sách của bạn."
                  : allProducts
                    ? "Từ trang sức đeo mỗi ngày đến món quà dành cho một dịp đặc biệt."
                    : collectionInfo?.description ||
                      "Chọn thiết kế theo danh mục, chất liệu và ngân sách của bạn"}
          </p>
        )}
        <div>
          <b>{filtered.length}</b>
          <small>SẢN PHẨM</small>
          <Link to="/advisor">Tư vấn lựa chọn ↗</Link>
        </div>
      </section>
      {!allProducts && collectionInfo && (
        <aside className="collection-guide">
          <span>{collectionInfo.note}</span>
          <Link
            to={
              collection === "kim-cuong"
                ? "/diamond-dss"
                : collection === "cuoi"
                  ? "/appointments?interest=Trang%20s%E1%BB%A9c%20c%C6%B0%E1%BB%9Bi"
                  : collection === "bac" || collection === "ngoc-trai"
                    ? "/jewelry-care"
                    : "/appointments"
            }
          >
            {collection === "kim-cuong"
              ? "So sánh 4Cs"
              : collection === "bac" || collection === "ngoc-trai"
                ? "Cẩm nang bảo quản"
                : "Đặt lịch tư vấn"}{" "}
            →
          </Link>
        </aside>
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
            prices={prices}
            ceiling={ceiling}
            minPrice={minPrice}
            sizes={[...new Set(products.flatMap((p) => p.sizes || []))].sort(
              (a, b) => a.localeCompare(b, "vi", { numeric: true }),
            )}
            occasions={[...new Set(products.flatMap((p) => p.occasion || []))]}
            categories={catalog.rows
              .filter((row) => row.visible || selectedCategories.includes(row.key))
              .map((row) => ({ value: row.key, label: row.name }))}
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
          {(selectedCategories.length > 0 ||
            selectedMaterials.length > 0 ||
            minPrice > 0 ||
            inStock ||
            selectedSizes.length > 0 ||
            occasions.length > 0 ||
            params.has("maxPrice") ||
            stone ||
            search ||
            collection ||
            offersOnly ||
            groupLabel) && (
            <div className="active-filters">
              <span>
                Đang lọc:{" "}
                {[
                  ...selectedCategories,
                  ...selectedMaterials,
                  ...selectedSizes.map((s) => "Cỡ " + s),
                  ...occasions,
                  inStock ? "Còn hàng" : "",
                  minPrice
                    ? "Từ " + minPrice.toLocaleString("vi-VN") + "₫"
                    : "",
                  ...(params.has("maxPrice")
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
              <b>{shown.length}</b> / {filtered.length} sản phẩm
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
          {loading ? (
            <p role="status">Đang tải bộ sưu tập...</p>
          ) : notice ? null : !shown.length ? (
            <section className="lux-empty">
              <h2>Không có sản phẩm phù hợp</h2>
              <button
                type="button"
                className="catalog-reset"
                onClick={() => setParams({})}
              >
                <RotateCcw size={16} strokeWidth={1.8} aria-hidden="true" />
                Đặt lại bộ lọc
              </button>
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
                          ? "ƯU ĐÃI GIỜ VÀNG"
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
                    {catalog.label(p.category)} · {p.material} · {p.stone || "Chưa xác định"}
                  </small>
                  <Link to={`/product/${p.slug}`}>
                    <h3>{p.name}</h3>
                  </Link>
                  <ProductStats product={p} />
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
