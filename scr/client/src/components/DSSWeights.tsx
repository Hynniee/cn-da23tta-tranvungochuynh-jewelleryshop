import { useRef } from "react";
export const defaultWeights = {
  category: 25,
  material: 20,
  price: 20,
  style: 15,
  occasion: 15,
  rating: 5,
};
const labels: Record<string, string> = {
  category: "Loại trang sức",
  material: "Chất liệu",
  price: "Ngân sách",
  style: "Phong cách",
  occasion: "Dịp sử dụng",
  rating: "Đánh giá",
  carat: "Carat",
  cut: "Giác cắt",
  color: "Màu",
  clarity: "Độ tinh khiết",
};
function distribute(weights: Record<string, number>, total: number) {
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  const keys = Object.keys(weights);
  const shares = keys.map((key) => {
    const exact = sum ? (weights[key] * total) / sum : total / keys.length;
    return {
      key,
      whole: Math.floor(exact),
      fraction: exact - Math.floor(exact),
    };
  });
  const remaining = total - shares.reduce((n, s) => n + s.whole, 0);
  const result = Object.fromEntries(shares.map((s) => [s.key, s.whole]));
  for (const { key } of shares
    .sort((a, b) => b.fraction - a.fraction)
    .slice(0, remaining))
    result[key]++;
  return result;
}

export default function DSSWeights({
  weights,
  onChange,
}: {
  weights: Record<string, number>;
  onChange: (weights: Record<string, number>) => void;
}) {
  const percentages = distribute(weights, 100);
  // Keep the original proportions throughout a drag, even after crossing 100%.
  const baseline = useRef<Record<string, number> | null>(null);
  function adjust(key: string, value: number) {
    const others = { ...(baseline.current ?? percentages) };
    delete others[key];
    onChange({
      ...percentages,
      ...distribute(others, 100 - value),
      [key]: value,
    });
  }
  return (
    <fieldset className="dss-weights">
      <legend>Mức ưu tiên các tiêu chí</legend>
      <p>
        Kéo một thanh để các thanh còn lại tự cân bằng về tổng 100%. Tiêu chí ở
        0% không đóng góp vào điểm.
      </p>
      <div className="decision-controls">
        {Object.entries(percentages).map(([key, value]) => (
          <label key={key}>
            {labels[key]} ({percentages[key]}%)
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              aria-label={`Trọng số ${labels[key]}`}
              value={value}
              aria-valuetext={`${value}%`}
              onPointerDown={(event) => {
                baseline.current = percentages;
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onLostPointerCapture={() => {
                baseline.current = null;
              }}
              onKeyDown={(event) => {
                if (!event.repeat) baseline.current = percentages;
              }}
              onKeyUp={() => {
                baseline.current = null;
              }}
              onBlur={() => {
                baseline.current = null;
              }}
              onChange={(event) => adjust(key, Number(event.target.value))}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
