import { FormEvent, useEffect, useRef, useState } from "react";
import { Search, X, UserRound } from "lucide-react";
import { request } from "../lib/api";
import { orderLabels } from "../lib/commerce";
type Customer = {
  isTest?: boolean;
  _id: string;
  name: string;
  email: string;
  phone?: string;
  createdAt: string;
  orders?: number;
  spent?: number;
};
const money = (value: number) =>
  `${Number(value || 0).toLocaleString("vi-VN")}₫`;
const statuses = orderLabels;
export default function AdminCustomers({
  includeShowcase = false,
  onViewed,
  refreshKey = 0,
}: {
  onViewed?: () => Promise<void>;
  includeShowcase?: boolean;
  refreshKey?: number;
}) {
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [revision, setRevision] = useState(0);
  const [data, setData] = useState<{
    customers: Customer[];
    total: number;
    pages: number;
  } | null>(null);
  const [selected, setSelected] = useState(""),
    [detail, setDetail] = useState<any>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [profileError, setProfileError] = useState("");
  const [form, setForm] = useState({ name: "", phone: "" });
  const [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [saving, setSaving] = useState(false),
    [saved, setSaved] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      request(
        `/customers?search=${encodeURIComponent(search)}&page=${page}${includeShowcase ? "&includeShowcase=1" : ""}`,
        {
          signal: controller.signal,
        },
      )
        .then((result) => {
          if (controller.signal.aborted) return;
          setData(result);
          void onViewed?.();
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(e.message);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, page, revision, refreshKey, includeShowcase]);
  useEffect(() => {
    setDetail(null);
    setProfileError("");
    setSaved(false);
    if (!selected) return;
    const modal = dialog.current!;
    modal.showModal();
    const controller = new AbortController();
    request(
      `/customers/${selected}${includeShowcase ? "?includeShowcase=1" : ""}`,
      {
        signal: controller.signal,
      },
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setDetail(result);
        setForm({
          name: result.customer.name,
          phone: result.customer.phone || "",
        });
      })
      .catch((e) => {
        if (!controller.signal.aborted) setProfileError(e.message);
      });
    return () => {
      controller.abort();
      modal.close();
    };
  }, [selected, includeShowcase]);
  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setSaved(false);
    setProfileError("");
    try {
      const customer = await request(`/customers/${selected}`, {
        method: "PATCH",
        body: JSON.stringify(form),
      });
      setDetail((previous: any) => ({ ...previous, customer }));
      setRevision((n) => n + 1);
      setSaved(true);
    } catch (e: any) {
      setProfileError(e.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="admin-card admin-full customer-management">
      <div className="admin-toolbar">
        <h2>Khách hàng ({data?.total || 0})</h2>
        <div className="customer-search" role="search">
          <Search size={19} aria-hidden="true" />
          <input
            ref={searchInput}
            aria-label="Tìm khách hàng"
            placeholder="Tìm theo tên, email hoặc số điện thoại"
            maxLength={100}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          {search && (
            <button
              type="button"
              aria-label="Xóa tìm kiếm"
              onClick={() => {
                setSearch("");
                setPage(1);
                searchInput.current?.focus();
              }}
            >
              <X size={17} />
            </button>
          )}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Đang tải khách hàng…</p>}
      <div className="decision-table-scroll">
        <table className="decision-table">
          <thead>
            <tr>
              <th>Khách hàng</th>
              <th>Liên hệ</th>
              <th>Số đơn</th>
              <th>Đã thanh toán</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {!loading &&
              data?.customers.map((customer) => (
                <tr key={customer._id}>
                  <td>{customer.name}</td>
                  <td>
                    {customer.email}
                    <br />
                    {customer.phone}
                  </td>
                  <td>{customer.orders}</td>
                  <td>{money(customer.spent || 0)}</td>
                  <td>
                    <button
                      aria-haspopup="dialog"
                      onClick={() => setSelected(customer._id)}
                      disabled={saving}
                    >
                      Xem hồ sơ
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {!loading && !data?.customers.length && (
        <p>Không có khách hàng phù hợp</p>
      )}
      <nav className="decision-actions" aria-label="Phân trang khách hàng">
        <button
          disabled={page <= 1 || loading}
          onClick={() => setPage((n) => n - 1)}
        >
          Trang trước
        </button>
        <span>
          Trang {page} / {data?.pages || 1}
        </span>
        <button
          disabled={page >= (data?.pages || 1) || loading}
          onClick={() => setPage((n) => n + 1)}
        >
          Trang sau
        </button>
      </nav>
      {selected && (
        <dialog
          ref={dialog}
          className="customer-detail"
          aria-labelledby="customer-heading"
          onCancel={(event) => {
            event.preventDefault();
            if (!saving) setSelected("");
          }}
          onClick={(event) => {
            if (!saving && event.target === event.currentTarget)
              setSelected("");
          }}
        >
          <div className="customer-sheet">
            <header>
              <UserRound size={22} />
              <h2 id="customer-heading">Hồ sơ khách hàng</h2>
              <button
                type="button"
                aria-label="Đóng hồ sơ"
                disabled={saving}
                onClick={() => setSelected("")}
              >
                <X size={20} />
              </button>
            </header>
            {profileError && <p role="alert">{profileError}</p>}
            {!detail ? (
              profileError ? null : (
                <p role="status">Đang tải hồ sơ…</p>
              )
            ) : (
              <>
                <div className="customer-identity">
                  <h3>{detail.customer.name}</h3>
                  <span>{detail.customer.email}</span>
                  {detail.customer.phone && (
                    <span>{detail.customer.phone}</span>
                  )}
                  {detail.customer.createdAt && (
                    <span>
                      Tham gia{" "}
                      {new Date(detail.customer.createdAt).toLocaleDateString(
                        "vi-VN",
                      )}
                    </span>
                  )}
                </div>
                {!detail.customer.isTest && (
                  <form className="decision-controls" onSubmit={save}>
                    <label>
                      Họ tên
                      <input
                        required
                        maxLength={100}
                        value={form.name}
                        onChange={(e) =>
                          setForm({ ...form, name: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Số điện thoại
                      <input
                        type="tel"
                        maxLength={10}
                        inputMode="numeric"
                        pattern="0[0-9]{9}"
                        value={form.phone}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            phone: e.target.value
                              .replace(/[^0-9]/g, "")
                              .slice(0, 10),
                          })
                        }
                      />
                    </label>
                    <button className="admin-primary" disabled={saving}>
                      {saving ? "Đang lưu…" : "Lưu thông tin"}
                    </button>
                  </form>
                )}
                {saved && <p role="status">Đã lưu thông tin khách hàng</p>}
                <h3>
                  Lịch sử đơn hàng
                  {detail.orders.length === 100 ? " · 100 đơn gần nhất" : ""}
                </h3>
                {detail.orders.length > 0 && (
                  <div className="decision-table-scroll">
                    <table className="decision-table">
                      <thead>
                        <tr>
                          <th>Mã đơn</th>
                          <th>Ngày đặt</th>
                          <th>Trạng thái</th>
                          <th>Tổng tiền</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.orders.map((order: any) => (
                          <tr key={order._id}>
                            <td>{order.orderCode}</td>
                            <td>
                              {new Date(order.createdAt).toLocaleDateString(
                                "vi-VN",
                              )}
                            </td>
                            <td>{statuses[order.status] || order.status}</td>
                            <td>{money(order.total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {!detail.orders.length && <p>Khách hàng chưa có đơn hàng</p>}
              </>
            )}
          </div>
        </dialog>
      )}
    </section>
  );
}
