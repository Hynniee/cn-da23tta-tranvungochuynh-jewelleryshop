import { useCategories } from "../controllers/useCategories";
import { ChevronDown } from "lucide-react";
import { ProductStats } from "../components/ProductStats";
import { ErrorPage, PageLoading } from "../components/PageState";
import { selectedStock } from "../lib/inventory";
import ProductReviews from "../components/ProductReviews";
import Image from "../components/Image";
import ProductCard from "../components/ProductCard";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { request } from "../lib/api";
import { freeShippingFrom } from "../lib/commerce";
import { addCartItems } from "../store/cart";
import { BUY_NOW_CHECKOUT, saveBuyNow } from "../store/buy-now";
import { notify } from "../lib/notifications";
import { trackBehavior } from "../lib/behavior";
import { productSizes } from "../lib/product-sizes";
import RingSizeGuide from "../components/RingSizeGuide";
import ProductFitGuide from "../components/ProductFitGuide";
import ProductInformation, {
  type ProductInformationData,
} from "../components/ProductInformation";

type Product = ProductInformationData & {
  _id: string;
  material: string;
  rating?: number;
  stock: number;
  sizeStocks?: { size: string; stock: number }[];
  price: number;
  salePrice?: number;
  promotion?: { name: string; type: string; endsAt: string };
  images?: string[];
  sizes?: string[];
};
const money = (value: number) => `${value.toLocaleString("vi-VN")}₫`;
export default function ProductDetail() {
  const catalog = useCategories();
  const { slug } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [error, setError] = useState<404 | 500>();
  const [activeImage, setActiveImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [size, setSize] = useState("");
  const [secondSize, setSecondSize] = useState("");
  const [sizeError, setSizeError] = useState("");
  const [engraving, setEngraving] = useState("");
  const productSection = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!product?._id || !productSection.current) return;
    const hash = window.location.hash;
    const target =
      hash === "#purchase" || hash === "#reviews"
        ? document.getElementById(hash.slice(1)) || productSection.current
        : productSection.current;
    target.scrollIntoView({
      block: "start",
      behavior: "instant",
    });
    target.focus({ preventScroll: true });
  }, [product?._id]);
  useEffect(() => {
    let active = true;
    setProduct(null);
    setError(undefined);
    setEngraving("");
    setQuantity(1);
    setSizeError("");
    setActiveImage(0);
    const show = (data: Product) => {
      if (active) {
        if (
          data.slug &&
          slug !== data.slug &&
          /^[a-f0-9]{24}$/i.test(slug || "")
        ) {
          navigate("/product/" + data.slug + location.search + location.hash, {
            replace: true,
          });
          return;
        }
        setProduct(data);
        setSize("");
        setSecondSize("");
      }
    };
    request(`/products/${encodeURIComponent(slug || "")}`)
      .then((data: Product) => {
        show(data);
        if (/^[a-f0-9]{24}$/i.test(data._id))
          trackBehavior("VIEW", { product: data._id });
      })
      .catch((error) => {
        if (!active) return;
        setError(error.status === 404 ? 404 : 500);
      });
    request("/products")
      .then((data) => {
        if (active) setRelated(data);
      })
      .catch(() => {
        if (active) setRelated([]);
      });
    return () => {
      active = false;
    };
  }, [slug]);
  if (error) return <ErrorPage code={error} subject="sản phẩm" embedded />;
  if (!product) return <PageLoading embedded label="Đang tải sản phẩm…" />;
  const images = product.images?.length ? product.images : ["/placeholder.svg"];
  const sizes = productSizes(product);
  const price = product.salePrice ?? product.price;
  const pair = product.category === "Nhẫn cưới";
  const pairStock = (first: string, second: string) => {
    if (!first || !second) return Math.floor(product.stock / 2);
    if (first === second || !product.sizeStocks?.length)
      return Math.floor(selectedStock(product, first) / 2);
    return Math.min(
      selectedStock(product, first),
      selectedStock(product, second),
    );
  };
  const availableStock = pair
    ? pairStock(size, secondSize)
    : size
      ? selectedStock(product, size)
      : product.stock;
  const soldOut = availableStock <= 0;
  const needsSize = sizes.length > 0 && (!size || (pair && !secondSize));
  const quantityDisabled = needsSize || soldOut;
  const maxQuantity = Math.min(
    pair && size === secondSize ? 50 : 100,
    availableStock,
  );
  const matches = related
    .filter(
      (p) =>
        p._id !== product._id &&
        (p.category === product.category || p.stone === product.stone),
    )
    .slice(0, 4);
  function add(buyNow = false) {
    if (!product || soldOut) return;
    if (needsSize) {
      setSizeError(
        pair
          ? "Vui lòng chọn cả ni nhẫn nữ và ni nhẫn nam"
          : "Vui lòng chọn kích cỡ trước khi mua sản phẩm",
      );
      document
        .getElementById("product-size-options")
        ?.focus({ preventScroll: true });
      return;
    }
    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > maxQuantity
    ) {
      notify("Số lượng vượt quá tồn kho của lựa chọn hiện tại", "info");
      return;
    }
    const selection = {
      _id: product._id,
      slug: product.slug,
      name: product.name,
      price,
      image: images[activeImage],
      size,
      sizeOptions: sizes,
      quantity,
      material: product.material,
      stone: product.stone,
      engraving: product.engravingAllowed ? engraving.trim() : "",
      stock: selectedStock(product, size),
      sizeStocks: product.sizeStocks,
    };
    const items = pair
      ? size === secondSize
        ? [{ ...selection, quantity: quantity * 2 }]
        : [
            selection,
            {
              ...selection,
              size: secondSize,
              stock: selectedStock(product, secondSize),
            },
          ]
      : [selection];
    if (buyNow) {
      try {
        saveBuyNow(pair ? items : selection);
        navigate(BUY_NOW_CHECKOUT);
      } catch {
        notify(
          "Chưa thể bắt đầu mua ngay. Vui lòng cho phép lưu dữ liệu trên trình duyệt rồi thử lại",
          "info",
        );
      }
      return;
    }
    const added = addCartItems(items);
    if (!added) {
      notify("Số lượng trong giỏ đã đạt tồn kho hiện tại", "info");
      return;
    }
    notify("Đã thêm sản phẩm vào giỏ hàng");
  }
  return (
    <main className="pd-page">
      <section
        className="pd-product"
        ref={productSection}
        tabIndex={-1}
        aria-label="Ảnh và thông tin sản phẩm"
      >
        <ProductGallery
          category={product.category}
          name={product.name}
          images={images}
          activeImage={activeImage}
          onSelect={setActiveImage}
        />
        <div className="pd-config" id="purchase" tabIndex={-1}>
          <div className="pd-meta">
            <span>
              {catalog.label(product.category ?? "")} · {product.stone || "Chưa xác định"}
            </span>
          </div>
          <h1>{product.name}</h1>
          <ProductStats product={product} />
          <div className="pd-price-box">
            <h2>
              {money(price)}
              {pair && " / chiếc"}
            </h2>
            {price < product.price && (
              <del className="original-price">{money(product.price)}</del>
            )}
            {product.promotion && (
              <p className="product-promotion-note">
                <b>
                  {product.promotion.type === "flash_sale"
                    ? "Flash sale"
                    : "Ưu đãi"}
                  : {product.promotion.name}
                </b>
                <br />
                Kết thúc{" "}
                {new Date(product.promotion.endsAt).toLocaleString("vi-VN")}
              </p>
            )}
            <p>Đơn giá / sản phẩm</p>
            <span className="pd-ship">
              MIỄN PHÍ VẬN CHUYỂN TỪ {money(freeShippingFrom)}
            </span>
          </div>
          <dl className="product-specs">
            <div>
              <dt>Chất liệu</dt>
              <dd>{product.material}</dd>
            </div>
            <div>
              <dt>Loại đá / điểm nhấn</dt>
              <dd>{product.stone || "Chưa xác định"}</dd>
            </div>
          </dl>
          {sizes.length > 0 ? (
            <>
              {product.category === "Nhẫn" ||
              product.category === "Nhẫn cưới" ? (
                <div className="pd-option-title">
                  <b>
                    {pair
                      ? "Chọn ni cặp nhẫn cưới"
                      : "Chọn kích cỡ nhẫn (ni Việt Nam)"}
                  </b>
                  <RingSizeGuide selectedSize={size} />
                </div>
              ) : (
                <OptionTitle
                  title="Chọn kích cỡ / chiều dài"
                  value="Chọn kích thước phù hợp"
                />
              )}
              {pair ? (
                <div
                  id="product-size-options"
                  className="wedding-sizes"
                  tabIndex={-1}
                >
                  {["Ni nhẫn nữ", "Ni nhẫn nam"].map((label, i) => (
                    <details key={product._id + label} name="wedding-ring-size">
                      <summary>
                        <b>{label}</b>
                        <span>{(i ? secondSize : size) || "Chọn ni"}</span>
                        <ChevronDown size={18} aria-hidden="true" />
                      </summary>
                      <div role="group" aria-label={label} className="pd-sizes">
                        {sizes.map((value) => {
                          const chosen = (i ? secondSize : size) === value;
                          const available =
                            selectedStock(product, value) -
                            ((i ? size : secondSize) === value ? 1 : 0);
                          return (
                            <button
                              type="button"
                              key={value}
                              aria-pressed={chosen}
                              className={chosen ? "active" : ""}
                              disabled={available <= 0}
                              title={
                                available > 0
                                  ? "Còn " + available + " chiếc"
                                  : "Không đủ tồn kho"
                              }
                              onClick={(event) => {
                                const panel =
                                  event.currentTarget.closest("details");
                                if (panel) {
                                  panel.open = false;
                                  panel
                                    .querySelector("summary")
                                    ?.focus({ preventScroll: true });
                                }
                                if (i) setSecondSize(value);
                                else setSize(value);
                                setSizeError("");
                                setQuantity(1);
                              }}
                            >
                              {value}
                            </button>
                          );
                        })}
                      </div>
                    </details>
                  ))}
                  <p>
                    Mỗi cặp gồm 2 chiếc cùng mẫu. Giá một cặp {money(price * 2)}
                    .
                  </p>
                </div>
              ) : (
                <div
                  className="pd-sizes"
                  id="product-size-options"
                  role="group"
                  aria-label="Chọn kích cỡ sản phẩm"
                  aria-describedby={
                    sizeError ? "product-size-error" : "product-size-help"
                  }
                  tabIndex={-1}
                >
                  {sizes.map((value) => (
                    <button
                      key={value}
                      disabled={selectedStock(product, value) <= 0}
                      title={`Kích cỡ ${value}: còn ${selectedStock(product, value)} sản phẩm`}
                      aria-pressed={size === value}
                      className={size === value ? "active" : ""}
                      onClick={() => {
                        setSize(value);
                        setQuantity((q) =>
                          Math.max(
                            1,
                            Math.min(q, 100, selectedStock(product, value)),
                          ),
                        );
                        setSizeError("");
                      }}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              )}
              {sizeError && (
                <p
                  id="product-size-error"
                  className="pd-size-error"
                  role="alert"
                >
                  {sizeError}
                </p>
              )}
              <p id="product-size-help" className="pd-size-note">
                {product.category === "Nhẫn" ||
                product.category === "Nhẫn cưới" ? (
                  <Link to="/ring-sizer">
                    Chưa rõ kích cỡ? Xem hướng dẫn đo kích cỡ nhẫn →
                  </Link>
                ) : (
                  "Chọn chiều dài phù hợp với số đo của bạn"
                )}
              </p>
            </>
          ) : (
            <p className="pd-size-note">
              {product.category === "Bông tai"
                ? "Bông tai được bán theo đôi"
                : product.category === "Charm"
                  ? "Charm được bán riêng; chưa bao gồm dây hoặc vòng"
                  : "Sản phẩm theo kích thước thiết kế, không cần chọn kích cỡ"}
            </p>
          )}
          {product.engravingAllowed && (
            <div className="pd-engraving">
              <div>
                <b>KHẮC TÊN CÁ NHÂN HÓA</b>
                <span>TÙY CHỌN</span>
              </div>
              <input
                aria-label="Nội dung khắc"
                maxLength={16}
                value={engraving}
                placeholder="Ví dụ: Forever Yours"
                onChange={(e) => setEngraving(e.target.value)}
              />
              <small>
                <i>Xem trước: “{engraving || "Tên hoặc lời nhắn của bạn"}”</i>
                <span>{engraving.length}/16</span>
              </small>
            </div>
          )}
          <section
            className="pd-purchase-summary"
            aria-label="Số lượng và thành tiền"
          >
            <div className="pd-stock-line" aria-live="polite">
              <span>
                {pair && size && secondSize
                  ? "Nữ " + size + " · Nam " + secondSize
                  : size
                    ? `Kích cỡ ${size}`
                    : "Tình trạng kho"}
              </span>
              <span
                className={`pd-stock-status ${soldOut ? "is-empty" : needsSize ? "is-pending" : "is-available"}`}
              >
                {soldOut
                  ? "Tạm hết hàng"
                  : needsSize
                    ? "Chọn kích cỡ để xem tồn kho"
                    : `Còn ${availableStock} ${pair ? "cặp" : "sản phẩm"}`}
              </span>
            </div>
            <div className="pd-purchase-row">
              <div className="pd-quantity">
                <label htmlFor="purchase-quantity">
                  {pair ? "Số cặp" : "Số lượng"}
                </label>
                <div className="quantity-stepper">
                  <button
                    type="button"
                    aria-label="Giảm số lượng"
                    disabled={quantity <= 1 || quantityDisabled}
                    onClick={() => setQuantity((q) => q - 1)}
                  >
                    −
                  </button>
                  <input
                    id="purchase-quantity"
                    type="number"
                    min="1"
                    max={maxQuantity}
                    step="1"
                    value={quantity}
                    disabled={quantityDisabled}
                    aria-describedby="purchase-quantity-note"
                    onChange={(e) =>
                      setQuantity(
                        Math.max(
                          1,
                          Math.min(
                            maxQuantity || 1,
                            Math.trunc(Number(e.target.value) || 1),
                          ),
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    aria-label="Tăng số lượng"
                    disabled={quantity >= maxQuantity || quantityDisabled}
                    onClick={() => setQuantity((q) => q + 1)}
                  >
                    +
                  </button>
                </div>
              </div>
              <div
                className="pd-subtotal"
                aria-live="polite"
                aria-atomic="true"
              >
                <span>Thành tiền</span>
                <strong>
                  {quantityDisabled
                    ? "—"
                    : money(price * quantity * (pair ? 2 : 1))}
                </strong>
              </div>
            </div>
            <p className="pd-purchase-note" id="purchase-quantity-note">
              {soldOut
                ? "Vui lòng chọn kích cỡ khác hoặc liên hệ cửa hàng"
                : needsSize
                  ? "Chọn kích cỡ phù hợp trước khi điều chỉnh số lượng"
                  : "Chưa gồm phí vận chuyển và ưu đãi tại thanh toán"}
            </p>
          </section>
          <div className="pd-actions">
            <button className="pd-add" disabled={soldOut} onClick={() => add()}>
              {soldOut ? "TẠM HẾT HÀNG" : "THÊM VÀO GIỎ HÀNG"}
            </button>
            <button
              className="pd-buy"
              disabled={soldOut}
              onClick={() => add(true)}
            >
              MUA NGAY
            </button>
          </div>
          <ProductFitGuide
            name={product.name}
            material={product.material}
            stone={product.stone}
            category={product.category}
            sizes={sizes}
            selectedSize={size}
          />
          <div className="pd-trust">
            <Trust
              icon="◇"
              title="Chất liệu rõ ràng"
              text="Vàng · Bạc · Ngọc trai · Đá quý"
            />
            <Trust
              icon="▣"
              title="Giao hàng cẩn thận"
              text="Đóng gói bảo vệ sản phẩm"
            />
            <Trust
              icon="↻"
              title="Hỗ trợ sau mua"
              text="Tư vấn chăm sóc trang sức"
            />
          </div>
        </div>
      </section>
      <ProductInformation product={product} sizes={sizes} />
      <ProductReviews key={product._id} slug={product.slug} />
      <ServiceSection />
      {!!matches.length && (
        <section className="related-products">
          <h2>Có Thể Bạn Cũng Thích</h2>
          <div className="shop-grid">
            {matches.map((p) => (
              <ProductCard key={p._id} p={p} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
function ProductGallery({
  category,
  name,
  images,
  activeImage,
  onSelect,
}: {
  category?: string;
  name: string;
  images: string[];
  activeImage: number;
  onSelect: (index: number) => void;
}) {
  const catalog = useCategories();
  return (
    <div className="pd-gallery">
      <nav aria-label="Đường dẫn sản phẩm" className="product-breadcrumb">
        <Link to="/shop">Bộ sưu tập</Link>
        <span>/</span>
        <Link to={`/shop?category=${encodeURIComponent(category || "")}`}>
          {catalog.label(category || "")}
        </Link>
        <span>/</span>
        <span>{name}</span>
      </nav>
      <div
        className="pd-main-image"
        onMouseMove={(event) => {
          const frame = event.currentTarget;
          const rect = frame.getBoundingClientRect();
          const x = ((event.clientX - rect.left) / rect.width) * 100;
          const y = ((event.clientY - rect.top) / rect.height) * 100;
          frame.style.setProperty("--zoom-origin", `${x}% ${y}%`);
        }}
      >
        <Image src={images[activeImage]} alt={name} />
        <span className="pd-360">ẢNH MINH HỌA SẢN PHẨM</span>
      </div>

      <div className="pd-thumbs">
        {images.slice(0, 4).map((image, index) => (
          <button
            key={`${image}-${index}`}
            className={activeImage === index ? "active" : ""}
            onClick={() => onSelect(index)}
          >
            <Image src={image} alt={`${name} - ảnh ${index + 1}`} />
          </button>
        ))}
      </div>

      <Link to="/mira-care" className="pd-insurance">
        <div>
          <b>ĐÓNG GÓI & CHĂM SÓC TRANG SỨC</b>
          <p>
            Sản phẩm được đóng gói cẩn thận, kèm hướng dẫn bảo quản theo chất
            liệu
          </p>
        </div>
        <span>MIRA CARE ↗</span>
      </Link>
    </div>
  );
}

function OptionTitle({ title, value }: { title: string; value: string }) {
  return (
    <div className="pd-option-title">
      <b>{title}</b>
      <span>{value}</span>
    </div>
  );
}

function Trust({
  icon,
  title,
  text,
}: {
  icon: string;
  title: string;
  text: string;
}) {
  return (
    <div>
      <span>{icon}</span>
      <b>{title}</b>
      <small>{text}</small>
    </div>
  );
}

function ServiceSection() {
  const services = [
    [
      "◇",
      "Hộp Đựng Trang Sức",
      "Đóng gói bảo vệ sản phẩm khi vận chuyển và bảo quản",
    ],
    ["⌕", "Hướng Dẫn Làm Sạch", "Bộ chăm sóc phù hợp với chất liệu trang sức"],
    [
      "♢",
      "Tư Vấn Chăm Sóc Trang Sức",
      "Hướng dẫn bảo quản vàng, bạc, ngọc trai và đá quý",
    ],
    [
      "∞",
      "Hỗ Trợ Sau Mua",
      "Vệ sinh, đánh bóng và hỗ trợ chỉnh kích cỡ tại cửa hàng MIRA",
    ],
  ];

  return (
    <section className="pd-services">
      <p className="pd-eyebrow">ĐẶC QUYỀN KHÁCH HÀNG MIRA</p>
      <h2>Đóng Gói & Chăm Sóc Sau Mua</h2>
      <div className="pd-service-grid">
        {services.map(([icon, title, text]) => (
          <article key={title}>
            <span>{icon}</span>
            <h3>{title}</h3>
            <p>{text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
