import { Link } from "react-router-dom";
import { storefrontDescriptions } from "../lib/storefront-product-descriptions";
import "./product-information.css";

export type ProductInformationData = {
  slug: string;
  name: string;
  description?: string;
  category?: string;
  material?: string;
  stone?: string;
  shape?: string;
  carat?: number;
  ringStyle?: string;
  engravingAllowed?: boolean;
  isIllustrative?: boolean;
  imageSource?: string;
};

const shapeLabels: Readonly<Record<string, string>> = {
  ROUND: "Tròn",
  OVAL: "Oval",
  EMERALD: "Chữ nhật cắt bậc",
  PRINCESS: "Vuông Princess",
  PEAR: "Giọt nước",
  CUSHION: "Vuông bo góc",
};

function productDescription(product: ProductInformationData) {
  const description = product.description?.trim();
  const code = product.slug.match(/^trang-suc-(\d{4})$/)?.[1];
  const imported = code && product.isIllustrative && storefrontDescriptions[code];
  const boilerplate =
    description?.startsWith(`${product.name}. `) &&
    /Chất liệu\/đá quý chỉ ghi|Thông số thương mại chỉ phục vụ/u.test(
      description,
    );
  return imported && (!description || boilerplate) ? imported : description;
}

export default function ProductInformation({
  product,
  sizes,
}: {
  product: ProductInformationData;
  sizes: string[];
}) {
  const description = productDescription(product);
  const isRing =
    product.category === "Nhẫn" || product.category === "Nhẫn cưới";
  const lengthCategory =
    product.category === "Dây chuyền" ||
    product.category === "Lắc tay" ||
    product.category === "Vòng tay" ||
    product.category === "Lắc chân" ||
    product.category === "Kiềng cổ";
  const stone = product.stone?.trim();
  const stoneLabel = /^(không|không đính đá)$/iu.test(stone || "")
    ? "Không đính đá"
    : stone || "Chưa xác định";
  const material = product.material?.trim().replace(/^vàng vàng\b/iu, "Vàng");
  const specs = [
    ["Loại trang sức", product.category],
    [
      product.isIllustrative && product.slug === "trang-suc-0013"
        ? "Chất liệu khóa"
        : "Chất liệu",
      material || "Chưa xác định",
    ],
    ["Đá / điểm nhấn", stoneLabel],
    ["Kiểu nhẫn", product.ringStyle],
    ["Dáng đá", product.shape && shapeLabels[product.shape]],
    [
      "Thông số carat",
      typeof product.carat === "number" && product.carat > 0
        ? `${product.carat.toLocaleString("vi-VN")} ct`
        : "",
    ],
    [
      isRing
        ? "Kích cỡ ni Việt Nam"
        : lengthCategory
          ? "Chiều dài tùy chọn"
          : "Kích cỡ tùy chọn",
      sizes.join(" · "),
    ],
    ["Cá nhân hóa", product.engravingAllowed ? "Có hỗ trợ khắc" : ""],
  ];

  return (
    <section
      className="pd-services pd-information"
      aria-labelledby="product-information-title"
    >
      <h2 id="product-information-title">Thông tin sản phẩm</h2>
      <div className="pd-information-body">
        {description && (
          <div className="pd-information-description">
            <h3>Thiết kế</h3>
            <p>{description}</p>
          </div>
        )}
        <dl className="product-specs pd-information-specs">
          {specs.map(([label, value]) =>
            value ? (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ) : null,
          )}
        </dl>
      </div>
      <div className="pd-information-support">
        {product.isIllustrative && (
          <p>
            Ảnh và thông số thương mại dùng để minh họa.
            {product.imageSource?.startsWith(
              "https://commons.wikimedia.org/wiki/",
            ) && (
              <>
                {" "}
                <a href={product.imageSource}>Nguồn ảnh và giấy phép</a>.
              </>
            )}
          </p>
        )}
        <Link to="/jewelry-care">Hướng dẫn bảo quản trang sức</Link>
      </div>
    </section>
  );
}
