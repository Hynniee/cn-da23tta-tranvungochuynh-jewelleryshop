import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { request } from "../lib/api";

export default function NewsletterUnsubscribe() {
  const token = useLocation().hash.slice(1);
  const valid = /^[A-Za-z0-9_-]{43}$/.test(token);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function unsubscribe() {
    setBusy(true);
    setError("");
    try {
      await request("/newsletter/unsubscribe", {
        method: "POST",
        body: JSON.stringify({ token }),
      });
      setDone(true);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Chưa thể hủy nhận tin. Vui lòng thử lại.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="service-page newsletter-unsubscribe">
      <h1>Hủy đăng ký nhận tin</h1>
      {done ? (
        <p role="status">Bạn đã hủy đăng ký nhận tin từ MIRA.</p>
      ) : valid ? (
        <>
          <p>Xác nhận nếu bạn muốn ngừng nhận voucher và tin mới qua email.</p>
          <button className="auth-submit" disabled={busy} onClick={unsubscribe}>
            {busy ? "Đang xử lý…" : "Xác nhận hủy nhận tin"}
          </button>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
        </>
      ) : (
        <p role="alert">Liên kết hủy đăng ký không hợp lệ.</p>
      )}
      <Link to="/">Về trang chủ</Link>
    </main>
  );
}
