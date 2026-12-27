import { useEffect, useState } from "react";
import { request } from "../lib/api";
import { Link } from "react-router-dom";
const defaults = {
  title: "Trang sức tinh tế",
  accent: "cho mỗi ngày",
  description:
    "Khám phá những thiết kế bằng vàng, bạc và ngọc trai. Chọn một món cho mình hoặc gửi tặng người thương.",
  image: "/editorial/hero.jpg",
  destination: "/products",
};
export function useStorefront() {
  const [data, setData] = useState(defaults),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    request("/editorial/banner", { signal: controller.signal })
      .then((value) => {
        if (value?.title) setData(value);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Không tải được nội dung trang chủ.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);
  return { data, setData, loading, error };
}
export default function Storefront() {
  const { data, setData, loading, error } = useStorefront();
  const [file, setFile] = useState<File>(),
    [preview, setPreview] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  if (loading || error) return <p>{error || "Đang tải…"}</p>;
  return (
    <section className="admin-card editorial banner-editor">
      <h2>Ảnh bìa trang chủ</h2>
      <div
        style={{
          backgroundImage:
            "linear-gradient(90deg,#17120dea,transparent),url(" +
            (preview || data.image) +
            ")",
        }}
      >
        <h2>
          {data.title}
          <br />
          <i>{data.accent}</i>
        </h2>
        <p>{data.description}</p>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMessage("");
          try {
            let image = data.image;
            if (file)
              image = (
                await request("/uploads/products", {
                  method: "POST",
                  headers: { "Content-Type": file.type },
                  body: file,
                })
              ).url;
            const result = await request("/editorial/banner", {
              method: "PUT",
              body: JSON.stringify({ ...data, image }),
            });
            setData(result);
            setFile(undefined);
            setMessage("Đã cập nhật trang chủ.");
          } catch (err: any) {
            setMessage(err.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {(["title", "accent", "description"] as const).map((key) => (
          <label key={key}>
            {
              {
                title: "Dòng tiêu đề",
                accent: "Dòng nhấn",
                description: "Giới thiệu",
              }[key]
            }
            <input
              required
              maxLength={key === "description" ? 140 : 26}
              value={data[key]}
              onChange={(e) => setData({ ...data, [key]: e.target.value })}
            />
          </label>
        ))}
        <label>
          Trang đích của nút khám phá
          <select
            value={data.destination}
            onChange={(e) => setData({ ...data, destination: e.target.value })}
          >
            <option value="/products">Tất cả sản phẩm</option>
            <option value="/shop?promotion=active">Ưu đãi</option>
            <option value="/shop?collection=cuoi">Trang sức cưới</option>
            <option value="/shop?collection=vang">Trang sức vàng</option>
            <option value="/shop?collection=bac">Trang sức bạc</option>
          </select>
        </label>
        <label>
          Ảnh ngang JPG, PNG hoặc WebP, tối đa 5 MB
          <input
            key={data.image}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const next = e.target.files?.[0];
              if (next && next.size > 5 * 1024 * 1024) {
                setMessage("Ảnh vượt quá 5 MB.");
                e.target.value = "";
                setFile(undefined);
                return;
              }
              setFile(next);
              setMessage("");
            }}
          />
        </label>
        <div>
          <button className="ui-primary" disabled={busy}>
            {busy ? "Đang lưu…" : "Lưu và công khai"}
          </button>{" "}
          <button
            className="ui-secondary"
            type="button"
            onClick={() => {
              setData(defaults);
              setFile(undefined);
              setMessage("Bấm lưu để áp dụng nội dung mặc định.");
            }}
          >
            Dùng mẫu mặc định
          </button>{" "}
          <Link to="/">Xem cửa hàng →</Link>
        </div>
        <p role="status">{message}</p>
      </form>
    </section>
  );
}
