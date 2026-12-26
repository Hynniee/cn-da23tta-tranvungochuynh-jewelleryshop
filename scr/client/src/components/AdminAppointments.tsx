import { useEffect, useState } from "react";
import { request } from "../lib/api";
type Booking = {
  code: string;
  name: string;
  phone: string;
  email: string;
  salonName: string;
  interest: string;
  budget: string;
  notes: string;
  date: string;
  time: string;
  createdAt: string;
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
    [seen, setSeen] = useState(""),
    [error, setError] = useState(""),
    [ready, setReady] = useState(false),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setError("");
    request(path, { signal: c.signal })
      .then((data) => {
        if (!c.signal.aborted) {
          setRows(data.rows);
          setSeen(data.seenAt || "");
          setReady(true);
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [count, attempt]);
  async function mark() {
    try {
      const result = await request(path + "/read", {
        method: "POST",
        body: JSON.stringify({ code: rows[0].code }),
      });
      setSeen(result.seenAt);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const visible = rows.filter(
    (r) =>
      (filter === "all" ||
        (filter === "new"
          ? r.createdAt > seen
          : Date.parse(r.startsAt) >= Date.now())) &&
      [r.name, r.phone, r.code, r.salonName, r.email]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <section className="admin-card bookings">
      <div className="desk-tools">
        <input
          aria-label="Tìm lịch hẹn"
          placeholder="Tên khách, số điện thoại, mã hẹn…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label="Lọc lịch hẹn"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">Tất cả lịch hẹn</option>
          <option value="new">Chưa đọc</option>
          <option value="upcoming">Sắp tới</option>
        </select>
        {rows[0]?.createdAt > seen && (
          <button className="ui-secondary" onClick={mark}>
            Đánh dấu tất cả đã đọc
          </button>
        )}
      </div>
      {error ? (
        <p role="alert">
          {error} <button onClick={() => retry((x) => x + 1)}>Thử lại</button>
        </p>
      ) : !ready ? (
        <p>Đang tải lịch hẹn…</p>
      ) : !visible.length ? (
        <p>Không có lịch hẹn phù hợp.</p>
      ) : (
        visible.map((r) => (
          <article key={r.code}>
            <div>
              <strong>
                {r.time} · {r.date.split("-").reverse().join("/")}
              </strong>{" "}
              {r.createdAt > seen && <em>Mới</em>}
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
          </article>
        ))
      )}
    </section>
  );
}
