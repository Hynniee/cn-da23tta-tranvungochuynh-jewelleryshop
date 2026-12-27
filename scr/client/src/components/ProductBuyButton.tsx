import { useRef } from "react";
import { addCart } from "../store/cart";
import { selectedStock, type SizeStock } from "../lib/inventory";
import { ArrowUpRight, ShoppingBag, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { BUY_NOW_CHECKOUT, saveBuyNow } from "../store/buy-now";
import { notify } from "../lib/notifications";
import { productSizes } from "../lib/product-sizes";

type BuyProduct = {
  _id: string;
  slug: string;
  name: string;
  price: number;
  salePrice?: number;
  images?: string[];
  sizes?: string[];
  category?: string;
  material?: string;
  stone?: string;
  stock: number;
  sizeStocks?: SizeStock[];
  engravingAllowed?: boolean;
};

export default function ProductBuyButton({ product }: { product: BuyProduct }) {
  const navigate = useNavigate();
  const picker = useRef<HTMLDialogElement>(null);
  const sizes = productSizes(product);
  if (product.stock <= 0)
    return (
      <button className="product-buy-button" disabled>
        Tạm hết hàng
      </button>
    );
  if (product.category === "Nhẫn cưới")
    return (
      <div className="card-purchase">
        <Link
          className="product-buy-button"
          style={{ gridColumn: "1 / -1" }}
          to={"/product/" + product.slug + "#purchase"}
        >
          Chọn ni cặp nhẫn <ArrowUpRight size={16} />
        </Link>
      </div>
    );
  function selection(size: string) {
    return {
      _id: product._id,
      slug: product.slug,
      name: product.name,
      price: product.salePrice ?? product.price,
      image: product.images?.[0] || "/placeholder.svg",
      size,
      sizeOptions: sizes,
      quantity: 1,
      material: product.material,
      stone: product.stone,
      stock: selectedStock(product, size),
      sizeStocks: product.sizeStocks,
      engraving: "",
    };
  }
  function add(size: string) {
    try {
      if (!addCart(selection(size))) {
        picker.current?.close();
        notify("Số lượng trong giỏ đã đạt tồn kho hiện tại", "info");
        return;
      }
      picker.current?.close();
      notify("Đã thêm sản phẩm vào giỏ hàng");
    } catch {
      picker.current?.close();
      notify(
        "Không thể lưu giỏ hàng. Vui lòng kiểm tra quyền lưu dữ liệu.",
        "info",
      );
    }
  }
  function buy() {
    try {
      saveBuyNow(selection(""));
      navigate(BUY_NOW_CHECKOUT);
    } catch {
      notify(
        "Chưa thể bắt đầu mua ngay. Vui lòng cho phép lưu dữ liệu trên trình duyệt rồi thử lại",
        "info",
      );
    }
  }

  return (
    <div className="card-purchase">
      <button
        type="button"
        className="card-cart"
        aria-label={`Thêm vào giỏ hàng ${product.name}`}
        title="Thêm vào giỏ hàng"
        onClick={() => (sizes.length ? picker.current?.showModal() : add(""))}
      >
        <ShoppingBag size={17} aria-hidden="true" />
        <span>Thêm vào giỏ</span>
      </button>
      {sizes.length > 0 && (
        <dialog
          className="card-size-picker"
          ref={picker}
          aria-label="Chọn kích cỡ"
        >
          <button
            className="picker-close"
            type="button"
            aria-label="Đóng"
            onClick={() => picker.current?.close()}
          >
            <X size={18} />
          </button>
          <b>Chọn kích cỡ</b>
          <p>{product.name}</p>
          <div>
            {sizes.map((size) => (
              <button
                key={size}
                type="button"
                disabled={selectedStock(product, size) <= 0}
                onClick={() => add(size)}
              >
                {size}
              </button>
            ))}
          </div>
          <Link to={`/product/${product.slug}#purchase`}>
            Xem hướng dẫn chọn kích cỡ →
          </Link>
        </dialog>
      )}
      {sizes.length || product.engravingAllowed ? (
        <Link
          className="product-buy-button"
          to={`/product/${product.slug}#purchase`}
          aria-label={`Mua ngay ${product.name}`}
        >
          Mua ngay <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      ) : (
        <button
          className="product-buy-button"
          type="button"
          onClick={buy}
          aria-label={`Mua ngay ${product.name}`}
        >
          Mua ngay <ArrowUpRight size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
