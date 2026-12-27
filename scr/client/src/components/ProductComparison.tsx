import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
export default function ProductComparison({
  products,
  diamond = false,
}: {
  products: any[];
  diamond?: boolean;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const identity = products.map((product) => product._id).join(",");
  useEffect(() => {
    const available = new Set(identity.split(","));
    setSelected((ids) => ids.filter((id) => available.has(id)));
  }, [identity]);
  const rows = products.filter((product) =>
    selected.includes(String(product._id)),
  );
  const fields = diamond
    ? ["carat", "cut", "color", "clarity"]
    : ["category", "material", "stone", "style", "occasion"];
  const labels: Record<string, string> = {
    category: "Danh mục",
    material: "Chất liệu",
    stone: "Loại đá",
    style: "Phong cách",
    occasion: "Dịp sử dụng",
    carat: "Carat",
    cut: "Giác cắt",
    color: "Màu",
    clarity: "Độ tinh khiết",
  };
  if (products.length < 2) return null;
  const price = (p: any) => Number(p.priceVND ?? p.salePrice ?? p.price);
  const best = [...rows].sort(
    (a, b) => (b.dssScore ?? 0) - (a.dssScore ?? 0),
  )[0];
  const lowest = rows.reduce((a, b) => (price(b) < price(a) ? b : a), best);
  const savings = best ? price(best) - price(lowest) : 0;
  return (
    <section className="product-comparison" aria-label="So sánh sản phẩm">
      <h3>So sánh lựa chọn</h3>
      <div className="comparison-toolbar">
        <p>Chọn từ 2 đến 4 mẫu để đối chiếu giá, thông số và điểm DSS.</p>
        <span role="status">Đã chọn {rows.length}/4</span>
        {rows.length > 0 && (
          <button type="button" onClick={() => setSelected([])}>
            Bỏ chọn tất cả
          </button>
        )}
      </div>
      <div className="comparison-choices">
        {products.map((product) => (
          <label key={product._id}>
            <input
              type="checkbox"
              checked={selected.includes(String(product._id))}
              disabled={
                selected.length >= 4 && !selected.includes(String(product._id))
              }
              onChange={(event) => {
                const checked = event.currentTarget.checked;
                setSelected((previous) =>
                  checked
                    ? [...previous, String(product._id)]
                    : previous.filter((id) => id !== String(product._id)),
                );
              }}
            />
            {product.name || product.code}
          </label>
        ))}
      </div>
      {rows.length >= 2 && !diamond && best.dssScore != null && (
        <div className="studio-tradeoff">
          <b>
            {best.name} · {best.dssScore}/100
          </b>
          <p>
            {rows.every((p) => price(p) === price(best)) ? (
              "Các mẫu có cùng giá. Bạn có thể đối chiếu điểm từng tiêu chí bên dưới để chọn thiết kế phù hợp."
            ) : savings > 0 ? (
              <>
                Nếu chọn <strong>{lowest.name}</strong>, bạn tiết kiệm{" "}
                {savings.toLocaleString("vi-VN")}₫
                {best.dssScore === lowest.dssScore
                  ? " và vẫn giữ cùng mức điểm hiển thị."
                  : ` nhưng điểm phù hợp giảm ${best.dssScore - lowest.dssScore} điểm.`}
              </>
            ) : (
              "Mẫu này vừa đứng đầu về độ phù hợp vừa có giá thấp nhất trong nhóm bạn chọn."
            )}
          </p>
          <Link
            to="/support"
            state={{ selectedProducts: rows.map((p) => p._id) }}
          >
            Hỏi nhân viên về {rows.length} mẫu này →
          </Link>
        </div>
      )}
      {rows.length >= 2 && (
        <div
          className="decision-table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Bảng so sánh lựa chọn"
        >
          <table className="decision-table">
            <caption>Thông số và đóng góp tiêu chí vào điểm xếp hạng</caption>
            <thead>
              <tr>
                <th scope="col">Tiêu chí</th>
                {rows.map((product) => (
                  <th key={product._id} scope="col">
                    <Link
                      to={
                        diamond && !product.slug
                          ? `/diamond/${product._id}`
                          : `/product/${product.slug}`
                      }
                    >
                      {product.name || product.code}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Giá hiện tại</th>
                {rows.map((product) => (
                  <td key={product._id}>
                    {price(product).toLocaleString("vi-VN")}₫
                    {product.priceUnit === "cặp" ? "/cặp" : ""}
                  </td>
                ))}
              </tr>
              {fields.map((field) => (
                <tr key={field}>
                  <th scope="row">{labels[field]}</th>
                  {rows.map((product) => (
                    <td key={product._id}>
                      {Array.isArray(product[field])
                        ? product[field].join(", ")
                        : (product[field] ?? "Chưa có thông tin")}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <th scope="row">Điểm DSS</th>
                {rows.map((product) => (
                  <td key={product._id}>
                    <strong>
                      {product.dssScore != null || product.score != null
                        ? (product.dssScore ?? product.score) + "/100"
                        : "Chưa chấm điểm"}
                    </strong>
                  </td>
                ))}
              </tr>
              {(rows[0].scoreParts || []).map((part: any) => (
                <tr key={part.criterion}>
                  <th scope="row">
                    {labels[part.criterion] || part.label}
                    <br />
                    <small>Trọng số {Math.round(part.weight * 100)}%</small>
                  </th>
                  {rows.map((product) => {
                    const p = product.scoreParts?.find(
                      (entry: any) => entry.criterion === part.criterion,
                    );
                    return (
                      <td key={product._id}>
                        {p
                          ? `${Math.round(p.value * 100)}/100 → ${p.contribution.toFixed(1)} điểm`
                          : "—"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
