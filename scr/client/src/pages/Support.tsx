import { Link, useLocation, useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  CalendarDays,
  Headphones,
  Package,
  Scale,
} from "lucide-react";
import { token } from "../lib/api";
import { useAdvisorConversation } from "../controllers/useAdvisorConversation";
import SupportThread from "../components/SupportThread";

export default function Support() {
  const [params] = useSearchParams();
  const location = useLocation();
  const orderId = params.get("order") || undefined;
  const next = encodeURIComponent(location.pathname + location.search);
  const { data } = useAdvisorConversation();
  const selected = location.state?.selectedProducts;
  const suggested = (data?.products || []).filter((p) => p.dssScore != null);
  const matches = Array.isArray(selected)
    ? suggested.filter((p) => selected.includes(p._id)).slice(0, 4)
    : [];
  const picks = orderId ? [] : matches.length ? matches : suggested.slice(0, 3);
  const brief = picks.length
    ? "Mình đang cân nhắc " +
      picks
        .map(
          (p) =>
            p.name +
            " (" +
            Number(p.salePrice ?? p.price).toLocaleString("vi-VN") +
            "₫, " +
            p.dssScore +
            "/100 điểm phù hợp)",
        )
        .join(", ") +
      ". Nhờ MIRA tư vấn thêm về chất liệu và độ phù hợp khi đeo nhé."
    : undefined;
  return (
    <main className="support-page mira-studio">
      <header className="studio-head">
        <div>
          <span className="studio-kicker">MIRA · Chăm sóc khách hàng</span>
          <h1>Liên hệ hỗ trợ</h1>
          <p>
            Trao đổi với nhân viên MIRA về lựa chọn trang sức hoặc đơn hàng của
            bạn.
          </p>
        </div>
        <div className="studio-actions">
          <Link to="/account?tab=orders">
            <Package size={16} /> Tài khoản & đơn hàng
          </Link>
        </div>
      </header>
      <div className="studio-grid studio-help">
        <aside className="studio-guide">
          <div className="studio-photo">
            <span className="studio-kicker">Tư vấn lựa chọn</span>
            <h2>Cùng tìm mẫu phù hợp</h2>
          </div>
          <div className="studio-guide-body">
            {picks.length > 0 ? (
              <>
                <h3>
                  {matches.length
                    ? "Các mẫu bạn đang so sánh"
                    : "Gợi ý gần nhất của bạn"}
                </h3>
                {picks.map((p) => (
                  <Link
                    className="studio-pick"
                    key={p._id}
                    to={`/product/${p.slug}`}
                  >
                    <span>{p.name}</span>
                    <b>{p.dssScore}/100</b>
                  </Link>
                ))}
              </>
            ) : (
              <p>
                So sánh giá, chất liệu và phong cách theo mức ưu tiên của bạn
                trước khi hỏi thêm nhân viên.
              </p>
            )}
            <Link className="studio-option" to="/advisor">
              <Scale size={20} />
              <span>
                So sánh & điều chỉnh tiêu chí
                <small>Xem điểm phù hợp trên thang 100</small>
              </span>
              <ArrowUpRight size={16} />
            </Link>
            <Link className="studio-option" to="/appointments">
              <CalendarDays size={20} />
              <span>
                Đặt lịch tại cửa hàng
                <small>Chọn ngày và giờ để thử trực tiếp</small>
              </span>
              <ArrowUpRight size={16} />
            </Link>
          </div>
        </aside>
        <div className="studio-contact">
          {token() ? (
            <>
              {orderId && (
                <div className="support-order-context">
                  Đang trao đổi về đơn hàng{" "}
                  <Link
                    to={`/account?tab=orders&order=${encodeURIComponent(orderId)}`}
                  >
                    #{orderId.slice(-8).toUpperCase()}
                  </Link>
                  <Link to="/support">Bỏ đính kèm</Link>
                </div>
              )}
              <SupportThread
                key={orderId || "general"}
                endpoint="/support/mine"
                brief={brief}
                orderId={orderId}
              />
            </>
          ) : (
            <section className="support-signin">
              <Headphones size={31} />
              <h2>Đăng nhập để nhắn với MIRA</h2>
              <p>
                Tài khoản giúp bạn nhận phản hồi và xem lại cuộc trò chuyện trên
                các thiết bị
              </p>
              <Link className="gold-btn" to={`/login?next=${next}`}>
                Đăng nhập
              </Link>
              <Link to={`/register?next=${next}`}>Tạo tài khoản</Link>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
