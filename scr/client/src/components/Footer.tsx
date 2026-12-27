import { ShieldCheck, Gem, LockKeyhole } from "lucide-react";
import { Link } from "react-router-dom";

export default function Footer({ compact = false }: { compact?: boolean }) {
  return (
    <>
      {!compact && (
        <>
          <section className="salon-strip">
            <div>
              <span className="eyebrow">TRẢI NGHIỆM TẠI CỬA HÀNG</span>
              <h2>Đặt lịch tư vấn tại cửa hàng</h2>
              <p>
                Trải nghiệm trang sức MIRA trong không gian riêng tư và nhận tư
                vấn trực tiếp từ chuyên viên
              </p>
              <div className="salon-points">
                <span>
                  <Gem size={15} /> TP. Hồ Chí Minh
                </span>
                <span>
                  <Gem size={15} /> Hà Nội
                </span>
              </div>
            </div>
            <div className="salon-consultation">
              <h3>Buổi hẹn dành riêng cho bạn</h3>
              <p>
                Chọn cửa hàng, thời gian và chia sẻ mong muốn của bạn. MIRA sẽ
                chuẩn bị buổi tư vấn. Bạn có thể lưu mã hẹn sau khi đặt lịch.
              </p>
              <Link to="/appointments" className="gold-btn">
                Đặt lịch tư vấn
              </Link>
            </div>
          </section>
          <Link className="blog-strip" to="/blog">
            Nhật ký MIRA · Cẩm nang trang sức →
          </Link>
        </>
      )}
      <footer className="lux-footer">
        <div className="footer-brand">
          <div className="footer-logo">
            <img src="/mira-mark.svg" width="30" height="26" alt="" />
            MIRA
          </div>
          <p>
            Nhà chế tác kim hoàn và trang sức tuyển chọn, tôn vinh vẻ đẹp vượt
            thời gian bằng ngôn ngữ thiết kế tinh giản
          </p>
          <nav className="footer-social" aria-label="Mạng xã hội">
            <a
              href="https://www.facebook.com/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Facebook ↗
            </a>
            <a
              href="https://www.instagram.com/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Instagram ↗
            </a>
            <a
              href="https://www.tiktok.com/"
              target="_blank"
              rel="noopener noreferrer"
            >
              TikTok ↗
            </a>
          </nav>
          <div className="certs">
            <span>
              <Gem size={16} /> Chất liệu minh bạch
            </span>
            <span>
              <ShieldCheck size={16} /> Hỗ trợ sau mua
            </span>
          </div>
        </div>
        <div>
          <b>TUYỆT TÁC KIM HOÀN</b>
          <Link to="/products">Tất cả sản phẩm</Link>
          <Link to="/shop?collection=vang">Nhẫn & trang sức vàng</Link>
          <Link to="/shop?collection=cuoi">Trang sức cưới</Link>
          <Link to="/shop?collection=bac">Trang sức bạc</Link>
          <Link to="/shop?collection=ngoc-trai">Trang sức ngọc trai</Link>
        </div>
        <div>
          <b>DỊCH VỤ & ĐẶC QUYỀN</b>
          <Link to="/services/bespoke">Dịch vụ chế tác riêng</Link>
          <Link to="/mira-care">MIRA Care</Link>
          <Link to="/services/maintenance">Bảo dưỡng trang sức</Link>
          <Link to="/policies/exchange">Chính sách thu đổi</Link>
          <Link to="/appointments">Đặt lịch tại cửa hàng</Link>
          <Link to="/track">Tra cứu đơn hàng</Link>
          <Link to="/support">Liên hệ hỗ trợ</Link>
        </div>
        <div>
          <b>KHÁM PHÁ MIRA</b>
          <Link to="/about">Về MIRA</Link>
          <Link to="/blog">Nhật ký MIRA</Link>
          <Link to="/policies/privacy">Chính sách bảo mật</Link>
          <Link to="/account">Tài khoản</Link>
          <a href="/shop">Xem bộ sưu tập →</a>
        </div>
      </footer>
      <div className="footer-bottom">
        <span>© 2026 MIRA Fine Jewelry & Atelier</span>
        <span>
          <LockKeyhole size={13} aria-hidden="true" /> THANH TOÁN BẢO MẬT
        </span>
      </div>
    </>
  );
}
