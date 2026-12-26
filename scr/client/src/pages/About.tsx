import { Gem, HeartHandshake, Sparkles } from "lucide-react";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import Image from "../components/Image";
import { collections } from "../lib/collections";
import "./about.css";

const materialCollections = ["vang", "bac", "ngoc-trai", "da-mau"];

const services = [
  {
    title: "Chế tác riêng",
    description:
      "Cùng chuyên viên trao đổi về kiểu dáng, chất liệu, loại đá và ngân sách để chọn phương án phù hợp với ý tưởng của bạn.",
    path: "/services/bespoke",
    label: "Tìm hiểu dịch vụ chế tác",
    icon: Gem,
  },
  {
    title: "Bảo dưỡng trang sức",
    description:
      "Khi khóa khó đóng, bề mặt xỉn màu hoặc chấu giữ đá có dấu hiệu lỏng, bạn có thể gửi sản phẩm để được kiểm tra.",
    path: "/services/maintenance",
    label: "Xem quy trình bảo dưỡng",
    icon: Sparkles,
  },
  {
    title: "Hỗ trợ thu đổi",
    description:
      "MIRA đối chiếu thông tin mua hàng, chất liệu và tình trạng thực tế để xác nhận điều kiện thu đổi cho từng sản phẩm.",
    path: "/policies/exchange",
    label: "Xem chính sách thu đổi",
    icon: HeartHandshake,
  },
];

export default function About() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Về MIRA | MIRA Fine Jewelry & Atelier";
    return () => {
      document.title = previousTitle;
    };
  }, []);

  return (
    <main className="mira-about">
      <section className="mira-about-hero" aria-labelledby="about-title">
        <div className="mira-about-hero-copy">
          <nav className="mira-about-breadcrumb" aria-label="Đường dẫn">
            <Link to="/">Trang chủ</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Về MIRA</span>
          </nav>
          <p className="mira-about-label">MIRA FINE JEWELRY &amp; ATELIER</p>
          <h1 id="about-title">
            <span>Trang sức mang</span>
            <em>dấu ấn riêng</em>
          </h1>
          <p>
            MIRA theo đuổi thiết kế tinh giản để những món trang sức bạn yêu
            thích có thể đồng hành từ ngày thường đến những dịp đáng nhớ.
          </p>
          <div className="mira-about-actions">
            <Link to="/shop" className="gold-btn">
              Khám phá bộ sưu tập
            </Link>
            <Link to="/appointments" className="ghost-btn">
              Đặt lịch tại cửa hàng
            </Link>
          </div>
        </div>
        <Image
          src="/editorial/rings.jpg"
          alt="Cận cảnh nhẫn đính đá"
          fetchPriority="high"
        />
      </section>

      <section
        className="mira-about-story mira-about-container"
        aria-labelledby="about-story"
      >
        <Image src="/editorial/atelier.jpg" alt="" loading="lazy" />
        <div>
          <p className="mira-about-label">CÂU CHUYỆN MIRA</p>
          <h2 id="about-story">Vẻ đẹp từ những đường nét tinh giản</h2>
          <p>
            Một đôi bông tai gọn nhẹ cho ngày đi làm, một sợi dây chuyền được
            chọn làm quà hay một chiếc nhẫn đánh dấu lời hứa. Những khoảnh khắc
            ấy là nguồn cảm hứng cho cách MIRA tuyển chọn và thiết kế trang sức.
          </p>
          <h3>Từng chi tiết đều ảnh hưởng đến cảm giác đeo</h3>
          <p>
            Tỷ lệ mặt nhẫn, chiều dài dây và kiểu khóa quyết định cách món trang
            sức nằm trên tay hay cổ. Khi chọn mua, hãy xem chất liệu, kích thước
            và thông tin đá đính kèm tại trang sản phẩm để tìm mẫu hợp với thói
            quen đeo của bạn.
          </p>
        </div>
      </section>

      <section
        className="mira-about-materials"
        aria-labelledby="about-materials"
      >
        <div className="mira-about-container">
          <h2 id="about-materials">Khám phá theo chất liệu</h2>
          <div className="mira-about-material-grid">
            {materialCollections.map((slug) => {
              const collection = collections[slug];
              return (
                <Link key={slug} to={`/shop?collection=${slug}`}>
                  <h3>{collection.title}</h3>
                  <p>{collection.description}</p>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section
        className="mira-about-services mira-about-container"
        aria-labelledby="about-services"
      >
        <h2 id="about-services">Dịch vụ tại MIRA</h2>
        <div className="mira-about-service-grid">
          {services.map(({ title, description, path, label, icon: Icon }) => (
            <article key={path}>
              <Icon size={26} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{description}</p>
              <Link to={path}>{label}</Link>
            </article>
          ))}
        </div>
      </section>

      <section
        className="mira-about-faq mira-about-container"
        aria-labelledby="about-faq"
      >
        <div>
          <h2 id="about-faq">Câu hỏi thường gặp</h2>
          <Link to="/support">Liên hệ hỗ trợ</Link>
        </div>
        <div>
          <details>
            <summary>Làm sao để chọn đúng kích cỡ nhẫn khi mua online?</summary>
            <p>
              Bạn có thể đo đường kính trong của chiếc nhẫn đang đeo vừa hoặc đo
              chu vi ngón tay, sau đó đối chiếu với{" "}
              <Link to="/ring-sizer">hướng dẫn đo kích cỡ nhẫn</Link>. Nếu nằm giữa
              hai kích cỡ, hãy hỏi MIRA để được tư vấn theo kiểu nhẫn bạn chọn.
            </p>
          </details>
          <details>
            <summary>Có thể xem và thử trang sức trực tiếp không?</summary>
            <p>
              Bạn có thể <Link to="/appointments">đặt lịch tại cửa hàng</Link> ở
              TP. Hồ Chí Minh hoặc Hà Nội. Nếu đã để ý một mẫu, hãy ghi tên sản
              phẩm trong yêu cầu để MIRA kiểm tra trước buổi hẹn.
            </p>
          </details>
          <details>
            <summary>Nên bảo quản trang sức như thế nào?</summary>
            <p>
              Cất từng món riêng để hạn chế trầy xước và tránh để trang sức tiếp
              xúc với mỹ phẩm hoặc hóa chất. Xem{" "}
              <Link to="/jewelry-care">cẩm nang bảo quản</Link> để chọn cách vệ
              sinh phù hợp với chất liệu và loại đá.
            </p>
          </details>
        </div>
      </section>
    </main>
  );
}
