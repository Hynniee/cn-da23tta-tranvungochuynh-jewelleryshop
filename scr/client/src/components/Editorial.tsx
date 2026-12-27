import { Eye, EyeOff, Undo2 } from "lucide-react";
import AdminPager from "./AdminPager";
import { journalCover } from "../lib/journalCover";
import { notify } from "../lib/notifications";
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { request } from "../lib/api";
import { orderLabels } from "../lib/commerce";
type Review = {
  _id: string;
  rating: number;
  hidden: boolean;
  comment: string;
  product?: { name: string };
  user?: { name: string };
};
export function Reviews({
  compact = false,
  includeShowcase = false,
}: {
  compact?: boolean;
  includeShowcase?: boolean;
}) {
  const [page, setPage] = useState(1),
    [data, setData] = useState<{
      rows: Review[];
      pages: number;
      total: number;
    }>(),
    [error, setError] = useState(""),
    [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    request(
      "/editorial/reviews?page=" +
        page +
        (includeShowcase ? "&includeShowcase=1" : ""),
    )
      .then((d) => {
        if (!active) return;
        if (page > Math.max(1, d.pages)) setPage(Math.max(1, d.pages));
        else setData(d);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [page, refresh, includeShowcase]);
  return (
    <section className="admin-card editorial">
      <h2>Đánh giá sản phẩm</h2>
      {error && <p role="alert">{error}</p>}
      {!data?.rows.length && !error && (
        <p>{data ? "Chưa có đánh giá" : "Đang tải…"}</p>
      )}
      {data?.rows.slice(0, compact ? 3 : undefined).map((row) => (
        <article key={row._id}>
          <strong>
            {row.rating} ★ · {row.product?.name || "Sản phẩm đã gỡ"}
          </strong>
          <p>
            {row.user?.name} · {row.comment}
          </p>
          {row.hidden && <small>Đã ẩn · </small>}
          {!compact && (
            <button
              className="ui-secondary"
              onClick={async () => {
                try {
                  await request("/editorial/reviews/" + row._id, {
                    method: "PATCH",
                    body: JSON.stringify({ hidden: !row.hidden }),
                  });
                  setRefresh((x) => x + 1);
                } catch (e: any) {
                  setError(e.message);
                }
              }}
            >
              {row.hidden ? "Hiện lại" : "Ẩn đánh giá"}
            </button>
          )}
        </article>
      ))}
      {compact ? (
        <Link to="/admin?tab=reviews">Quản lý đánh giá →</Link>
      ) : (
        <AdminPager
          label="đánh giá"
          summary={data?.total + " đánh giá"}
          page={page}
          pages={data?.pages || 1}
          onChange={setPage}
        />
      )}
    </section>
  );
}
export function StatusPie({ orders }: { orders: { status: string }[] }) {
  const counts = new Map<string, number>();
  orders.forEach((o) => counts.set(o.status, (counts.get(o.status) || 0) + 1));
  let start = 0;
  const palette: Record<string, string> = {
    pending_payment: "#da8217",
    pending: "#3972c6",
    confirmed: "#754bb8",
    shipping: "#138ba7",
    delivered: "#7b932e",
    completed: "#087958",
    cancelled: "#c43d52",
  };
  const parts = Array.from(counts, ([key, n]) => {
    const from = start;
    start += (100 * n) / orders.length;
    return { key, n, color: palette[key] || "#657080", from, end: start };
  });
  return (
    <section className="admin-card editorial">
      <h2>Trạng thái đơn hàng</h2>
      <div className="order-pie">
        <div
          style={{
            background: parts.length
              ? "conic-gradient(" +
                parts
                  .map((p) => p.color + " " + p.from + "% " + p.end + "%")
                  .join(",") +
                ")"
              : "#eee",
          }}
        >
          <b>{orders.length} đơn</b>
        </div>
        <section>
          {parts.map((p) => (
            <p key={p.key}>
              <span style={{ color: p.color }}>●</span>{" "}
              {orderLabels[p.key] || p.key} · {p.n}
            </p>
          ))}
        </section>
      </div>
    </section>
  );
}
type Post = {
  cover?: string;
  _id?: string;
  title: string;
  body: string;
  published: boolean;
};
const empty = { cover: "atelier", title: "", body: "", published: false };
export function Blog() {
  const [uploading, setUploading] = useState(false);
  async function uploadCover(file: File) {
    setError("");
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      setError("Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB.");
      return;
    }
    setUploading(true);
    try {
      const result = await request("/uploads/covers", {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      setForm((previous) => ({ ...previous, cover: result.url }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setUploading(false);
    }
  }
  const [posts, setPosts] = useState<Post[]>([]),
    [form, setForm] = useState<Post>(empty),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    request("/editorial/posts")
      .then(setPosts)
      .finally(() => setLoading(false))
      .catch((e) => setError(e.message));
  }, []);
  const [query, setQuery] = useState(""),
    [loading, setLoading] = useState(true);
  const currentPost = posts.find((p) => p._id === form._id);
  async function toggleVisibility() {
    if (!currentPost?._id || busy || uploading) return;
    setBusy(true);
    setError("");
    const published = !currentPost.published;
    try {
      await request("/editorial/posts/" + currentPost._id + "/visibility", {
        method: "PATCH",
        body: JSON.stringify({ published }),
      });
      setPosts((prev) =>
        prev.map((p) => (p._id === currentPost._id ? { ...p, published } : p)),
      );
      setForm((prev) => ({ ...prev, published }));
      notify(
        published
          ? "Đã hiện bài viết trên Nhật ký"
          : "Đã ẩn bài viết khỏi Nhật ký",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể cập nhật bài viết");
    } finally {
      setBusy(false);
    }
  }
  const shown = posts.filter((p) =>
    p.title
      .toLocaleLowerCase("vi")
      .includes(query.trim().toLocaleLowerCase("vi")),
  );
  return (
    <section className="journal-desk">
      <aside className="admin-card">
        <div className="desk-tools">
          <h2>Bài viết ({posts.length})</h2>
          <button
            disabled={busy || uploading}
            className="ui-secondary"
            onClick={() => setForm(empty)}
          >
            + Viết mới
          </button>
        </div>
        <input
          type="search"
          aria-label="Tìm bài viết"
          placeholder="Tìm theo tiêu đề…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {loading ? (
          <p>Đang tải bài viết…</p>
        ) : (
          !shown.length && <p>Không có bài viết phù hợp.</p>
        )}
        {shown.map((p) => (
          <button
            type="button"
            disabled={busy || uploading}
            className="story-row"
            key={p._id}
            aria-pressed={p._id === form._id}
            onClick={() => {
              setForm(p);
              setError("");
            }}
          >
            <img src={journalCover(p.cover)} alt="" />
            <span>
              <strong>{p.title}</strong>
              <small>{p.published ? "Đã đăng" : "Bản nháp"}</small>
            </span>
          </button>
        ))}
      </aside>
      <div className="admin-card">
        <div className="desk-tools">
          <h2>{form._id ? "Chỉnh sửa bài viết" : "Viết bài mới"}</h2>
          {form._id && posts.find((p) => p._id === form._id)?.published && (
            <Link target="_blank" to={"/blog/" + form._id}>
              Xem bài đã đăng ↗
            </Link>
          )}
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (uploading || busy) return;
            if (!form.title.trim() || !form.body.trim()) {
              setError("Nhập tiêu đề và nội dung bài viết.");
              return;
            }
            setBusy(true);
            setError("");
            try {
              const post = await request("/editorial/posts", {
                method: "POST",
                body: JSON.stringify(form),
              });
              setPosts((prev) => [
                post,
                ...prev.filter((p) => p._id !== post._id),
              ]);
              setForm(post);
              notify(
                form._id
                  ? "Đã lưu bài viết"
                  : "Đã lưu bản nháp. Bấm Hiện bài viết để đăng.",
              );
            } catch (e: any) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Tiêu đề · {form.title.length}/150
            <input
              required
              maxLength={150}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </label>
          <label>
            Ảnh bìa
            <select
              disabled={uploading || busy}
              value={form.cover || "atelier"}
              onChange={(e) => setForm({ ...form, cover: e.target.value })}
            >
              {form.cover?.startsWith("/") && (
                <option value={form.cover}>Ảnh đã tải lên</option>
              )}
              {Object.entries({
                "discover-rings": "Cận cảnh nhẫn",
                "discover-earrings": "Bông tai phối đồ",
                "discover-necklaces": "Mặt dây",
                "discover-bracelets": "Lắc tay",
                atelier: "Cặp nhẫn",
                rings: "Nhẫn",
                necklaces: "Dây chuyền",
                earrings: "Bông tai",
                bracelets: "Vòng tay",
                hero: "Bộ sưu tập",
              }).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="cover-upload">
            {uploading ? "Đang tải ảnh…" : "Tải ảnh bìa từ máy"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy || uploading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void uploadCover(file);
              }}
            />
            <small>JPG, PNG, WebP · Tối đa 5 MB</small>
          </label>
          <img
            width="175"
            height="100"
            style={{ objectFit: "cover" }}
            alt="Ảnh bìa bài viết"
            src={journalCover(form.cover)}
          />
          <label>
            Nội dung · {form.body.length}/20000
            <textarea
              required
              rows={8}
              maxLength={20000}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
            />
          </label>
          <div className="journal-actions">
            <button disabled={busy || uploading} className="ui-primary">
              {form._id ? "Lưu bài viết" : "Lưu bản nháp"}
            </button>
            {currentPost && (
              <>
                <button
                  type="button"
                  className="ui-secondary visibility-toggle"
                  disabled={busy || uploading}
                  onClick={toggleVisibility}
                >
                  {currentPost.published ? (
                    <>
                      <EyeOff size={16} />
                      Ẩn bài viết
                    </>
                  ) : (
                    <>
                      <Eye size={16} />
                      Hiện bài viết
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="ui-secondary"
                  disabled={busy || uploading}
                  onClick={() => {
                    setForm(empty);
                    setError("");
                  }}
                >
                  <Undo2 size={16} />
                  Hủy sửa
                </button>
              </>
            )}
          </div>
        </form>
        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  );
}
