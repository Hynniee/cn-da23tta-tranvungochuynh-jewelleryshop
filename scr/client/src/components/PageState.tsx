import { ArrowRight, House, LockKeyhole, RotateCw } from "lucide-react";
import { Link, useNavigation } from "react-router-dom";

export function PageLoading({
  label = "Đang tải trang…",
  embedded = false,
}: {
  label?: string;
  embedded?: boolean;
}) {
  return (
    <div className={`mira-wait${embedded ? " is-embedded" : ""}`} role="status">
      <img src="/mira-solitaire.svg" alt="" width="100" height="108" />
      <b>MIRA</b>
      <span>{label}</span>
      <i aria-hidden="true" />
    </div>
  );
}

export function RouteLoading() {
  const navigation = useNavigation();
  return navigation.state === "loading" ? <PageLoading /> : null;
}

type Props = {
  code: 403 | 404 | 500;
  subject?: "sản phẩm" | "bài viết" | "kim cương";
  embedded?: boolean;
  admin?: boolean;
};
export function ErrorPage({
  code,
  subject,
  embedded = false,
  admin = false,
}: Props) {
  const locked = code === 403;
  const retry = code === 500;
  const title = locked
    ? "Bạn chưa có quyền truy cập"
    : retry
      ? "Chưa thể tải trang"
      : `Không tìm thấy ${subject || "trang"}`;
  const copy = locked
    ? admin
      ? "Vui lòng đăng nhập bằng tài khoản quản trị để mở khu vực này."
      : "Vui lòng đăng nhập bằng tài khoản có quyền xem trang này."
    : retry
      ? "Kết nối có thể đã bị gián đoạn. Bạn thử tải lại trang nhé."
      : "Đường dẫn có thể đã thay đổi hoặc nội dung bạn tìm không còn ở đây.";
  return (
    <main className={`mira-state${embedded ? " is-embedded" : ""}`}>
      {!embedded && (
        <Link
          className="state-brand"
          to="/"
          aria-label="Trang chủ MIRA Jewelry"
        >
          MIRA<small>JEWELRY</small>
        </Link>
      )}
      <div className="state-center">
        <div className="state-code" aria-hidden="true">
          <span>{String(code)[0]}</span>
          <div className="state-gem">
            <img src="/mira-solitaire.svg" alt="" />
            {locked && <LockKeyhole strokeWidth={1.35} />}
          </div>
          <span>{String(code)[2]}</span>
        </div>
        <h1>
          <span className="state-sr">{code} · </span>
          {title}
        </h1>
        <p>{copy}</p>
        <div className="state-actions">
          {retry ? (
            <button onClick={() => window.location.reload()}>
              <RotateCw size={17} />
              Tải lại trang
            </button>
          ) : (
            <Link
              to={locked ? (admin ? "/login?next=%2Fadmin" : "/login") : "/"}
            >
              {!locked && <House size={17} />}
              {locked ? "Đăng nhập" : "Về trang chủ"}
              {locked && <ArrowRight size={17} />}
            </Link>
          )}
          <Link
            to={
              locked || retry ? "/" : subject === "bài viết" ? "/blog" : "/shop"
            }
          >
            {locked || retry
              ? "Về trang chủ"
              : subject === "bài viết"
                ? "Nhật ký MIRA"
                : "Xem bộ sưu tập"}
            <ArrowRight size={16} />
          </Link>
        </div>
      </div>
      <Link to="/support" className="state-support">
        Liên hệ hỗ trợ
      </Link>
    </main>
  );
}
