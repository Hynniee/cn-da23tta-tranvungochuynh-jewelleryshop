import { PRICE_BINS, PRICE_STEP } from "../lib/catalogFilters";
import { SlidersHorizontal } from "lucide-react";

type Props = {
  prices: number[];
  ceiling: number;
  minPrice: number;
  sizes: string[];
  occasions: string[];
  categories: string[];
  materials: string[];
  stones: string[];
  params: URLSearchParams;
  maxPrice: number;
  change: (key: string, value: string) => void;
  toggle: (key: string, value: string) => void;
  reset: () => void;
};
export default function CatalogFilters({
  prices,
  ceiling: scaleMax,
  minPrice,
  sizes,
  occasions,
  categories,
  materials,
  stones,
  params,
  maxPrice,
  change,
  toggle,
  reset,
}: Props) {
  const bins = Array<number>(PRICE_BINS).fill(0);
  for (const price of prices)
    bins[
      Math.max(
        0,
        Math.min(
          PRICE_BINS - 1,
          Math.ceil(price / (scaleMax / PRICE_BINS)) - 1,
        ),
      )
    ]++;
  const peak = Math.max(...bins, 1);
  return (
    <>
      <div className="filter-head">
        <b>
          <SlidersHorizontal size={15} /> BỘ LỌC
        </b>
        <button onClick={reset}>Đặt lại</button>
      </div>
      <label className="availability">
        <input
          type="checkbox"
          checked={params.get("stock") === "available"}
          onChange={(e) => change("stock", e.target.checked ? "available" : "")}
        />{" "}
        Chỉ xem sản phẩm còn hàng
      </label>
      <Filter
        title="DANH MỤC"
        values={categories.map((value) => ({ value, label: value }))}
        selected={params.getAll("category")}
        onToggle={(value) =>
          change("category", params.get("category") === value ? "" : value)
        }
      />
      <Filter
        title="CHẤT LIỆU KIM LOẠI"
        values={materials.map((value) => ({ value, label: value }))}
        selected={params.getAll("material")}
        onToggle={(value) => toggle("material", value)}
      />
      <Filter
        title="LOẠI ĐÁ / ĐIỂM NHẤN"
        values={stones.map((value) => ({ value, label: value }))}
        selected={params.getAll("stone")}
        onToggle={(value) =>
          change("stone", params.get("stone") === value ? "" : value)
        }
      />
      <div className="filter-block budget-block">
        <b>
          <label htmlFor="budget-max">KHOẢNG GIÁ</label>
        </b>
        <div className="price-bars" aria-label="Phân bố giá sản phẩm">
          {bins.map((count, i) => {
            const ceiling = Math.floor(((i + 1) * scaleMax) / PRICE_BINS);
            const label =
              count +
              " sản phẩm · đến " +
              ceiling.toLocaleString("vi-VN") +
              "₫";
            return (
              <button
                key={i}
                title={label}
                aria-label={label}
                disabled={ceiling < minPrice}
                onClick={() => change("maxPrice", String(ceiling))}
                style={{
                  height: count
                    ? Math.max(6, Math.sqrt(count / peak) * 100) + "%"
                    : "2px",
                  background:
                    count > 0 &&
                    ceiling >= minPrice &&
                    (i * scaleMax) / PRICE_BINS < maxPrice
                      ? "#99713e"
                      : "#ddd6cc",
                }}
              />
            );
          })}
        </div>
        <div className="budget-labels">
          <label htmlFor="budget-min" className="budget-row">
            Từ <strong>{minPrice.toLocaleString("vi-VN")}₫</strong>
          </label>
          <label htmlFor="budget-max" className="budget-row">
            Đến <strong>{maxPrice.toLocaleString("vi-VN")}₫</strong>
          </label>
        </div>
        <div className="budget-range">
          <div className="budget-track">
            <span
              style={{
                left: (minPrice / scaleMax) * 100 + "%",
                right: (1 - maxPrice / scaleMax) * 100 + "%",
              }}
            />
          </div>
          <input
            id="budget-min"
            aria-valuetext={minPrice.toLocaleString("vi-VN") + " đồng"}
            aria-label="Ngân sách tối thiểu"
            type="range"
            min="0"
            max={scaleMax}
            step={PRICE_STEP}
            value={minPrice}
            onChange={(e) =>
              change("minPrice", String(Math.min(+e.target.value, maxPrice)))
            }
          />
          <input
            aria-valuetext={maxPrice.toLocaleString("vi-VN") + " đồng"}
            id="budget-max"
            aria-label="Ngân sách tối đa"
            type="range"
            min="0"
            max={scaleMax}
            step={PRICE_STEP}
            value={maxPrice}
            onChange={(e) =>
              change("maxPrice", String(Math.max(+e.target.value, minPrice)))
            }
          />
        </div>
      </div>
      {sizes.length > 0 && (
        <Filter
          title="KÍCH CỠ CÒN HÀNG"
          values={sizes.map((value) => ({ value, label: value }))}
          selected={params.getAll("size")}
          onToggle={(v) => toggle("size", v)}
        />
      )}
      {occasions.length > 0 && (
        <Filter
          title="DỊP SỬ DỤNG"
          values={occasions.map((value) => ({ value, label: value }))}
          selected={params.getAll("occasion")}
          onToggle={(v) => toggle("occasion", v)}
        />
      )}
    </>
  );
}
function Filter({
  title,
  values,
  selected,
  onToggle,
}: {
  title: string;
  values: { value: string; label: string }[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <details
      className="filter-block"
      open={title === "DANH MỤC" || selected.length > 0}
    >
      <summary>
        {title}
        {selected.length ? " (" + selected.length + ")" : ""}
      </summary>
      {values.map(({ value, label }) => (
        <label key={value}>
          <input
            type="checkbox"
            checked={selected.includes(value)}
            onChange={() => onToggle(value)}
          />
          <span>{label}</span>
        </label>
      ))}
    </details>
  );
}
