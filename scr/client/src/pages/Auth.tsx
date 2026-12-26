import { FormEvent, useEffect, useRef, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { request } from "../lib/api";

type AuthProps = { register?: boolean };
type FormState = { name: string; email: string; password: string };
type AuthSession = { token: string; user: { role: string } };
type GoogleLink = { email: string; challenge: string };
const googleReturn = "mira_google_return";

function safeDestination(next: string | null) {
  return next?.startsWith("/") &&
    !next.startsWith("//") &&
    !/[\\\u0000-\u001f\u007f]/.test(next)
    ? next
    : null;
}

function authPath(register: boolean, destination: string | null) {
  return `${register ? "/register" : "/login"}${destination ? `?next=${encodeURIComponent(destination)}` : ""}`;
}

function saveSession(data: AuthSession, destination: string | null) {
  localStorage.setItem("mira_token", data.token);
  localStorage.setItem("mira_user", JSON.stringify(data.user));
  sessionStorage.setItem("mira_welcome_pending", "1");
  return (
    destination ||
    (["admin", "manager"].includes(data.user.role) ? "/admin" : "/account")
  );
}

function messageFrom(error: unknown, fallback: string) {
  return error instanceof Error ? error.message || fallback : fallback;
}

export default function Auth({ register = false }: AuthProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const destination = safeDestination(params.get("next"));
  const callbackState = params.get("state");
  const callbackCode = params.get("code");
  const googleCallback =
    !register &&
    Boolean(callbackState && (callbackCode || params.has("error")));
  const exchangeStarted = useRef(false);
  const consentInput = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<FormState>({
    name: "",
    email: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<"email" | "google" | null>(
    googleCallback ? "google" : null,
  );
  const visibleError = error ?? location.state?.googleError;
  const googleLink: GoogleLink | undefined = register
    ? undefined
    : location.state?.googleLink;

  useEffect(() => {
    function resetAfterBack(event: PageTransitionEvent) {
      if (event.persisted) setLoading(null);
    }
    window.addEventListener("pageshow", resetAfterBack);
    return () => window.removeEventListener("pageshow", resetAfterBack);
  }, []);

  useEffect(() => {
    if (!googleCallback || exchangeStarted.current) return;
    exchangeStarted.current = true;
    setLoading("google");

    async function finishGoogle() {
      let returnPath = "/login";
      let next = null;
      try {
        const intent = new URLSearchParams(
          sessionStorage.getItem(googleReturn) || "",
        );
        sessionStorage.removeItem(googleReturn);
        next = safeDestination(intent.get("next"));
        returnPath = authPath(intent.get("register") === "true", next);
        const data: AuthSession | { link: GoogleLink } = await request(
          "/auth/google/exchange",
          {
            method: "POST",
            body: JSON.stringify({ state: callbackState, code: callbackCode }),
          },
        );
        if ("link" in data) {
          navigate(authPath(false, next), {
            replace: true,
            state: { googleLink: data.link },
          });
        } else {
          navigate(saveSession(data, next), { replace: true });
        }
      } catch (error) {
        setError(null);
        navigate(returnPath, {
          replace: true,
          state: {
            googleError: messageFrom(
              error,
              "Không thể đăng nhập bằng Google. Vui lòng thử lại.",
            ),
          },
        });
      } finally {
        setLoading(null);
      }
    }

    navigate("/login", { replace: true });
    void finishGoogle();
  }, [googleCallback, callbackCode, callbackState, navigate]);

  async function handleGoogle() {
    setError("");
    setLoading("google");
    try {
      const { url } = await request("/auth/google/start", {
        method: "POST",
      });
      const intent = new URLSearchParams({ register: String(register) });
      if (destination) intent.set("next", destination);
      sessionStorage.setItem(googleReturn, intent.toString());
      window.location.assign(url);
    } catch (error) {
      setError(
        messageFrom(error, "Không thể kết nối với Google. Vui lòng thử lại."),
      );
      setLoading(null);
    }
  }

  const updateField = (field: keyof FormState, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setError("");
  };

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading("email");

    try {
      const endpoint = googleLink
        ? "/auth/google/link"
        : register
          ? "/auth/register"
          : "/auth/login";
      const data = await request(endpoint, {
        method: "POST",
        body: JSON.stringify(
          googleLink
            ? { password: form.password, challenge: googleLink.challenge }
            : register
              ? {
                  ...form,
                  privacyAccepted: consentInput.current?.checked === true,
                }
              : form,
        ),
      });

      navigate(
        saveSession(
          data,
          destination || (register ? "/account?tab=orders&claim=1" : null),
        ),
      );
    } catch (error) {
      setError(messageFrom(error, "Không thể đăng nhập. Vui lòng thử lại"));
    } finally {
      setLoading(null);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-visual">
        <div className="auth-visual-overlay" />
        <div className="auth-brand">
          <span className="auth-kicker">MIRA FINE JEWELRY & ATELIER</span>
          <h1>
            Mỗi tuyệt tác,
            <br />
            <em>một câu chuyện riêng</em>
          </h1>
          <p>
            Không gian dành cho những dấu ấn được chế tác để lưu giữ qua nhiều
            thế hệ
          </p>
        </div>
        <div className="auth-promise">
          <ShieldCheck size={20} />
          <div>
            <b>Đặc quyền MIRA</b>
            <span>
              Bảo mật thông tin · Chất liệu minh bạch · Dịch vụ trọn đời
            </span>
          </div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-box">
          <Link to="/" className="auth-logo">
            MIRA<span>FINE JEWELRY</span>
          </Link>
          <div className="auth-heading">
            <span>{register ? "TẠO TÀI KHOẢN" : "TÀI KHOẢN MIRA"}</span>
            <h2>{register ? "Tạo tài khoản MIRA" : "Chào mừng trở lại"}</h2>
            <p>
              {googleLink
                ? "Nhập mật khẩu MIRA một lần để liên kết tài khoản. Lần sau bạn có thể đăng nhập trực tiếp bằng Google."
                : register
                  ? "Tạo hồ sơ để lưu sản phẩm yêu thích, theo dõi đơn hàng và nhận đặc quyền riêng"
                  : "Đăng nhập để tiếp tục trải nghiệm dịch vụ cá nhân hóa của MIRA"}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="auth-form">
            {register && (
              <label>
                <span>Họ và tên</span>
                <input
                  autoComplete="name"
                  value={form.name}
                  onChange={(e) => updateField("name", e.target.value)}
                  placeholder="Nguyễn Minh Anh"
                  required
                />
              </label>
            )}
            <label>
              <span>Email</span>
              <div className="auth-input">
                <Mail size={16} />
                <input
                  type="email"
                  autoComplete="email"
                  value={googleLink?.email ?? form.email}
                  readOnly={Boolean(googleLink)}
                  onChange={(e) => updateField("email", e.target.value)}
                  placeholder="email@example.com"
                  required
                />
              </div>
            </label>
            <label>
              <span>Mật khẩu</span>
              <div className="auth-input">
                <LockKeyhole size={16} />
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete={register ? "new-password" : "current-password"}
                  value={form.password}
                  onChange={(e) => updateField("password", e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  minLength={6}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            {register ? (
              <div className="auth-consent">
                <input
                  type="checkbox"
                  id="auth-privacy-consent"
                  ref={consentInput}
                  required
                  aria-labelledby="auth-privacy-consent-text"
                />
                <span id="auth-privacy-consent-text">
                  <label htmlFor="auth-privacy-consent">
                    Tôi đã đọc và đồng ý với
                  </label>{" "}
                  <Link to="/policies/privacy" target="_blank" rel="noopener">
                    Chính sách bảo mật của MIRA
                  </Link>
                  .
                </span>
              </div>
            ) : (
              <div className="auth-options">
                <Link to="/forgot-password">Quên mật khẩu?</Link>
              </div>
            )}
            <button className="auth-submit" disabled={Boolean(loading)}>
              {loading === "email"
                ? "Đang xử lý…"
                : googleLink
                  ? "Liên kết và đăng nhập"
                  : register
                    ? "TẠO TÀI KHOẢN"
                    : "Đăng nhập"}
            </button>
          </form>

          <div className="auth-divider">hoặc</div>
          <button
            type="button"
            className="auth-google"
            onClick={handleGoogle}
            disabled={Boolean(loading)}
            aria-busy={loading === "google"}
          >
            <span
              aria-hidden="true"
              style={{ fontSize: 20, fontWeight: 700, color: "#4169ae" }}
            >
              G
            </span>
            {loading === "google"
              ? "Đang kết nối với Google…"
              : "Tiếp tục với Google"}
          </button>
          {visibleError && (
            <div className="auth-error" role="alert">
              {visibleError}
            </div>
          )}
          <div className="auth-switch">
            {register ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}
            <Link to={authPath(!register, destination)}>
              {register ? "Đăng nhập" : "Đăng ký ngay"}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
