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
    [data, setData] = useState<{ rows: Review[]; more: boolean }>(),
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
        if (active) setData(d);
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
      {data?.rows.slice(0, compact ? 3 : 20).map((row) => (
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
        <>
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Trang trước
          </button>{" "}
          {page}{" "}
          <button disabled={!data?.more} onClick={() => setPage(page + 1)}>
            Trang sau
          </button>
        </>
      )}
    </section>
  );
}
export function StatusPie({ orders }: { orders: { status: string }[] }) {
  const counts = new Map<string, number>();
  orders.forEach((o) => counts.set(o.status, (counts.get(o.status) || 0) + 1));
  let start = 0;
  const parts = Array.from(counts, ([key, n], i) => {
    const from = start;
    start += (100 * n) / orders.length;
    return { key, n, color: "hsl(" + i * 137 + " 38% 45%)", from, end: start };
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
            disabled={busy}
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
            disabled={busy}
            className="story-row"
            key={p._id}
            aria-pressed={p._id === form._id}
            onClick={() => {
              setForm(p);
              setError("");
            }}
          >
            <img src={"/editorial/" + (p.cover || "atelier") + ".jpg"} alt="" />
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
              notify("Đã lưu bài viết");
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
              value={form.cover || "atelier"}
              onChange={(e) => setForm({ ...form, cover: e.target.value })}
            >
              {Object.entries({
                atelier: "Xưởng chế tác",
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
          <img
            width="175"
            height="100"
            style={{ objectFit: "cover" }}
            alt="Ảnh bìa bài viết"
            src={"/editorial/" + (form.cover || "atelier") + ".jpg"}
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
          <label>
            <input
              type="checkbox"
              checked={form.published}
              onChange={(e) =>
                setForm({ ...form, published: e.target.checked })
              }
            />{" "}
            Công khai trên website
          </label>
          <button disabled={busy} className="ui-primary">
            Lưu bài viết
          </button>
          {form._id && (
            <button type="button" onClick={() => setForm(empty)}>
              Hủy sửa
            </button>
          )}
        </form>
        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  );
}
