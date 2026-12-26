import { ErrorPage, PageLoading } from "../components/PageState";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { request } from "../lib/api";
import { ArrowRight } from "lucide-react";
import Image from "../components/Image";
type Story = {
  _id: string;
  title: string;
  body: string;
  cover?: string;
  topic?: string;
  to?: string;
  action?: string;
};
const guides: Story[] = [
  {
    _id: "cham-soc-ngoc-trai",
    title: "Giữ ánh ngọc trai qua từng lần đeo",
    cover: "earrings",
    topic: "Bảo quản",
    body: "Ngọc trai có bề mặt xà cừ mềm. Một chiếc túi vải riêng và vài phút chăm sóc sau mỗi lần đeo sẽ giúp hạn chế xước và giữ độ bóng.\n\nHãy đeo ngọc trai sau khi đã trang điểm và đợi nước hoa khô. Trước khi bơi, tắm hoặc tập thể thao, cất trang sức vào túi riêng.\n\nDùng khăn mềm hơi ẩm lau từng viên rồi để khô tự nhiên trên mặt phẳng. Tránh dùng sóng siêu âm, hơi nước nóng hoặc chất tẩy mạnh. Nếu sợi dây có dấu hiệu giãn, hãy mang đến cửa hàng để kiểm tra.",
    to: "/jewelry-care",
    action: "Xem cách chăm sóc từng chất liệu",
  },
  {
    _id: "chon-co-nhan",
    title: "Một chiếc nhẫn vừa tay",
    cover: "rings",
    topic: "Cẩm nang",
    body: "Nhẫn vừa tay khi trượt qua khớp ngón với một chút lực và không để lại vết hằn sâu khi bạn nắm tay.\n\nĐo ngón tay vào cuối ngày, lúc tay ở nhiệt độ bình thường. Dùng một dải giấy mảnh quấn sát quanh gốc ngón, đánh dấu điểm giao nhau rồi đo chiều dài bằng milimét.\n\nNếu khớp ngón lớn, đo cả hai vị trí. Với nhẫn bản rộng, nên thử trực tiếp vì cùng một cỡ nhưng cảm giác đeo có thể chặt hơn.",
    to: "/ring-sizer",
    action: "Mở công cụ đo nhẫn",
  },
  {
    _id: "phoi-day-chuyen",
    title: "Phối dây chuyền theo độ dài",
    cover: "necklaces",
    topic: "Phong cách",
    body: "Bắt đầu với một sợi dây có mặt nhỏ nằm gần xương quai xanh. Thêm một sợi dài hơn để tạo khoảng thở giữa hai lớp.\n\nNếu cả hai sợi đều có mặt, chọn một điểm nhấn chính. Sợi còn lại có thể là dây trơn hoặc một mặt nhỏ cùng màu kim loại.\n\nThử phối trước gương với chiếc áo bạn định mặc. Khi xoay người, hai mặt dây nên có đủ khoảng cách để không va vào nhau.",
    to: "/shop?category=Dây chuyền",
    action: "Khám phá dây chuyền",
  },
];
export default function Journal() {
  const { id } = useParams();
  const [posts, setPosts] = useState<Story[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [query, setQuery] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    request("/editorial/blog", { signal: abort.signal })
      .then(setPosts)
      .catch(() => {
        if (!abort.signal.aborted) setError("Chưa tải được bài viết mới.");
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, []);
  const all = [...posts, ...guides];
  const cover = (s: Story) => "/editorial/" + (s.cover || "atelier") + ".jpg";
  if (id) {
    const post = all.find((x) => x._id === id);
    if (!post)
      return loading ? (
        <PageLoading embedded label="Đang tải bài viết…" />
      ) : (
        <ErrorPage embedded subject="bài viết" code={error ? 500 : 404} />
      );
    return (
      <main className="journal-story">
        <Link to="/blog">← Nhật ký MIRA</Link>
        <article>
          <p className="page-kicker">{post.topic || "Nhật ký"}</p>
          <h1>{post.title}</h1>
          <Image src={cover(post)} alt="" />
          {post.body.split(/\n+/).map((part, i) => (
            <p key={i}>{part}</p>
          ))}
          <Link className="ui-primary" to={post.to || "/products"}>
            {post.action || "Khám phá trang sức"} <ArrowRight size={15} />
          </Link>
        </article>
      </main>
    );
  }
  const shown = all.filter((post) =>
    (post.title + " " + post.body)
      .toLocaleLowerCase("vi")
      .includes(query.trim().toLocaleLowerCase("vi")),
  );
  return (
    <main className="journal">
      <header>
        <div>
          <span className="page-kicker">GÓC CẢM HỨNG</span>
          <h1>Nhật ký MIRA</h1>
        </div>
        <input
          type="search"
          placeholder="Tìm bài viết…"
          aria-label="Tìm bài viết"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </header>
      {error && <p role="status">{error}</p>}
      {!shown.length && <p>Không có bài viết phù hợp.</p>}
      <div>
        {shown.map((post) => (
          <Link key={post._id} to={"/blog/" + post._id}>
            <Image src={cover(post)} alt="" />
            <section>
              <span className="page-kicker">{post.topic || "Nhật ký"}</span>
              <h2>{post.title}</h2>
              <p>{post.body.split("\n")[0]}</p>
              <b>
                Đọc bài viết <ArrowRight size={15} />
              </b>
            </section>
          </Link>
        ))}
      </div>
    </main>
  );
}
