import AdminPager from "./AdminPager";
import { useEffect, useState, useRef, type FormEvent } from "react";
import { Crown, RefreshCw, Search, Settings2, X } from "lucide-react";
import { request } from "../lib/api";
import type { Tier } from "./Membership";
import "./admin-membership.css";

type Reward = {
  tier: string;
  percent: number;
  cap: number;
  endsAt: string;
  used: boolean;
  sent: boolean;
  queued: boolean;
};
type Member = {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  tier: string;
  points: number;
  vouchers: Reward[];
};
type Program = {
  pageSize: number;
  tiers: Tier[];
  revision: number;
  counts: Record<string, number>;
  pointValue: number;
  members: Member[];
};
const fmt = (n: number) => n.toLocaleString("vi-VN");

export default function AdminMembership() {
  const [data, setData] = useState<Program>();
  const [search, setSearch] = useState(""),
    [tier, setTier] = useState(""),
    [page, setPage] = useState(1);
  const [reload, setReload] = useState(0),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const [selected, setSelected] = useState<Member | "settings">();
  const [saving, setSaving] = useState(false),
    [saveError, setSaveError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(
      () => {
        const query = new URLSearchParams({ search, tier, page: String(page) });
        request("/customers/membership?" + query, { signal: controller.signal })
          .then((result) => {
            if (!controller.signal.aborted) setData(result);
          })
          .catch((e) => {
            if (!controller.signal.aborted)
              setError(
                !e.status || e.status >= 500
                  ? "Chưa tải được danh sách thành viên. Vui lòng thử lại."
                  : e.message,
              );
          })
          .finally(() => {
            if (!controller.signal.aborted) setLoading(false);
          });
      },
      search ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, tier, page, reload]);
  useEffect(() => {
    if (!selected) return;
    const d = dialog.current!;
    d.showModal();
    setSaveError("");
    return () => d.close();
  }, [selected]);
  const total = data
    ? tier
      ? data.counts[tier] || 0
      : Object.values(data.counts).reduce((sum, n) => sum + n, 0)
    : 0;
  const pages = Math.max(1, Math.ceil(total / (data?.pageSize || 10)));
  function filter(id: string) {
    setTier(id);
    setPage(1);
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!data || saving) return;
    const form = new FormData(e.currentTarget);
    const tiers = data.tiers.map((t) => ({
      id: t.id,
      points: Number(form.get(t.id + "points")),
      percent: Number(form.get(t.id + "percent")),
      cap: Number(form.get(t.id + "cap")),
    }));
    setSaving(true);
    setSaveError("");
    try {
      await request("/customers/membership", {
        method: "PUT",
        body: JSON.stringify({ tiers, revision: data.revision }),
      });
      setSelected(undefined);
      setSaved(true);
      setPage(1);
      setReload((n) => n + 1);
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="admin-full am-program">
      <div className="am-toolbar">
        <p>
          Mỗi {fmt(data?.pointValue ?? 10000)}₫ tiền hàng sau giảm giá được 1
          điểm. Chỉ tính đơn đã thanh toán và hoàn tất.
        </p>
        <button
          className="admin-primary"
          disabled={!data || loading || !!error}
          onClick={() => {
            setSelected("settings");
            setSaved(false);
          }}
        >
          <Settings2 size={17} /> Cấu hình hạng
        </button>
      </div>
      {saved && <p role="status">Đã lưu cấu hình hạng thành viên.</p>}
      {error && (
        <div className="am-retry" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="admin-primary"
            disabled={loading}
            onClick={() => setReload((n) => n + 1)}
          >
            <RefreshCw size={16} aria-hidden="true" /> Thử lại
          </button>
        </div>
      )}
      {data && (
        <>
          <div className="am-levels">
            {data.tiers.map((t) => (
              <button
                key={t.id}
                className={"am-" + t.id}
                aria-pressed={tier === t.id}
                onClick={() => filter(tier === t.id ? "" : t.id)}
              >
                <b>
                  <Crown size={19} />
                  {t.name}
                </b>
                <span>
                  <strong>{fmt(data.counts[t.id] || 0)}</strong> thành viên
                </span>
                <span>Từ {fmt(t.points)} điểm</span>
                <span>
                  Giảm {t.percent}% · Tối đa {fmt(t.cap)}₫
                </span>
              </button>
            ))}
          </div>
          <div className="admin-card customer-management">
            <div className="admin-toolbar">
              <h2>
                {tier
                  ? "Hạng " + data.tiers.find((t) => t.id === tier)?.name
                  : "Tất cả thành viên"}{" "}
                ({total})
              </h2>
              {tier && (
                <button className="am-clear" onClick={() => filter("")}>
                  Bỏ lọc <X size={15} />
                </button>
              )}
              <div className="customer-search" role="search">
                <Search size={18} />
                <input
                  aria-label="Tìm thành viên"
                  placeholder="Tìm theo tên, email hoặc số điện thoại"
                  value={search}
                  maxLength={100}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
                {search && (
                  <button
                    aria-label="Xóa tìm kiếm"
                    onClick={() => {
                      setSearch("");
                      setPage(1);
                    }}
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            </div>
            {!error && (
              <div className="decision-table-scroll">
                <table className="decision-table">
                  <thead>
                    <tr>
                      <th>Khách hàng</th>
                      <th>Hạng</th>
                      <th>Điểm tích lũy</th>
                      <th>Voucher đã cấp</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!loading &&
                      data.members.map((m) => (
                        <tr key={m._id}>
                          <td>
                            <b>{m.name}</b>
                            <br />
                            {m.email}
                          </td>
                          <td>
                            {data.tiers.find((t) => t.id === m.tier)?.name}
                          </td>
                          <td>{fmt(m.points)}</td>
                          <td>{m.vouchers.length}</td>
                          <td>
                            <button
                              aria-haspopup="dialog"
                              onClick={() => setSelected(m)}
                            >
                              Xem chi tiết
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {!loading && !data.members.length && (
                  <p>Không tìm thấy thành viên phù hợp.</p>
                )}
              </div>
            )}
            <AdminPager
              label="hạng thành viên"
              summary={total + " thành viên"}
              page={page}
              pages={pages}
              disabled={loading}
              onChange={setPage}
            />
          </div>
          {selected && (
            <dialog
              className="customer-detail"
              ref={dialog}
              aria-labelledby="am-title"
              onCancel={(e) => {
                e.preventDefault();
                if (!saving) setSelected(undefined);
              }}
              onClick={(e) => {
                if (e.target === e.currentTarget && !saving)
                  setSelected(undefined);
              }}
            >
              <div className="customer-sheet">
                <header>
                  <Crown size={22} />
                  <h2 id="am-title">
                    {selected === "settings"
                      ? "Cấu hình hạng"
                      : "Chi tiết thành viên"}
                  </h2>
                  <button
                    aria-label="Đóng"
                    disabled={saving}
                    onClick={() => setSelected(undefined)}
                  >
                    <X size={18} />
                  </button>
                </header>
                {selected === "settings" ? (
                  <form onSubmit={save}>
                    <p>
                      Mốc điểm thay đổi sẽ cập nhật hạng của khách. Ưu đãi mới
                      chỉ áp dụng cho mã cấp sau khi lưu. Mỗi hạng cấp mã một
                      lần, có hạn 30 ngày.
                    </p>
                    {data.tiers.map((t) => (
                      <fieldset key={t.id} className="am-fields">
                        <legend>{t.name}</legend>
                        <label>
                          Điểm tối thiểu
                          <input
                            name={t.id + "points"}
                            required
                            type="number"
                            min={0}
                            max={100000000}
                            defaultValue={t.points}
                            readOnly={t.id === "bronze"}
                          />
                        </label>
                        <label>
                          Giảm (%)
                          <input
                            name={t.id + "percent"}
                            required
                            type="number"
                            min={1}
                            max={100}
                            defaultValue={t.percent}
                          />
                        </label>
                        <label>
                          Tối đa (₫)
                          <input
                            name={t.id + "cap"}
                            required
                            type="number"
                            min={1}
                            max={1000000000}
                            defaultValue={t.cap}
                          />
                        </label>
                      </fieldset>
                    ))}
                    {saveError && <p role="alert">{saveError}</p>}
                    <button className="admin-primary" disabled={saving}>
                      {saving ? "Đang lưu…" : "Lưu cấu hình"}
                    </button>
                  </form>
                ) : (
                  <>
                    <div className="customer-identity">
                      <h3>{selected.name}</h3>
                      <span>{selected.email}</span>
                      <span>{selected.phone}</span>
                      <strong>
                        Hạng{" "}
                        {data.tiers.find((t) => t.id === selected.tier)?.name} ·{" "}
                        {fmt(selected.points)} điểm
                      </strong>
                    </div>
                    <h3>Voucher đã cấp</h3>
                    {!selected.vouchers.length && (
                      <p>
                        Chưa có voucher. Hệ thống kiểm tra quyền lợi khi khách
                        đăng nhập, mở tài khoản hoặc hoàn tất đơn hàng.
                      </p>
                    )}
                    {selected.vouchers.map((v) => (
                      <div className="am-voucher" key={v.tier}>
                        <b>
                          {data.tiers.find((t) => t.id === v.tier)?.name} · Giảm{" "}
                          {v.percent}% tối đa {fmt(v.cap)}₫
                        </b>
                        <span>
                          {v.used
                            ? "Đã sử dụng"
                            : Date.parse(v.endsAt) <= Date.now()
                              ? "Hết hạn"
                              : "Còn hiệu lực"}{" "}
                          · {new Date(v.endsAt).toLocaleDateString("vi-VN")}
                        </span>
                        <span>
                          {v.sent
                            ? "Đã gửi email"
                            : v.queued &&
                                !v.used &&
                                Date.parse(v.endsAt) > Date.now()
                              ? "Chờ gửi email"
                              : "Chưa gửi email"}
                        </span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </dialog>
          )}
        </>
      )}
      {loading && <p role="status">Đang tải danh sách thành viên…</p>}
    </section>
  );
}
