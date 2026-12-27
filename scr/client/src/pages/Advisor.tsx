import { sendOnEnter } from "../lib/sendOnEnter";
import Image from "../components/Image";
import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Gem,
  RotateCcw,
  Sparkles,
  SlidersHorizontal,
  ArrowUpRight,
} from "lucide-react";
import { useAdvisorConversation } from "../controllers/useAdvisorConversation";
import DSSWeights, { defaultWeights } from "../components/DSSWeights";
import ProductComparison from "../components/ProductComparison";
export default function Advisor() {
  const [message, setMessage] = useState("");
  const [manual, setManual] = useState(false),
    [weights, setWeights] = useState<Record<string, number>>(defaultWeights);
  const { data, busy, error, send, reset } = useAdvisorConversation();
  const savedWeights =
    data?.mode === "advisor" ? data.intent.weights : undefined;
  useEffect(() => {
    setManual(Boolean(savedWeights));
    setWeights(
      savedWeights
        ? Object.fromEntries(
            Object.keys(defaultWeights).map((key) => [
              key,
              savedWeights[key] ?? 0,
            ]),
          )
        : { ...defaultWeights },
    );
  }, [data?.conversationId, savedWeights]);
  const ranked = data?.products.filter((p) => p.scoreParts?.length) ?? [];
  const leader = ranked[0];
  const autoWeights: Record<string, number> = data?.automaticWeights
    ? Object.fromEntries(
        Object.entries(data.automaticWeights).map(([k, v]) => [k, v * 100]),
      )
    : leader && !savedWeights
      ? Object.fromEntries(
          leader.scoreParts.map((part: any) => [
            part.criterion,
            part.weight * 100,
          ]),
        )
      : defaultWeights;
  const active = manual ? weights : autoWeights;
  const changed =
    Boolean(savedWeights) !== manual ||
    (manual &&
      Object.keys(weights).some((key) => weights[key] !== savedWeights?.[key]));
  const rerank = !message.trim() && !!leader && changed;
  const names: Record<string, string> = {
    category: "Loại",
    material: "Chất liệu",
    stone: "Đá",
    excludeStone: "Không chọn",
    style: "Phong cách",
    occasion: "Dịp",
    budgetTarget: "Mục tiêu",
    color: "Màu",
    size: "Kích cỡ",
    gender: "Giới tính",
    excludeMaterial: "Loại trừ",
    budgetMin: data?.intent.exclusiveMin ? "Trên" : "Từ",
    budgetMax: data?.intent.exclusiveMax ? "Dưới" : "Tối đa",
    targetCarat: "Carat",
  };
  const filters = Object.entries(data?.intent || {}).filter(
    ([key, value]) => names[key] && value != null,
  );
  for (const key of [
    "category",
    "material",
    "gender",
    "color",
    "stone",
    "style",
    "occasion",
    "size",
  ]) {
    const slot = data?.intent?.slots?.[key];
    if (!slot) continue;
    if (slot.values?.length && data?.intent[key] == null)
      filters.push([key, slot.values.join(" hoặc ")]);
    if (slot.strength === "PREFERRED") names[key] += " ưu tiên";
    if (slot.strength === "INFERRED") names[key] += " dự đoán";
    if (slot.excluded?.length) {
      const excluded = "exclude" + key[0].toUpperCase() + key.slice(1);
      names[excluded] = "Loại trừ";
      const existing = filters.find(([k]) => k === excluded);
      if (existing) existing[1] = slot.excluded.join(", ");
      else filters.push([excluded, slot.excluded.join(", ")]);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await send(
        rerank ? "Xếp hạng lại theo mức ưu tiên mới" : message,
        manual ? weights : null,
        undefined,
        rerank,
      );
      setMessage("");
    } catch {
      /* Error is displayed beside the form. */
    }
  }
  return (
    <main className="advisor-page mira-studio">
      <header className="studio-head">
        <div>
          <span className="studio-kicker">MIRA · Tư vấn lựa chọn</span>
          <h1>So sánh & điều chỉnh tiêu chí</h1>
          <p>Chọn điều bạn coi trọng để xem mẫu trang sức nào phù hợp nhất.</p>
        </div>
        <div className="studio-actions">
          <Link to="/diamond-dss">
            <Gem size={16} /> Kim cương 4Cs
          </Link>
          <button
            disabled={busy}
            onClick={() => {
              reset();
              setManual(false);
              setWeights(defaultWeights);
              setMessage("");
            }}
          >
            <RotateCcw size={15} /> Bắt đầu lại
          </button>
        </div>
      </header>
      <form className="advisor-workspace studio-grid" onSubmit={submit}>
        <section className="advisor-box studio-card">
          <span className="studio-kicker">01 · Nhu cầu</span>
          <h2>
            <label htmlFor="advisor-message">Bạn đang tìm món gì?</label>
          </h2>
          {filters.length > 0 && (
            <div className="advisor-criteria">
              {filters.map(([key, value]) => (
                <span key={key}>
                  {names[key]}:{" "}
                  {key.startsWith("budget")
                    ? Number(value).toLocaleString("vi-VN") + "₫"
                    : String(value)}
                </span>
              ))}
            </div>
          )}
          <div className="advisor-feedback" role="status">
            {data?.answer && <p>{data.answer}</p>}
          </div>
          <textarea
            id="advisor-message"
            onKeyDown={sendOnEnter}
            aria-label="Nhu cầu tư vấn trang sức"
            placeholder={
              filters.length
                ? "Ví dụ: Giảm ngân sách xuống 5 triệu, ưu tiên phong cách tối giản"
                : "Ví dụ: Mình tìm nhẫn bạc dưới 2 triệu, kiểu tối giản để đeo hằng ngày."
            }
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            maxLength={2000}
            required={!rerank}
          />
          <small>Enter để gửi · Shift + Enter để xuống dòng</small>
          <button
            type="submit"
            className="studio-submit"
            disabled={
              busy ||
              (!message.trim() && !rerank) ||
              (manual && !Object.values(weights).some((v) => v > 0))
            }
          >
            <Sparkles size={16} />
            {busy ? "ĐANG PHÂN TÍCH…" : rerank ? "XẾP HẠNG LẠI" : "GỬI NHU CẦU"}
          </button>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </section>
        <section className="studio-card studio-controls">
          <div className="studio-row">
            <span className="studio-kicker">02 · Mức ưu tiên</span>
            <SlidersHorizontal size={18} />
          </div>
          <h2>Điều gì quan trọng với bạn?</h2>
          {data?.mode === "diamond" ? (
            <Link to="/diamond-dss">Điều chỉnh trọng số kim cương 4Cs →</Link>
          ) : (
            <>
              <DSSWeights
                weights={active}
                onChange={(next) => {
                  setWeights(next);
                  setManual(true);
                }}
              />
              <div className="studio-row">
                <small>
                  {manual
                    ? "Đang tùy chỉnh"
                    : leader
                      ? "Theo nhu cầu đã gửi"
                      : "Mức mặc định"}
                </small>
                <button
                  type="button"
                  disabled={!manual || busy}
                  onClick={() => {
                    setWeights(defaultWeights);
                    setManual(false);
                  }}
                >
                  Dùng mức tự động
                </button>
              </div>
            </>
          )}
        </section>
      </form>
      {!!data?.products?.length && (
        <section className="smart-result advisor-products-result">
          <span className="studio-kicker">03 · Kết quả</span>
          <h2>
            {!leader
              ? "Mẫu đang xem"
              : data.alternativeProducts
                ? "Mẫu thay thế trong ngân sách"
                : `${data.products.length} lựa chọn theo điểm DSS`}
          </h2>
          {leader && changed && (
            <p role="status">
              Mức ưu tiên đã thay đổi. Nhấn “Xếp hạng lại” để cập nhật điểm và
              thứ tự.
            </p>
          )}
          {leader &&
            data.intent.budgetMax > 0 &&
            !data.intent.budgetMin &&
            !data.intent.budgetTarget &&
            !data.intent.optimization && (
              <p>
                Với ngân sách tối đa{" "}
                {Number(data.intent.budgetMax).toLocaleString("vi-VN")} ₫, mẫu
                càng tiết kiệm càng được nhiều điểm ngân sách. Trọng số 0% sẽ
                loại điểm này khỏi tổng.
              </p>
            )}
          {leader && !data.alternativeProducts && (
            <div className="studio-verdict">
              <div>
                <span className="studio-kicker">Mức phù hợp</span>
                <strong>{leader.dssScore}/100</strong>
              </div>
              <div>
                <b>{leader.name}</b>
                <p>
                  {ranked.length === 1
                    ? "Chỉ có một mẫu trong kết quả này."
                    : "Mẫu xếp đầu trong nhóm được đề xuất."}{" "}
                  Điểm đóng góp theo từng tiêu chí
                </p>
                <div className="studio-parts">
                  {leader.scoreParts.map((p: any) => (
                    <span key={p.criterion}>
                      {p.label} <b>+{Number(p.contribution.toFixed(1))}</b>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
          <Link className="studio-link" to="/support">
            Hỏi thêm nhân viên MIRA <ArrowUpRight size={16} />
          </Link>
          <div className="smart-products">
            {data.products.map((product: any) => (
              <article key={product._id}>
                <Link to={`/product/${product.slug}`}>
                  <Image
                    src={product.images?.[0] || "/placeholder.svg"}
                    alt={product.name}
                  />
                  <b>{product.name}</b>
                  <span>
                    {[product.material, product.stone]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span>
                    {Number(
                      product.priceVND ?? product.salePrice ?? product.price,
                    ).toLocaleString("vi-VN")}
                    ₫{product.priceUnit === "cặp" ? "/cặp" : ""}
                  </span>
                  {product.dssScore != null && (
                    <>
                      <strong>{product.dssScore}/100 điểm DSS</strong>
                      <meter
                        aria-label="Điểm phù hợp"
                        min={0}
                        max={100}
                        value={product.dssScore}
                      />
                    </>
                  )}
                </Link>
              </article>
            ))}
          </div>
          <ProductComparison products={data.products} />
        </section>
      )}
      {!!data?.diamonds?.length && (
        <section className="smart-result">
          <h2>Top-{data.diamonds.length} kim cương</h2>
          <div className="diamond-table">
            {data.diamonds.map((diamond: any) => (
              <article key={diamond._id}>
                <Link to={`/diamond/${diamond._id}`}>
                  <b>{diamond.code}</b>
                </Link>
                <span>
                  {diamond.carat} ct · {diamond.cut} · {diamond.color} ·{" "}
                  {diamond.clarity}
                </span>
                <span>{Number(diamond.price).toLocaleString("vi-VN")}₫</span>
                <strong>{diamond.score}/100</strong>
                <Link to={`/diamond/${diamond._id}`}>Xem chi tiết →</Link>
              </article>
            ))}
          </div>
          <ProductComparison products={data.diamonds} diamond />
        </section>
      )}
    </main>
  );
}
