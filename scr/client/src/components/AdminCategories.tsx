import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { request } from "../lib/api";
import { normalizeSearch } from "../lib/commerce";
import { notify } from "../lib/notifications";
import type { Category, useCategories } from "../controllers/useCategories";
import "./admin-categories.css";

export default function AdminCategories({
  catalog,
  products,
}: {
  catalog: ReturnType<typeof useCategories>;
  products: { category: string }[];
}) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<Category | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [remove, setRemove] = useState<string | null>(null);
  const counts = new Map<string, number>();
  for (const p of products)
    counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
  const rows = catalog.rows.filter((r) =>
    normalizeSearch(r.name).includes(normalizeSearch(query.trim())),
  );
  function edit(row: Category | null) {
    setEditing(row);
    setName(row?.name ?? "");
    setError("");
    setRemove(null);
  }
  async function mutate(
    row: Category | null,
    changes: { name?: string; visible?: boolean } | null,
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await request(
        "/categories" + (row ? "/" + encodeURIComponent(row.key) : ""),
        {
          method: !changes ? "DELETE" : row ? "PATCH" : "POST",
          body: changes ? JSON.stringify(changes) : undefined,
        },
      );
      if (changes?.name || editing?.key === row?.key) edit(null);
      if (changes?.name) setQuery("");
      setRemove(null);
      await catalog.reload();
      notify(
        !changes
          ? "Đã xóa danh mục"
          : !row
            ? "Đã thêm danh mục"
            : "Đã cập nhật danh mục",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể lưu danh mục.");
    } finally {
      setBusy(false);
    }
  }
  function save(event: FormEvent) {
    event.preventDefault();
    void mutate(editing, { name: name.trim() });
  }
  if (catalog.loading) return <p role="status">Đang tải danh mục…</p>;
  if (catalog.error)
    return (
      <div className="admin-card" role="alert">
        {catalog.error} <button onClick={catalog.reload}>Thử lại</button>
      </div>
    );
  return (
    <section className="admin-card admin-full category-manager">
      <div className="cat-heading">
        <div>
          <h2>Danh mục sản phẩm ({catalog.rows.length})</h2>
          <p>
            Khi ẩn danh mục khỏi menu và bộ lọc, sản phẩm vẫn hiển thị trên cửa
            hàng. Chỉ xóa được danh mục tự tạo chưa có sản phẩm.
          </p>
        </div>
        <label className="cat-search">
          <Search size={17} />
          <input
            type="search"
            aria-label="Tìm danh mục"
            placeholder="Tìm danh mục"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <form onSubmit={save} className="cat-form">
        <label>
          {editing ? "Đổi tên hiển thị" : "Tên danh mục mới"}
          <input
            id="category-name"
            required
            maxLength={80}
            value={name}
            placeholder="Ví dụ: Trâm cài áo"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button className="cat-save" disabled={busy || !name.trim()}>
          {!editing && <Plus size={16} />}
          {editing ? "Lưu thay đổi" : "Thêm danh mục"}
        </button>
        {editing && (
          <button type="button" disabled={busy} onClick={() => edit(null)}>
            Hủy
          </button>
        )}
      </form>
      {error && <p role="alert">{error}</p>}
      <div className="cat-line cat-head">
        <span>Danh mục</span>
        <span>Sản phẩm</span>
        <span>Hiển thị</span>
        <span>Thao tác</span>
      </div>
      {!rows.length && <p role="status">Không tìm thấy danh mục phù hợp.</p>}
      {rows.map((row) => {
        const count = counts.get(row.key) ?? 0;
        return (
          <div className="cat-line" key={row.key}>
            <div>
              <b>{row.name}</b>
              {row.standard && <small>Hệ thống</small>}
            </div>
            <span>
              {count}
              <span className="cat-mobile"> sản phẩm</span>
            </span>
            <button
              disabled={busy}
              className="cat-state"
              aria-label={(row.visible ? "Ẩn " : "Hiện ") + row.name}
              onClick={() => mutate(row, { visible: !row.visible })}
            >
              {row.visible ? <Eye size={16} /> : <EyeOff size={16} />}
              {row.visible ? "Đang hiện" : "Đã ẩn"}
            </button>
            <div className="cat-actions">
              {remove === row.key ? (
                <>
                  <span>Xóa?</span>
                  <button
                    className="cat-delete"
                    disabled={busy}
                    onClick={() => mutate(row, null)}
                  >
                    Xác nhận
                  </button>
                  <button disabled={busy} onClick={() => setRemove(null)}>
                    Hủy
                  </button>
                </>
              ) : (
                <>
                  <button
                    aria-label={"Sửa " + row.name}
                    disabled={busy}
                    onClick={() => {
                      edit(row);
                      document.getElementById("category-name")?.focus();
                    }}
                  >
                    <Pencil size={15} /> Sửa
                  </button>
                  {!row.standard && (
                    <button
                      className="cat-delete"
                      aria-label={"Xóa " + row.name}
                      title={
                        count
                          ? "Chuyển hết sản phẩm trước khi xóa"
                          : "Xóa danh mục"
                      }
                      disabled={busy || count > 0}
                      onClick={() => setRemove(row.key)}
                    >
                      <Trash2 size={15} /> Xóa
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
