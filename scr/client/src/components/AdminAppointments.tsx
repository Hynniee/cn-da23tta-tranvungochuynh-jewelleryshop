import AdminPager from "./AdminPager";
import { useEffect, useState } from "react";
import { request } from "../lib/api";
type Booking = {
  code: string;
  processed?: boolean;
  unread: boolean;
  name: string;
  phone: string;
  email: string;
  salonName: string;
  interest: string;
  budget: string;
  notes: string;
  date: string;
  time: string;
  updatedAt: string;
  startsAt: string;
};
const path = "/admin/notifications/appointments";
export default function AdminAppointments({
  count,
  refresh,
}: {
  count?: number;
  refresh: () => Promise<void>;
}) {
  const [rows, setRows] = useState<Booking[]>([]),
    [page, setPage] = useState(1),
    [pages, setPages] = useState(1),
    [total, setTotal] = useState(0),
    [error, setError] = useState(""),
    [ready, setReady] = useState(false),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setError("");
    setReady(false);
    const params = new URLSearchParams({
      search: query.trim(),
      filter,
      page: String(page),
    });
    const timer = setTimeout(
      () =>
        request(path + "?" + params, { signal: c.signal })
          .then((data) => {
            if (c.signal.aborted) return;
            if (page > Math.max(1, data.pages)) {
              setPage(Math.max(1, data.pages));
              return;
            }
            setRows(data.rows);
            setPages(data.pages);
            setTotal(data.total);
            setReady(true);
          })
          .catch((e) => {
            if (!c.signal.aborted) setError(e.message);
          }),
      query.trim() ? 200 : 0,
    );
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [count, attempt, query, filter, page]);
  async function mark() {
    const items = rows
      .filter((r) => r.unread)
      .map(({ code, updatedAt }) => ({ code, updatedAt }));
    if (!items.length) return;
    try {
      await request(path + "/read-page", {
        method: "POST",
        body: JSON.stringify({ items }),
      });
      setRows((current) =>
        current.map((r) =>
          items.some((i) => i.code === r.code && i.updatedAt === r.updatedAt)
            ? { ...r, unread: false }
            : r,
        ),
      );
      if (filter === "new") retry((x) => x + 1);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    if (
      !ready ||
      error ||
      !rows.some((r) => r.unread) ||
      query.trim() ||
      filter !== "all"
    )
      return;
    function readVisible() {
      if (document.visibilityState === "visible") void mark();
    }
    readVisible();
    document.addEventListener("visibilitychange", readVisible);
    return () => document.removeEventListener("visibilitychange", readVisible);
  }, [rows, ready, error, query, filter]);
  function changePage(n: number) {
    if (n === page) return;
    setReady(false);
    setPage(n);
  }
  const [saving, setSaving] = useState("");
  async function toggle(row: Booking) {
    setSaving(row.code);
    try {
      const result = await request(path + "/" + encodeURIComponent(row.code), {
        method: "PATCH",
        body: JSON.stringify({
          processed: !row.processed,
          updatedAt: row.updatedAt,
        }),
      });
      if (filter === "processing" || filter === "processed")
        retry((x) => x + 1);
      setRows((current) =>
        current.map((r) =>
          r.code === row.code && r.updatedAt === row.updatedAt
            ? { ...r, processed: result.processed }
            : r,
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving("");
    }
  }
  return (
    <section className="admin-card bookings">
      <div className="desk-tools">
        <input
          aria-label="Tìm lịch hẹn"
          placeholder="Tên khách, số điện thoại, mã hẹn…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
        <select
          aria-label="Lọc lịch hẹn"
          value={filter}
          onChange={(e) => {
            setReady(false);
            setFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">Tất cả lịch hẹn</option>
          <option value="processing">Đang xử lý</option>
          <option value="processed">Đã xử lý</option>
          <option value="new">Chưa đọc</option>
          <option value="upcoming">Sắp tới</option>
        </select>
        {ready && rows.some((r) => r.unread) && (
          <button className="ui-secondary" onClick={mark}>
            Đánh dấu trang này đã đọc
          </button>
        )}
      </div>
      {error ? (
        <p role="alert">
          {error} <button onClick={() => retry((x) => x + 1)}>Thử lại</button>
        </p>
      ) : !ready ? (
        <p>Đang tải lịch hẹn…</p>
      ) : !rows.length ? (
        <p>Không có lịch hẹn phù hợp.</p>
      ) : (
        rows.map((r) => (
          <article key={r.code}>
            <div>
              <strong>
                {r.time} · {r.date.split("-").reverse().join("/")}
              </strong>{" "}
              {r.unread && <em>Mới</em>}
              <p>{r.salonName}</p>
              <small>{r.code}</small>
            </div>
            <div>
              <strong>{r.name}</strong>
              <p>
                <a href={"tel:" + r.phone}>{r.phone}</a>
              </p>
              {r.email}
            </div>
            <div>
              <strong>{r.interest}</strong>
              <p>{r.budget}</p>
              {r.notes}
            </div>
            <div className="booking-handling">
              <span
                className={
                  r.processed ? "support-state resolved" : "support-state"
                }
              >
                {r.processed ? "Đã xử lý" : "Đang xử lý"}
              </span>
              <button
                className="ui-secondary"
                disabled={!!saving}
                onClick={() => toggle(r)}
              >
                {saving === r.code
                  ? "Đang lưu…"
                  : r.processed
                    ? "Mở lại"
                    : "Đánh dấu đã xử lý"}
              </button>
            </div>
          </article>
        ))
      )}
      {ready && !error && (
        <AdminPager
          label="lịch hẹn"
          summary={total + " lịch hẹn"}
          page={page}
          pages={pages}
          onChange={changePage}
          disabled={!!saving}
        />
      )}
    </section>
  );
}
