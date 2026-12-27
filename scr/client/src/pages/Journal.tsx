import { journalCover } from "../lib/journalCover";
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
  const all = [...posts].sort((a, b) => Number(!!b.topic) - Number(!!a.topic));
  const cover = (s: Story) => journalCover(s.cover);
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
      {loading && <p role="status">Đang tải nhật ký…</p>}
      {!loading && !error && !shown.length && <p>Không có bài viết phù hợp.</p>}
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
