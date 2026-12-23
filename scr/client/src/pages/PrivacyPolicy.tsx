import { Link } from "react-router-dom";

export default function PrivacyPolicy() {
  return (
    <main className="service-page privacy-policy">
      <h1>Chính sách bảo mật</h1>
      <p>
        Chính sách này mô tả cách MIRA xử lý thông tin bạn cung cấp khi tạo tài
        khoản, mua sắm, đặt lịch tư vấn hoặc liên hệ hỗ trợ trên website.
      </p>

      <section>
        <h2>Thông tin MIRA tiếp nhận</h2>
        <ul>
          <li>Họ tên, email và thông tin hồ sơ bạn chọn cung cấp.</li>
          <li>
            Số điện thoại, địa chỉ giao hàng, thông tin đơn hàng, lịch hẹn và
            nội dung bạn gửi khi cần hỗ trợ.
          </li>
          <li>
            Khi bạn đăng nhập bằng Google, MIRA nhận thông tin tài khoản cần cho
            việc xác thực, bao gồm tên, email đã xác minh và mã định danh
            Google.
          </li>
        </ul>
      </section>

      <section>
        <h2>Cách MIRA sử dụng thông tin</h2>
        <p>
          MIRA dùng thông tin để xác thực tài khoản, xử lý đơn hàng và giao
          hàng, xác nhận lịch hẹn, trả lời yêu cầu hỗ trợ và cá nhân hóa gợi ý
          trang sức. Trình duyệt lưu phiên đăng nhập và dữ liệu như giỏ hàng để
          bạn có thể tiếp tục sử dụng website.
        </p>
        <p>
          Khi bạn đăng ký nhận tin, MIRA sử dụng địa chỉ email bạn đã nhập để
          gửi thông tin về ưu đãi, bộ sưu tập và tin mới. Bạn có thể hủy đăng ký
          từ liên kết trong mỗi bản tin.
        </p>
      </section>

      <section>
        <h2>Quản lý thông tin của bạn</h2>
        <p>
          Bạn có thể xem và chỉnh sửa thông tin trong trang{" "}
          <Link to="/account">Tài khoản MIRA</Link>. Nếu có thắc mắc hoặc muốn
          yêu cầu xử lý dữ liệu cá nhân, bạn có thể liên hệ qua trang{" "}
          <Link to="/support">Hỗ trợ</Link>.
        </p>
      </section>
    </main>
  );
}
