import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../lib/api";
import {
  type Appointment,
  formatAppointmentDate,
} from "../models/appointment.model";
import { ClaimOrders } from "../pages/Tracking";

export default function MyAppointments() {
  const [rows, setRows] = useState<Appointment[]>([]);
  const [attempt, reload] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [removing, setRemoving] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    setLoading(true);
    setError("");
    request("/appointments/mine", { signal: c.signal })
      .then((data: Appointment[]) => {
        if (!c.signal.aborted) setRows(data);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [attempt]);
  async function remove(code: string) {
    setSaving(true);
    setError("");
    try {
      await request("/appointments/mine/" + encodeURIComponent(code), {
        method: "DELETE",
      });
      setRows((old) => old.filter((a) => a.code !== code));
      setRemoving("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="account-card my-bookings">
      <header>
        <div>
          <p>TƯ VẤN TẠI CỬA HÀNG</p>
          <h2>Lịch hẹn của tôi</h2>
        </div>
        <Link className="ui-secondary" to="/appointments">
          Đặt lịch mới
        </Link>
      </header>
      <ClaimOrders appointments refresh={() => reload((x) => x + 1)} />
      {error && (
        <p role="alert">
          {error} <button onClick={() => reload((x) => x + 1)}>Tải lại</button>
        </p>
      )}
      {loading ? (
        <p role="status">Đang tải lịch hẹn…</p>
      ) : !rows.length && !error ? (
        <p>Bạn chưa có lịch hẹn nào.</p>
      ) : (
        rows.map((a) => {
          const upcoming = Date.parse(a.startsAt) > Date.now();
          return (
            <article key={a.code}>
              <small>
                {upcoming ? "Sắp tới" : "Đã qua"} · {a.code}
              </small>{" "}
              <span
                className={
                  a.processed ? "support-state resolved" : "support-state"
                }
              >
                {a.processed ? "Đã xử lý" : "Đang xử lý"}
              </span>
              <h3>
                {a.time} · {formatAppointmentDate(a.date)}
              </h3>
              <strong>{a.salonName}</strong>
              <p>
                {a.name} · {a.phone} · {a.email}
              </p>
              <p>
                Nhu cầu tư vấn — {a.interest}
                <br />
                Ngân sách — {a.budget}
              </p>
              {a.notes && <p>{a.notes}</p>}
              {upcoming &&
                (removing === a.code ? (
                  <div>
                    <p role="alert">
                      Xóa lịch hẹn này tại cửa hàng? Bạn sẽ cần đặt lại nếu đổi
                      ý.
                    </p>
                    <div className="booking-actions">
                      <button
                        className="ui-secondary"
                        disabled={saving}
                        onClick={() => setRemoving("")}
                      >
                        Giữ lịch
                      </button>
                      <button
                        className="ui-primary"
                        disabled={saving}
                        onClick={() => remove(a.code)}
                      >
                        Xác nhận xóa
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="booking-actions">
                    <Link
                      className="ui-secondary"
                      to={"/appointments?edit=" + a.code}
                    >
                      Chỉnh sửa
                    </Link>
                    <button
                      disabled={saving}
                      onClick={() => setRemoving(a.code)}
                    >
                      Xóa lịch hẹn
                    </button>
                  </div>
                ))}
            </article>
          );
        })
      )}
    </div>
  );
}
