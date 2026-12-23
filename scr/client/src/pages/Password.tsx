import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { request } from "../lib/api";
import { notify } from "../lib/notifications";
export default function Password({ change = false }: { change?: boolean }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState(""),
    [current, setCurrent] = useState(""),
    [code, setCode] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false);
  async function send() {
    setError("");
    setBusy(true);
    try {
      const result = await request("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setSent(true);
      setMessage(result.message);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mira-panel password-page">
      <Link to={change ? "/account" : "/login"}>
        ← {change ? "Hồ sơ của tôi" : "Đăng nhập"}
      </Link>
      <h1>{change ? "Đổi mật khẩu" : "Quên mật khẩu"}</h1>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!change && !sent) return send();
          if (password !== confirm)
            return setError("Hai mật khẩu chưa trùng khớp.");
          setBusy(true);
          setError("");
          try {
            await request(
              change ? "/auth/me/password" : "/auth/reset-password",
              {
                method: change ? "PATCH" : "POST",
                body: JSON.stringify(
                  change ? { current, password } : { email, code, password },
                ),
              },
            );
            localStorage.removeItem("mira_user");
            localStorage.removeItem("mira_token");
            notify("Đã đổi mật khẩu. Vui lòng đăng nhập lại.");
            navigate("/login", { replace: true });
          } catch (e: any) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {change ? (
          <label>
            Mật khẩu hiện tại
            <input
              type="password"
              autoComplete="current-password"
              value={current}
              required
              onChange={(e) => setCurrent(e.target.value)}
            />
          </label>
        ) : (
          <label>
            Email tài khoản
            <input
              type="email"
              autoComplete="email"
              required
              readOnly={sent}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        )}
        {message && <p role="status">{message}</p>}
        {sent && (
          <>
            <label>
              Mã xác minh
              <input
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            <div>
              <button
                type="button"
                className="ui-secondary"
                disabled={busy}
                onClick={send}
              >
                Gửi lại mã
              </button>{" "}
              <button
                className="ui-secondary"
                type="button"
                onClick={() => {
                  setSent(false);
                  setCode("");
                  setMessage("");
                  setError("");
                }}
              >
                Đổi email
              </button>
            </div>
          </>
        )}
        {(sent || change) && (
          <>
            <label>
              Mật khẩu mới
              <input
                autoComplete="new-password"
                type="password"
                required
                minLength={8}
                maxLength={72}
                value={password}
                placeholder="Ít nhất 8 ký tự"
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <label>
              Nhập lại mật khẩu mới
              <input
                autoComplete="new-password"
                type="password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="ui-primary" disabled={busy}>
          {busy
            ? "Đang xử lý…"
            : sent || change
              ? "Lưu mật khẩu mới"
              : "Gửi mã xác minh"}
        </button>
      </form>
    </main>
  );
}
