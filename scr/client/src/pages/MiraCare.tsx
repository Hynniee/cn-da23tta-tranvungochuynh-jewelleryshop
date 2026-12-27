import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Gem,
  PackageOpen,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import "./mira-care.css";

const steps = [
  {
    icon: PackageOpen,
    title: "Khi mở hộp",
    text: "Đặt hộp trên mặt phẳng, lấy từng món ra trên một tấm khăn mềm. Kiểm tra khóa, chốt và các chi tiết đính kèm. Giữ lại hộp và thông tin đơn hàng để tiện đối chiếu khi cần hỗ trợ.",
  },
  {
    icon: Sparkles,
    title: "Sau mỗi lần đeo",
    text: "Dùng khăn mềm, sạch và không xơ lau nhẹ dấu tay. Với ngọc trai, lau từng viên rồi để khô tự nhiên. Nếu chưa rõ loại đá hoặc lớp mạ, hãy hỏi chuyên viên trước khi dùng dung dịch vệ sinh.",
  },
  {
    icon: ShieldCheck,
    title: "Khi cất giữ",
    text: "Đóng khóa dây chuyền, đặt dây thẳng trong ngăn riêng và để bông tai theo đôi. Tách các món có cạnh cứng hoặc đính đá khỏi bề mặt dễ xước. Chọn nơi khô thoáng, tránh ánh nắng trực tiếp.",
  },
];

export default function MiraCare() {
  return (
    <main className="mira-care">
      <section className="mc-intro">
        <div>
          <span className="mc-kicker">
            <Gem size={18} /> CHĂM SÓC TRANG SỨC
          </span>
          <h1>MIRA Care</h1>
          <p>
            Từ lúc mở hộp đến những lần đeo sau này, mỗi chất liệu cần một cách
            chăm sóc riêng. Cùng MIRA chọn cách làm sạch và cất giữ phù hợp cho
            món trang sức của bạn.
          </p>
          <Link to="/jewelry-care">
            Xem hướng dẫn theo chất liệu <ArrowUpRight size={17} />
          </Link>
        </div>
        <img src="/editorial/atelier.jpg" alt="" />
      </section>
      <section className="mc-routine">
        <h2>Chăm sóc tại nhà</h2>
        <div>
          {steps.map(({ icon: Icon, title, text }) => (
            <article key={title}>
              <Icon size={26} strokeWidth={1.4} />
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="mc-service">
        <div>
          <h2>Khi nào cần đến cửa hàng?</h2>
          <p>
            Nếu khóa khó đóng, đá lung lay hoặc chấu hay mắc vào vải, hãy ngừng
            đeo và cất riêng các chi tiết rời. Mang theo mã đơn khi đến cửa hàng
            để chuyên viên kiểm tra và trao đổi chi phí, thời gian trước khi
            thực hiện.
          </p>
        </div>
        <nav aria-label="Hỗ trợ sau mua">
          <Link to="/appointments">
            Đặt lịch tại cửa hàng <ArrowUpRight size={17} />
          </Link>
          <Link to="/services/maintenance">
            Quy trình bảo dưỡng <ArrowUpRight size={17} />
          </Link>
          <Link to="/support">
            Nhắn với MIRA <ArrowUpRight size={17} />
          </Link>
        </nav>
      </section>
    </main>
  );
}
