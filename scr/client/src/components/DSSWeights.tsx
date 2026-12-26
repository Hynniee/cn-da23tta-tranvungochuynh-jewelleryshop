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
export default function DSSWeights({
  weights,
  onChange,
}: {
  weights: Record<string, number>;
  onChange: (weights: Record<string, number>) => void;
}) {
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  // Allocate the rounding remainder so the displayed shares always add up to 100.
  const shares = Object.entries(weights).map(([key, value]) => {
    const exact = sum ? (value * 100) / sum : 0;
    return {
      key,
      whole: Math.floor(exact),
      fraction: exact - Math.floor(exact),
    };
  });
  const remaining = sum
    ? 100 - shares.reduce((n, item) => n + item.whole, 0)
    : 0;
  const percentages = Object.fromEntries(
    shares
      .sort((a, b) => b.fraction - a.fraction)
      .map((item, index) => [item.key, item.whole + Number(index < remaining)]),
  );
  return (
    <fieldset className="dss-weights">
      <legend>Mức ưu tiên các tiêu chí</legend>
      <p>
        Hệ thống chuẩn hóa tổng trọng số về 100%. Kéo về 0 để tiêu chí đó không
        đóng góp vào điểm.
      </p>
      <div className="decision-controls">
        {Object.entries(weights).map(([key, value]) => (
          <label key={key}>
            {labels[key]} ({percentages[key]}%)
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              aria-label={`Trọng số ${labels[key]}`}
              value={value}
              onChange={(event) =>
                onChange({ ...weights, [key]: Number(event.target.value) })
              }
            />
          </label>
        ))}
      </div>
      {!sum && (
        <p role="alert">Cần ít nhất một tiêu chí có mức ưu tiên lớn hơn 0</p>
      )}
    </fieldset>
  );
}
