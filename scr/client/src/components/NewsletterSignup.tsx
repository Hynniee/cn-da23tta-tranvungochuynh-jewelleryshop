import { FormEvent, useId, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../lib/api";

export default function NewsletterSignup() {
  const id = useId();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();

  async function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFeedback(undefined);
    try {
      await request("/newsletter/subscribe", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setEmail("");
      setFeedback({
        text: "Bạn đã đăng ký nhận tin từ MIRA. Nếu đây là lần đầu, hãy kiểm tra email để nhận voucher.",
      });
    } catch (error) {
      setFeedback({
        text:
          error instanceof Error
            ? error.message
            : "Chưa thể đăng ký. Vui lòng thử lại.",
        error: true,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="newsletter-signup" aria-labelledby={`${id}-heading`}>
      <div>
        <h2 id={`${id}-heading`}>Nhận tin mới từ MIRA</h2>
        <p>
          Nhận voucher 200.000₫ khi đăng ký lần đầu, cùng ưu đãi và tin mới từ
          cửa hàng qua email.
        </p>
      </div>
      <form onSubmit={subscribe}>
        <label htmlFor={`${id}-email`}>Email nhận tin</label>
        <div className="newsletter-signup-fields">
          <input
            id={`${id}-email`}
            type="email"
            autoComplete="email"
            maxLength={254}
            required
            value={email}
            placeholder="email@example.com"
            aria-describedby={`${id}-privacy`}
            onChange={(event) => setEmail(event.target.value)}
          />
          <button className="auth-submit" disabled={busy}>
            {busy ? "Đang đăng ký…" : "Đăng ký nhận tin"}
          </button>
        </div>
        <p id={`${id}-privacy`}>
          Bạn có thể hủy nhận tin trong mỗi email.{" "}
          <Link to="/policies/privacy">Chính sách bảo mật</Link>
        </p>
        {feedback && (
          <div
            className={feedback.error ? "auth-error" : "newsletter-success"}
            role={feedback.error ? "alert" : "status"}
          >
            {feedback.text}
          </div>
        )}
      </form>
    </section>
  );
}
