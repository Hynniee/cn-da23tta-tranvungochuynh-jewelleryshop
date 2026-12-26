import { useRef, useState, type InputHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";

const pad = (n: number) => String(n).padStart(2, "0");
function dateKey(d: Date) {
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
}
const localized = (day: string) => day.split("-").reverse().join("/");
type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "type"> & {
  value: string;
  type: "date" | "datetime-local";
};
export default function CalendarField({
  value,
  type,
  min,
  max,
  ...props
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const timed = type === "datetime-local";
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  const low = String(min || "1900-01-01").slice(0, 10);
  const high = String(max || (timed ? "2100-12-31" : today)).slice(0, 10);
  const [cursor, setCursor] = useState(new Date());
  const [chosen, choose] = useState("");
  const [time, setTime] = useState("");
  const year = cursor.getFullYear(),
    month = cursor.getMonth();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const move = (y: number, m: number) => setCursor(new Date(y, m, 1));
  function open() {
    if (props.disabled || modal.current?.open) return;
    const day =
      value.slice(0, 10) || (today < low ? low : today > high ? high : today);
    choose(day);
    setTime(value.slice(11, 16) || "09:00");
    move(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1);
    modal.current?.showModal();
  }
  function commit(day: string) {
    if (!input.current) return;
    const iso = timed && day ? day + "T" + time : day;
    // Dispatch the same native change event used by the existing form validators.
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input.current, iso);
    input.current.dispatchEvent(new Event("input", { bubbles: true }));
    modal.current?.close();
  }
  return (
    <span className="mira-date-field">
      <input
        {...props}
        onBlur={(e) => {
          if (!modal.current?.open) props.onBlur?.(e);
        }}
        ref={input}
        value={value}
        type={type}
        min={min}
        max={max || high + (timed ? "T23:59" : "")}
        aria-haspopup="dialog"
        inputMode="none"
        onClick={(e) => {
          e.preventDefault();
          open();
        }}
        onKeyDown={(e) => {
          if (["Enter", " ", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            open();
          }
        }}
      />
      <span aria-hidden="true">
        {value
          ? localized(value.slice(0, 10)) +
            (timed ? " · " + value.slice(11, 16) : "")
          : timed
            ? "Chọn ngày và giờ"
            : "Chọn ngày"}{" "}
        <CalendarDays size={18} />
      </span>
      {createPortal(
        <dialog
          className="mira-calendar"
          aria-label={timed ? "Chọn ngày và giờ" : "Chọn ngày"}
          ref={modal}
          onClick={(e) => {
            e.stopPropagation();
            if (e.target === modal.current) modal.current.close();
          }}
        >
          <div>
            <div className="calendar-header">
              <b>{timed ? "Chọn ngày và giờ" : "Chọn ngày"}</b>
              <button
                type="button"
                aria-label="Đóng lịch"
                onClick={() => modal.current?.close()}
              >
                <X size={18} />
              </button>
            </div>
            <div className="calendar-nav">
              <button
                type="button"
                aria-label="Tháng trước"
                disabled={dateKey(cursor).slice(0, 7) <= low.slice(0, 7)}
                onClick={() => move(year, month - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              <select
                aria-label="Tháng"
                value={month}
                onChange={(e) => move(year, +e.target.value)}
              >
                {Array.from({ length: 12 }, (_, i) => (
                  <option
                    key={i}
                    value={i}
                    disabled={
                      dateKey(new Date(year, i + 1, 0)) < low ||
                      dateKey(new Date(year, i, 1)) > high
                    }
                  >
                    Tháng {i + 1}
                  </option>
                ))}
              </select>
              <select
                aria-label="Năm"
                value={year}
                onChange={(e) => {
                  const y = +e.target.value;
                  move(
                    y,
                    Math.min(
                      y === +high.slice(0, 4) ? +high.slice(5, 7) - 1 : 11,
                      Math.max(
                        month,
                        y === +low.slice(0, 4) ? +low.slice(5, 7) - 1 : 0,
                      ),
                    ),
                  );
                }}
              >
                {Array.from(
                  { length: +high.slice(0, 4) - Number(low.slice(0, 4)) + 1 },
                  (_, i) => (
                    <option key={i}>{Number(high.slice(0, 4)) - i}</option>
                  ),
                )}
              </select>
              <button
                type="button"
                aria-label="Tháng sau"
                disabled={dateKey(cursor).slice(0, 7) >= high.slice(0, 7)}
                onClick={() => move(year, month + 1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
            <div className="calendar-grid">
              {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((d) => (
                <span key={d}>{d}</span>
              ))}
              {Array.from({ length: offset }, (_, i) => (
                <span key={i} />
              ))}
              {Array.from({ length: count }, (_, i) => {
                const key = dateKey(new Date(year, month, i + 1));
                return (
                  <button
                    key={key}
                    type="button"
                    aria-label={localized(key)}
                    aria-pressed={chosen === key}
                    aria-current={key === today ? "date" : undefined}
                    disabled={key < low || key > high}
                    onClick={() => (timed ? choose(key) : commit(key))}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
            {timed && (
              <div className="calendar-time">
                <span>{localized(chosen)}</span>
                <select
                  aria-label="Giờ"
                  value={time.slice(0, 2)}
                  onChange={(e) => setTime(e.target.value + time.slice(2))}
                >
                  {Array.from({ length: 24 }, (_, i) => (
                    <option key={i}>{pad(i)}</option>
                  ))}
                </select>
                :
                <select
                  aria-label="Phút"
                  value={time.slice(3)}
                  onChange={(e) => setTime(time.slice(0, 3) + e.target.value)}
                >
                  {Array.from({ length: 60 }, (_, i) => (
                    <option key={i}>{pad(i)}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="calendar-footer">
              {!props.required && (
                <button type="button" onClick={() => commit("")}>
                  Xóa ngày
                </button>
              )}
              <button
                type="button"
                disabled={today < low || today > high}
                onClick={() => {
                  if (!timed) return commit(today);
                  choose(today);
                  move(+today.slice(0, 4), +today.slice(5, 7) - 1);
                }}
              >
                Hôm nay
              </button>
              {timed && (
                <button type="button" onClick={() => commit(chosen)}>
                  Áp dụng
                </button>
              )}
            </div>
          </div>
        </dialog>,
        document.body,
      )}
    </span>
  );
}
