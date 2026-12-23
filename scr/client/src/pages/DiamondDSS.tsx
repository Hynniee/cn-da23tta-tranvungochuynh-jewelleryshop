import { FormEvent, useState } from "react";
import { request } from "../lib/api";
import DSSWeights from "../components/DSSWeights";
import ProductComparison from "../components/ProductComparison";
import { Link } from "react-router-dom";

const presets = [
  {
    label: "Mặc định",
    weights: { carat: 40, cut: 30, color: 20, clarity: 10 },
  },
  {
    label: "Ưu tiên carat",
    weights: { carat: 55, cut: 15, color: 15, clarity: 15 },
  },
  {
    label: "Ưu tiên giác cắt",
    weights: { carat: 15, cut: 55, color: 15, clarity: 15 },
  },
  {
    label: "Ưu tiên màu",
    weights: { carat: 15, cut: 15, color: 55, clarity: 15 },
  },
  {
    label: "Ưu tiên độ tinh khiết",
    weights: { carat: 15, cut: 15, color: 15, clarity: 55 },
  },
];

type RankedDiamond = {
  _id: string;
  code: string;
  carat: number;
  cut: string;
  color: string;
  clarity: string;
  price: number;
  score: number;
  scoreParts: {
    criterion: string;
    label: string;
    weight: number;
    contribution: number;
  }[];
};

const format = (value: number) => value.toLocaleString("vi-VN");

export default function DiamondDSS() {
  const [weights, setWeights] = useState<Record<string, number>>(
    presets[0].weights,
  );
  const [limit, setLimit] = useState(5);
  const [budget, setBudget] = useState("170000000");
  const [carat, setCarat] = useState("1");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const criteria = {
    budgetMax: Number(budget),
    targetCarat: Number(carat),
    weights,
    limit,
  };
  const query = JSON.stringify(criteria);
  const [result, setResult] = useState<{
    query: string;
    criteria: typeof criteria;
    rows: RankedDiamond[];
  } | null>(null);
  const rows = result?.rows ?? [];
  async function run(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const rows: RankedDiamond[] = await request("/diamonds/rank", {
        method: "POST",
        body: query,
      });
      setResult({ query, criteria, rows });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể xếp hạng");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="smart-page">
      <header>
        <span>SO SÁNH KIM CƯƠNG</span>
        <h1>Chọn kim cương theo 4Cs</h1>
        <p>
          Điều chỉnh mức ưu tiên 4Cs và so sánh các lựa chọn trong ngân sách của
          bạn
        </p>
      </header>
      <form className="dss-form" onSubmit={run}>
        <label>
          Ngân sách tối đa
          <input
            type="number"
            min="1"
            required
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
        </label>
        <label>
          Carat mong muốn
          <input
            type="number"
            min="0.01"
            required
            step="0.01"
            value={carat}
            onChange={(e) => setCarat(e.target.value)}
          />
        </label>
        <label>
          Số lựa chọn Top-K
          <select
            aria-label="Số lựa chọn Top-K"
            value={limit}
            onChange={(event) => setLimit(Number(event.target.value))}
          >
            {[3, 5, 10].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <div
          className="diamond-presets"
          role="group"
          aria-label="Mức ưu tiên có sẵn"
        >
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              aria-pressed={Object.entries(preset.weights).every(
                ([key, value]) => weights[key] === value,
              )}
              onClick={() => setWeights(preset.weights)}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <DSSWeights weights={weights} onChange={setWeights} />
        <button
          disabled={busy || !Object.values(weights).some((value) => value > 0)}
        >
          {busy ? "ĐANG XẾP HẠNG..." : "XẾP HẠNG"}
        </button>
      </form>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <section
        className="diamond-results"
        aria-label="Kết quả xếp hạng"
        aria-busy={busy}
      >
        <div role="status">
          {result && (
            <>
              <h2>
                {rows.length
                  ? `${rows.length} lựa chọn trong ngân sách`
                  : "Chưa có kim cương còn hàng trong ngân sách này"}
              </h2>
              <p>
                Ngân sách tối đa {format(result.criteria.budgetMax)} ₫ · Mục
                tiêu {format(result.criteria.targetCarat)} ct
              </p>
              {result.query !== query && (
                <p>Tiêu chí đã thay đổi. Bấm Xếp hạng để cập nhật kết quả.</p>
              )}
            </>
          )}
        </div>
        {!!rows.length && (
          <p>
            Điểm trên 100 thể hiện mức phù hợp theo trọng số 4Cs. Carat càng gần
            mục tiêu thì điểm carat càng cao.
          </p>
        )}
        <div className="diamond-table">
          {rows.map((d, index) => (
            <article key={d._id}>
              <Link to={`/diamond/${d._id}`}>
                <b>
                  #{index + 1} · {d.code}
                </b>
              </Link>
              <span>{format(d.carat)} ct</span>
              <span>Giác cắt: {d.cut}</span>
              <span>Màu: {d.color}</span>
              <span>Độ tinh khiết: {d.clarity}</span>
              <span>{format(d.price)} ₫</span>
              <strong>{d.score}/100 điểm</strong>
              <Link to={`/diamond/${d._id}`}>Xem chi tiết →</Link>
              <details className="diamond-score-details">
                <summary>Đóng góp từng tiêu chí</summary>
                <ul>
                  {d.scoreParts.map((part) => (
                    <li key={part.criterion}>
                      {part.label} ({format(Math.round(part.weight * 100))}%
                      trọng số) · {format(Number(part.contribution.toFixed(1)))}{" "}
                      điểm
                    </li>
                  ))}
                </ul>
              </details>
            </article>
          ))}
        </div>
        <ProductComparison products={rows} diamond />
      </section>
    </main>
  );
}
