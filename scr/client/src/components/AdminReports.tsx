import { useEffect, useId, useState, type ReactNode } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  RefreshCw,
} from "lucide-react";
import { Link } from "react-router-dom";
import Image from "./Image";
import { request } from "../lib/api";
import "../admin-reports.css";

type Day = {
  date: string;
  revenue: number;
  orders: number;
  paidOrders: number;
  units: number;
  average: number;
  single: number;
  repeat: number;
};
type Product = {
  _id: string;
  name: string;
  image?: string;
  revenue: number;
  quantity: number;
  orders: number;
};
type Report = {
  current: Day[];
  previous: Day[];
  inventory: { units: number; value: number };
  bestSellers: { revenue: Product[]; quantity: Product[]; orders: Product[] };
};

function downloadReport(days: Day[], includeShowcase: boolean) {
  if (!days.length) return;
  const csv = [
    "Ngày,Doanh thu thuần,Số đơn,Đơn đã thanh toán,Sản phẩm đã bán,Giá trị đơn trung bình",
    ...days.map((d) =>
      [
        d.date,
        d.revenue,
        d.orders,
        d.paidOrders,
        d.units,
        Math.round(d.average),
      ].join(","),
    ),
  ].join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download =
    (includeShowcase ? "MIRA-co-du-lieu-mau-" : "MIRA-") +
    days[0].date +
    "-" +
    days[days.length - 1].date +
    ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const metrics = [
  { key: "revenue", label: "Doanh thu thuần", currency: true },
  { key: "orders", label: "Đơn hàng", currency: false },
  { key: "average", label: "Giá trị đơn trung bình", currency: true },
  { key: "units", label: "Sản phẩm đã bán", currency: false },
] as const;
type Metric = (typeof metrics)[number];
const periods = [
  ["today", "Hôm nay"],
  ["week", "Tuần này"],
  ["month", "Tháng này"],
  ["7", "7 ngày qua"],
  ["30", "30 ngày qua"],
  ["90", "90 ngày qua"],
];
const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("vi-VN", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const format = (value: number, currency: boolean) =>
  number.format(value) + (currency ? " ₫" : "");
const shortDate = (date: string) =>
  date.slice(5).split("-").reverse().join("/");
const fullDate = (date: string) => date.split("-").reverse().join("/");
const summarize = (days: Day[]) => {
  const totals = days.reduce(
    (sum, day) => ({
      revenue: sum.revenue + day.revenue,
      orders: sum.orders + day.orders,
      paidOrders: sum.paidOrders + day.paidOrders,
      units: sum.units + day.units,
    }),
    { revenue: 0, orders: 0, paidOrders: 0, units: 0 },
  );
  return {
    ...totals,
    average: totals.paidOrders ? totals.revenue / totals.paidOrders : 0,
  };
};

type Series = { label: string; days: Day[]; field: Exclude<keyof Day, "date"> };

function Trend({ series, currency }: { series: Series[]; currency: boolean }) {
  const captionId = useId();
  const days = series[0].days;
  const [selected, setSelected] = useState(days.length - 1);
  const index = Math.min(selected, days.length - 1);
  const peak = Math.max(
    1,
    ...series.flatMap(({ days, field }) => days.map((day) => day[field])),
  );
  const scale = 10 ** Math.floor(Math.log10(peak / 4));
  const step = Math.max(1, Math.ceil(peak / 4 / scale) * scale);
  const max = step * 4;
  const x = (i: number) =>
    days.length === 1 ? 500 : 12 + (i * 976) / (days.length - 1);
  const y = (value: number) => 184 - (176 * value) / max;
  const ticks = [
    ...new Set([
      0,
      Math.round((days.length - 1) / 3),
      Math.round((2 * (days.length - 1)) / 3),
      days.length - 1,
    ]),
  ];

  return (
    <div className="mira-report-trend">
      <div className="mira-report-readout" id={captionId}>
        {series.map(({ label, days, field }, seriesIndex) => (
          <span key={label}>
            <i className={seriesIndex ? "is-secondary" : ""} />
            <span>
              {label} · {fullDate(days[index].date)}
            </span>
            <b>{format(days[index][field], currency)}</b>
          </span>
        ))}
      </div>
      <div className="mira-report-plot">
        <div aria-hidden="true" className="mira-report-axis">
          {[4, 3, 2, 1, 0].map((tick) => (
            <span key={tick}>{compact.format(tick * step)}</span>
          ))}
        </div>
        <div className="mira-report-canvas">
          <svg
            viewBox="0 0 1000 192"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {[0, 1, 2, 3, 4].map((tick) => (
              <line
                key={tick}
                className="mira-report-gridline"
                x1="0"
                x2="1000"
                y1={y(step * tick)}
                y2={y(step * tick)}
              />
            ))}
            <line
              className="mira-report-guide"
              x1={x(index)}
              x2={x(index)}
              y1="8"
              y2="184"
            />
            {series.map(({ days, field, label }, seriesIndex) => (
              <g key={label} className={seriesIndex ? "is-secondary" : ""}>
                <polyline
                  className="mira-report-line"
                  points={days
                    .map((day, i) => `${x(i)},${y(day[field])}`)
                    .join(" ")}
                />
                <line
                  className="mira-report-point"
                  x1={x(index)}
                  x2={x(index)}
                  y1={y(days[index][field])}
                  y2={y(days[index][field]) + 0.01}
                />
              </g>
            ))}
          </svg>
          {days.length > 1 && (
            <input
              type="range"
              className="mira-report-scrubber"
              aria-label="Chọn ngày trong kỳ báo cáo"
              aria-valuetext={fullDate(days[index].date)}
              aria-describedby={captionId}
              min={0}
              max={days.length - 1}
              value={index}
              onChange={(event) => setSelected(Number(event.target.value))}
              onPointerMove={(event) => {
                if (event.pointerType !== "mouse" || event.buttons) return;
                const box = event.currentTarget.getBoundingClientRect();
                const fraction = (event.clientX - box.left) / box.width;
                setSelected(
                  Math.max(
                    0,
                    Math.min(
                      days.length - 1,
                      Math.round(fraction * (days.length - 1)),
                    ),
                  ),
                );
              }}
            />
          )}
        </div>
        <div className="mira-report-dates" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick}>{shortDate(days[tick].date)}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Comparison({ value, previous }: { value: number; previous: number }) {
  if (!previous)
    return (
      <small>{value ? "Kỳ trước bằng 0" : "Không đổi so với kỳ trước"}</small>
    );
  const delta = ((value - previous) / previous) * 100;
  const Icon = delta >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <small className={delta < 0 ? "mira-report-down" : "mira-report-up"}>
      <Icon size={14} aria-hidden="true" /> {delta > 0 ? "+" : ""}
      {delta.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% so với kỳ
      trước
    </small>
  );
}

export default function AdminReports({
  includeShowcase = false,
  overview = false,
  children,
}: {
  includeShowcase?: boolean;
  overview?: boolean;
  children?: ReactNode;
}) {
  const [period, setPeriod] = useState(overview ? "week" : "30");
  const [compare, setCompare] = useState(overview);
  const [metric, setMetric] = useState<Metric>(metrics[0]);
  const [rank, setRank] = useState<"revenue" | "quantity" | "orders">(
    includeShowcase ? "orders" : "revenue",
  );
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{
    key: string;
    data?: Report;
    error?: string;
  }>();
  const key = `${period}:${compare}:${revision}:${includeShowcase}`;

  useEffect(() => {
    const controller = new AbortController();
    void request(
      `/analytics/retail?period=${period}&compare=${Number(compare)}${includeShowcase ? "&includeShowcase=1" : ""}`,
      { signal: controller.signal },
    )
      .then((data: Report) => {
        if (!controller.signal.aborted) setState({ key, data });
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setState({ key, error: error.message });
      });
    return () => controller.abort();
  }, [period, compare, key]);

  const report = state?.key === key ? state.data : undefined;
  const error = state?.key === key ? state.error : undefined;
  const totals = summarize(report?.current ?? []);
  const previous = summarize(report?.previous ?? []);

  return (
    <div className="mira-reports">
      <section
        className="admin-card mira-report-overview"
        aria-labelledby="mira-report-title"
      >
        <div className="mira-report-heading">
          <div>
            <h2 id="mira-report-title">
              {overview ? "Kết quả bán hàng" : "Báo cáo bán hàng"}
            </h2>
            {report && (
              <p>
                {fullDate(report.current[0].date)} –{" "}
                {fullDate(report.current[report.current.length - 1].date)} · Giờ
                Việt Nam
              </p>
            )}
          </div>
          {!overview && report && (
            <button
              className="ui-secondary"
              onClick={() => downloadReport(report.current, includeShowcase)}
            >
              Tải báo cáo CSV
            </button>
          )}
          {overview ? (
            <Link className="mira-report-link" to="/admin?tab=analytics">
              Xem thống kê <ArrowRight size={16} />
            </Link>
          ) : (
            <button
              type="button"
              className="mira-report-link"
              onClick={() => setRevision((value) => value + 1)}
            >
              <RefreshCw size={16} /> Làm mới
            </button>
          )}
        </div>
        <div className="mira-report-controls">
          <label>
            Kỳ báo cáo
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            >
              {periods.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            So sánh
            <select
              value={Number(compare)}
              onChange={(event) => setCompare(event.target.value === "1")}
            >
              <option value={0}>Không so sánh</option>
              <option value={1}>Kỳ liền trước</option>
            </select>
          </label>
        </div>
        {error && (
          <p role="alert" className="mira-report-message">
            {error}{" "}
            <button
              type="button"
              onClick={() => setRevision((value) => value + 1)}
            >
              Thử lại
            </button>
          </p>
        )}
        {!report && !error && (
          <p role="status" className="mira-report-message">
            Đang tải báo cáo…
          </p>
        )}
        {report && (
          <>
            <div
              className="mira-report-metrics"
              aria-label="Chọn chỉ số biểu đồ"
            >
              {metrics.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={metric.key === item.key}
                  onClick={() => setMetric(item)}
                >
                  <span>{item.label}</span>
                  <strong>{format(totals[item.key], item.currency)}</strong>
                  {compare && (
                    <Comparison
                      value={totals[item.key]}
                      previous={previous[item.key]}
                    />
                  )}
                </button>
              ))}
            </div>
            <h3>{metric.label} theo thời gian</h3>
            <Trend
              key={key}
              currency={metric.currency}
              series={[
                { label: "Kỳ này", days: report.current, field: metric.key },
                ...(report.previous.length
                  ? [
                      {
                        label: "Kỳ trước",
                        days: report.previous,
                        field: metric.key,
                      },
                    ]
                  : []),
              ]}
            />
            <p className="mira-report-note">
              Doanh thu tính theo ngày tạo đơn đã thanh toán, chưa hủy, sau giảm
              giá và chưa gồm phí giao hàng. Số đơn tính mọi trạng thái.
            </p>
          </>
        )}
      </section>
      {children}
      {report && (
        <div
          className={
            overview ? "mira-report-details is-overview" : "mira-report-details"
          }
        >
          <section className="admin-card">
            <div className="mira-report-heading">
              <h3>Sản phẩm bán chạy</h3>
              <select
                aria-label="Xếp hạng sản phẩm theo"
                value={rank}
                onChange={(event) =>
                  setRank(
                    event.target.value === "orders"
                      ? "orders"
                      : event.target.value === "quantity"
                        ? "quantity"
                        : "revenue",
                  )
                }
              >
                <option value="revenue">Doanh số</option>
                <option value="quantity">Số lượng</option>
                <option value="orders">Số đơn</option>
              </select>
            </div>
            {report.bestSellers[rank].length ? (
              <ol className="mira-report-products">
                {report.bestSellers[rank].map((product) => (
                  <li key={product._id}>
                    <Image src={product.image || "/placeholder.svg"} alt="" />
                    <span>{product.name}</span>
                    <div>
                      <b>{format(product.revenue, true)}</b>
                      <small>
                        {rank === "orders"
                          ? format(product.orders, false) + " đơn"
                          : format(product.quantity, false) + " đã bán"}
                      </small>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mira-report-message">
                Chưa có sản phẩm bán trong kỳ.
              </p>
            )}
            <p className="mira-report-note">
              Doanh số từng sản phẩm tính theo giá trên đơn, trước giảm giá cấp
              đơn.
            </p>
          </section>
          {!overview && (
            <section className="admin-card">
              <h3>Chi tiêu khách hàng theo thời gian</h3>
              <Trend
                key={key}
                currency
                series={[
                  {
                    label: "Mua nhiều lần",
                    days: report.current,
                    field: "repeat",
                  },
                  {
                    label: "Mua một lần",
                    days: report.current,
                    field: "single",
                  },
                ]}
              />
              <p className="mira-report-note">
                Nhóm khách được xác định theo số đơn đã thanh toán trong kỳ.
              </p>
            </section>
          )}
          {!overview && (
            <section className="admin-card mira-report-inventory">
              <div>
                <h3>Giá trị tồn kho theo giá niêm yết</h3>
                <strong>{format(report.inventory.value, true)}</strong>
                <p className="mira-report-note">
                  {format(report.inventory.units, false)} sản phẩm còn kho · Số
                  liệu tồn hiện tại
                </p>
                <Link
                  className="mira-report-link"
                  to="/admin?tab=products&stock=low"
                >
                  Xem tồn kho thấp <ArrowRight size={16} />
                </Link>
              </div>
              <div>
                <h3>Lợi nhuận gộp</h3>
                <p className="mira-report-note">
                  Cần giá vốn tại thời điểm bán để tính chỉ số này.
                </p>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
