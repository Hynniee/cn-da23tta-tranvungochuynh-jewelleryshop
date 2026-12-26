import { matchesCollection } from "../lib/collections";
import { useStorefront } from "../components/Storefront";
import Image from "../components/Image";
import {
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  Diamond,
  Gem,
  MessageCircle,
  Ruler,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { request } from "../lib/api";
import ProductCard from "../components/ProductCard";
const cats = [
  ["Nhẫn", "Biểu tượng của lời hứa vĩnh cửu", "/editorial/discover-rings.webp"],
  ["Dây chuyền", "Ánh sáng chạm gần trái tim", "/editorial/discover-necklaces.webp"],
  ["Bông tai", "Điểm sáng của khí chất", "/editorial/discover-earrings.webp"],
  ["Lắc & vòng tay", "Nhịp điệu của sự thanh lịch", "/editorial/discover-bracelets.webp"],
];
export default function Home() {
  const { data: banner } = useStorefront();
  const [featuredCount, setFeaturedCount] = useState(8);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [highlights, setHighlights] = useState<{
    sales: {
      product: string;
      quantity: number;
      orders: number;
      showcaseOrders: number;
    }[];
    reviews: {
      id: string;
      isTest?: boolean;
      name: string;
      rating: number;
      comment: string;
      product: { name: string; slug: string } | null;
    }[];
  } | null>(null);
  const [highlightsError, setHighlightsError] = useState(false);
  const [showTop, setShowTop] = useState(false);
  useEffect(() => {
    const update = () => setShowTop(window.scrollY > 200);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setHighlightsError(false);
    request("/products/home-highlights", { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setHighlights(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setHighlightsError(true);
      });
    return () => controller.abort();
  }, [attempt]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    request("/products", { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setProducts(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Chưa thể tải bộ sưu tập. Vui lòng thử lại sau ít phút");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);
  const best = [...products]
    .sort((a, b) => Number(!!b.featured) - Number(!!a.featured))
    .slice(0, featuredCount);
  const bestSellers = (highlights?.sales || [])
    .map((sale) => ({
      sale,
      product: products.find((p) => p._id === sale.product),
    }))
    .filter(({ product }) => !!product)
    .slice(0, 4);
  const deals = products
    .filter((p) => p.salePrice != null && p.salePrice < p.price)
    .sort(
      (a, b) =>
        (b.price - b.salePrice) / b.price - (a.price - a.salePrice) / a.price,
    )
    .slice(0, 4);
  return (
    <div className="figma-home">
      <section className="hero-lux">
        <Image
          src={banner.image}
          alt="Trang sức MIRA với điểm nhấn vàng và đá quý"
          fetchPriority="high"
        />
        <div className="hero-shade" />
        <div className="hero-copy">
          <span>MIRA · BỘ SƯU TẬP TRANG SỨC</span>
          <h1>
            {banner.title.replace(/trang sức/gi, (phrase) =>
              phrase.replace(" ", " "),
            )}
            <br />
            <i>{banner.accent}</i>
          </h1>
          <p>{banner.description}</p>
          <div>
            <Link to={banner.destination} className="gold-btn">
              Khám phá bộ sưu tập <ArrowRight size={15} />
            </Link>
            <Link to="/jewelry-quiz" className="ghost-btn">
              Tìm phong cách của bạn
            </Link>
          </div>
        </div>
        <div className="hero-values">
          <span>
            <Diamond />
            <b>VÀNG · BẠC · ĐÁ QUÝ</b>
            <small>Chất liệu rõ ràng</small>
          </span>
          <span>
            <ShieldCheck />
            <b>CHĂM SÓC SAU MUA</b>
            <small>Bảo dưỡng và thu đổi</small>
          </span>
          <span>
            <Sparkles />
            <b>CHẾ TÁC THỦ CÔNG</b>
            <small>Hoàn thiện bởi nghệ nhân</small>
          </span>
        </div>
      </section>
      <section className="home-section">
        <div className="center-title">
          <span>KHÁM PHÁ</span>
          <h2>Chọn theo kiểu dáng</h2>
          <p>
            Những thiết kế vượt thời gian dành cho những khoảnh khắc đáng nhớ
            nhất
          </p>
        </div>
        <div className="category-grid">
          {cats.map((c, i) => (
            <Link
              to={`/shop?category=${encodeURIComponent(["Nhẫn", "Dây chuyền", "Bông tai", "Vòng tay"][i])}`}
              className="cat-card"
              key={c[0]}
            >
              <Image src={c[2]} alt={c[0]} loading="lazy" />
              <div>
                <small>0{i + 1}</small>
                <h3>{c[0]}</h3>
                <p>{c[1]}</p>
                <b>
                  KHÁM PHÁ <ArrowRight size={14} />
                </b>
              </div>
            </Link>
          ))}
        </div>
      </section>
      <section className="jewelry-collections home-section">
        <div className="center-title">
          <span>CHỌN THEO CHẤT LIỆU</span>
          <h2>Trang sức cho mọi phong cách</h2>
          <p>Từ thiết kế bạc dễ đeo đến vàng, ngọc trai và sắc màu đá quý</p>
        </div>
        <div className="collection-links">
          {[
            ["bac", "Trang sức bạc", "Từ 390.000₫"],
            ["vang", "Trang sức vàng", "Vàng 14K & 18K"],
            ["ngoc-trai", "Ngọc trai", "Thanh lịch mỗi ngày"],
            ["da-mau", "Đá màu", "Ruby · Sapphire · Emerald"],
          ].map(([key, title, subtitle]) => {
            const sample = products.find(
              (p) =>
                p.images?.[0] &&
                matchesCollection(p, key) &&
                (key !== "da-mau" ||
                  /ruby|sapphire|emerald|citrine|topaz|amethyst/i.test(
                    p.stone,
                  )),
            );
            return (
              <Link
                key={key}
                data-material={key}
                to={`/shop?collection=${key}`}
              >
                <div className="material-portrait" aria-hidden="true">
                  {sample ? (
                    <Image src={sample.images[0]} alt="" loading="lazy" />
                  ) : (
                    <Gem size={38} strokeWidth={1} />
                  )}
                </div>
                <h3>{title}</h3>
                <span>{subtitle}</span>
                <b>
                  Khám phá <ArrowRight size={15} />
                </b>
              </Link>
            );
          })}
        </div>
      </section>
      <section className="best-section">
        <div className="split-title">
          <div>
            <span>GỢI Ý TỪ MIRA</span>
            <h2>Sản phẩm nổi bật</h2>
          </div>
          <Link to="/products?group=featured">
            Xem tất cả <ArrowRight size={14} />
          </Link>
        </div>
        <div className="best-grid">
          {loading &&
            Array.from({ length: 4 }, (_, index) => (
              <div
                key={index}
                className="product-skeleton"
                aria-hidden="true"
              />
            ))}
          {best.map((p) => (
            <ProductCard key={p._id} p={p} />
          ))}
        </div>
        {products.length > 8 && (
          <div className="showcase-more">
            <span>
              Đã xem {best.length} / {products.length} sản phẩm
            </span>
            {featuredCount < products.length && (
              <button
                type="button"
                onClick={() => setFeaturedCount((n) => n + 8)}
              >
                Xem thêm {Math.min(8, products.length - featuredCount)} mẫu
              </button>
            )}
            {featuredCount > 8 && (
              <button
                type="button"
                onClick={(e) => {
                  const section = e.currentTarget.closest("section");
                  setFeaturedCount(8);
                  section?.scrollIntoView({ block: "start" });
                }}
              >
                Thu gọn
              </button>
            )}
          </div>
        )}
        {loading && <p role="status">Đang tải bộ sưu tập...</p>}
        {error && (
          <div className="catalog-notice" role="alert">
            <p>{error}</p>
            <button onClick={() => setAttempt((value) => value + 1)}>
              Thử lại
            </button>
          </div>
        )}
        {!loading && !error && !best.length && (
          <p role="status">Chưa có sản phẩm nổi bật để hiển thị.</p>
        )}
      </section>
      <section className="best-section home-highlights">
        <div className="split-title">
          <div>
            <span>
              {bestSellers.some(({ sale }) => sale.showcaseOrders > 0)
                ? "BẢNG XẾP HẠNG MINH HỌA"
                : "ĐƯỢC YÊU THÍCH"}
            </span>
            <h2>Bán chạy nhất</h2>
          </div>
          <Link to="/products?group=bestSeller">
            Xem tất cả <ArrowRight size={14} />
          </Link>
        </div>
        <div className="best-grid">
          {bestSellers.map(({ product }) => (
            <ProductCard key={product._id} p={product} />
          ))}
        </div>
        {loading || (!highlights && !highlightsError) ? (
          <p role="status">Đang tải sản phẩm bán chạy...</p>
        ) : error || highlightsError ? (
          <p>
            Chưa thể tải sản phẩm bán chạy. Vui lòng thử lại ở mục bộ sưu tập.
          </p>
        ) : (
          !bestSellers.length && <p>Chưa có sản phẩm bán chạy để hiển thị.</p>
        )}
      </section>
      <section className="best-section home-highlights home-deals">
        <div className="split-title">
          <div>
            <span>ƯU ĐÃI DÀNH CHO BẠN</span>
            <h2>Ưu đãi nổi bật</h2>
            <p>Những thiết kế đang có giá ưu đãi tại MIRA</p>
          </div>
          <Link to="/products?group=hotDeal">
            Xem tất cả <ArrowRight size={14} />
          </Link>
        </div>
        <div className="best-grid">
          {deals.map((product) => (
            <ProductCard key={product._id} p={product} />
          ))}
        </div>
        {loading ? (
          <p role="status">Đang tải ưu đãi...</p>
        ) : error ? (
          <p>Chưa thể tải ưu đãi. Vui lòng thử lại ở mục bộ sưu tập.</p>
        ) : (
          !deals.length && (
            <p>Hiện chưa có sản phẩm ưu đãi. Mời bạn quay lại sau.</p>
          )
        )}
      </section>
      <section id="atelier" className="craft">
        <div className="craft-photo">
          <Image
            src="/editorial/atelier.jpg"
            alt="Chi tiết trang sức và nghệ thuật chế tác"
            loading="lazy"
          />
        </div>
        <div className="craft-copy">
          <span>CHUYỆN CHẾ TÁC</span>
          <h2>
            Nghệ thuật chế tác
            <br />
            <i>Tỉ mỉ trong từng chi tiết</i>
          </h2>
          <p>
            Từ tuyển chọn đá quý đến từng đường đánh bóng cuối cùng, mỗi tác
            phẩm MIRA đi qua đôi tay của những nghệ nhân giàu kinh nghiệm để đạt
            đến tỷ lệ, ánh sáng và cảm giác đeo hoàn hảo.
          </p>
          <div className="craft-list">
            <div>
              <Award />
              <b>Đá quý tuyển chọn</b>
              <small>
                Tiêu chuẩn khắt khe về màu sắc, độ tinh khiết và giác cắt
              </small>
            </div>
            <div>
              <Gem />
              <b>Hoàn thiện thủ công</b>
              <small>
                Kiểm tra từng chi tiết dưới kính phóng đại trước khi bàn giao
              </small>
            </div>
            <div>
              <ShieldCheck />
              <b>Minh bạch nguồn gốc</b>
              <small>Hồ sơ giám định và thông tin sản phẩm rõ ràng</small>
            </div>
          </div>
          <Link to="/about">
            Tìm hiểu về MIRA <ArrowRight size={14} />
          </Link>
        </div>
      </section>
      <section className="home-testimonials home-section">
        <div className="center-title">
          <span>
            {highlights?.reviews.some((review) => review.isTest)
              ? "NHẬN XÉT MẪU"
              : "CHIA SẺ TỪ KHÁCH HÀNG"}
          </span>
          <h2>KHÁCH HÀNG NÓI GÌ?</h2>
        </div>
        <div className="home-testimonial-grid">
          {highlights?.reviews.map((review) => (
            <article key={review.id}>
              <div
                className="home-review-stars"
                aria-label={`${review.rating} trên 5 sao`}
              >
                {"★".repeat(review.rating)}
                {"☆".repeat(5 - review.rating)}
              </div>
              <blockquote>“{review.comment}”</blockquote>
              <strong>{review.name}</strong>

              {review.product && (
                <Link
                  to={`/product/${encodeURIComponent(review.product.slug)}#reviews`}
                >
                  {review.product.name} <ArrowRight size={13} />
                </Link>
              )}
            </article>
          ))}
        </div>
        {highlightsError ? (
          <p role="status">Chưa thể tải phản hồi khách hàng.</p>
        ) : !highlights ? (
          <p role="status">Đang tải phản hồi...</p>
        ) : (
          !highlights.reviews.length && (
            <p>
              Chưa có đánh giá nào. Hãy là người đầu tiên chia sẻ trải nghiệm
              của bạn.
            </p>
          )
        )}
      </section>
      <section className="tools-section" id="personal-tools">
        <div className="center-title">
          <span>MUA SẮM CÙNG MIRA</span>
          <h2>Tiện ích & dịch vụ</h2>
        </div>
        <div className="tools-grid">
          <div className="tool-card">
            <Ruler />
            <span>HƯỚNG DẪN ĐO KÍCH CỠ</span>
            <h3>Tìm kích cỡ nhẫn phù hợp</h3>
            <p>
              Ước tính kích thước nhẫn bằng hướng dẫn trực quan, sau đó đặt lịch
              để chuyên viên MIRA xác nhận chính xác
            </p>
            <div className="tool-preview">
              <Ruler size={20} />
              <span>Chu vi ngón tay · Đường kính lòng nhẫn</span>
            </div>
            <Link className="gold-btn" to="/ring-sizer">
              Xem hướng dẫn đo kích cỡ
            </Link>
          </div>
          <div className="tool-card">
            <BookOpen />
            <span>CHĂM SÓC TRANG SỨC</span>
            <h3>Cẩm nang bảo quản trang sức</h3>
            <p>
              Từ bạc 925 đến vàng, ngọc trai và đá quý: tìm cách vệ sinh, cất
              giữ và chăm sóc phù hợp cho món trang sức của bạn.
            </p>
            <div className="tool-preview">
              <ShieldCheck size={20} />
              <span>Vệ sinh nhẹ nhàng · Cất giữ đúng cách</span>
            </div>
            <Link className="gold-btn" to="/jewelry-care">
              Xem hướng dẫn <ArrowRight size={15} />
            </Link>
          </div>
          <div className="tool-card">
            <MessageCircle />
            <span>HỖ TRỢ KHÁCH HÀNG</span>
            <h3>Trao đổi với nhân viên</h3>
            <p>
              Trao đổi với nhân viên về sản phẩm, đơn hàng hoặc thanh toán trong
              hộp thư hỗ trợ
            </p>
            <div className="tool-preview">
              <MessageCircle size={20} />
              <span>Sản phẩm · Đơn hàng · Thanh toán</span>
            </div>
            <Link className="gold-btn" to="/support">
              Liên hệ hỗ trợ <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </section>
      {showTop && (
        <button
          type="button"
          className="home-back-top"
          onClick={() =>
            window.scrollTo({
              top: 0,
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
                .matches
                ? "instant"
                : "smooth",
            })
          }
          aria-label="Cuộn về đầu trang"
        >
          <ArrowUp size={20} />
        </button>
      )}
    </div>
  );
}
