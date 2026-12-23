import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { request } from "../lib/api";

type Campaign = {
  _id: string;
  subject: string;
  status: "pending" | "sending" | "sent" | "interrupted" | "expired";
  createdAt: string;
};
type Overview = {
  subscribers: number;
  sendingConfigured: boolean;
  campaigns: Campaign[];
};

const statusLabels: Record<Campaign["status"], string> = {
  pending: "Đang chờ gửi",
  sending: "Đang gửi",
  sent: "Đã xử lý xong",
  interrupted: "Tạm gián đoạn",
  expired: "Hết thời gian khuyến mãi",
};

export default function AdminNewsletter() {
  const [overview, setOverview] = useState<Overview>();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const draftId = useRef<string>();
  const polling = overview?.campaigns.some(
    ({ status }) => status === "pending" || status === "sending",
  );

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      setOverview(await request("/newsletter/admin", { signal }));
    } catch (error) {
      if (!signal?.aborted)
        setError(
          error instanceof Error ? error.message : "Chưa thể tải bản tin.",
        );
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (!polling) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      await load(controller.signal);
      if (!controller.signal.aborted) timer = setTimeout(refresh, 2500);
    }
    timer = setTimeout(refresh, 2500);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [load, polling]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      draftId.current ??= crypto.randomUUID();
      await request("/newsletter/admin/campaigns", {
        method: "POST",
        body: JSON.stringify({ id: draftId.current, subject, message }),
      });
      setSubject("");
      setMessage("");
      draftId.current = undefined;
      setNotice("Bản tin đã được đưa vào hàng chờ gửi.");
      await load();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Chưa thể gửi bản tin.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function resume(id: string) {
    setBusy(true);
    setError("");
    try {
      await request(`/newsletter/admin/campaigns/${id}/resume`, {
        method: "POST",
      });
      await load();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Chưa thể tiếp tục gửi bản tin.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-newsletter">
      <section className="admin-card">
        <h2>Soạn bản tin</h2>
        {overview && (
          <p>
            {overview.subscribers.toLocaleString("vi-VN")} email đang đăng ký
            nhận tin
          </p>
        )}
        {overview && !overview.sendingConfigured && (
          <p className="auth-error">
            Cần cấu hình SMTP và địa chỉ website trước khi gửi bản tin.
          </p>
        )}
        <form onSubmit={send} className="newsletter-editor">
          <label>
            Tiêu đề email
            <input
              value={subject}
              maxLength={120}
              required
              disabled={busy}
              onChange={(event) => {
                setSubject(event.target.value);
                draftId.current = undefined;
              }}
              placeholder="Ví dụ: Mã ưu đãi dành cho khách nhận tin MIRA"
            />
          </label>
          <label>
            Nội dung email
            <textarea
              value={message}
              rows={7}
              maxLength={6000}
              required
              disabled={busy}
              onChange={(event) => {
                setMessage(event.target.value);
                draftId.current = undefined;
              }}
              placeholder="Nhập nội dung, mã voucher, thời hạn và điều kiện áp dụng nếu có."
            />
          </label>
          <button
            className="auth-submit"
            disabled={
              busy || !overview?.sendingConfigured || !overview.subscribers
            }
          >
            {busy ? "Đang xử lý…" : "Gửi bản tin"}
          </button>
        </form>
        {notice && (
          <p role="status" className="newsletter-success">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}
      </section>

      <section className="admin-card">
        <div className="admin-card-title">
          <h2>Bản tin gần đây</h2>
          <button
            type="button"
            onClick={() => {
              setError("");
              void load();
            }}
          >
            Tải lại
          </button>
        </div>
        {overview?.campaigns.length === 0 && <p>Chưa có bản tin.</p>}
        {overview && overview.campaigns.length > 0 && (
          <ul className="newsletter-history">
            {overview.campaigns.map((campaign) => (
              <li key={campaign._id}>
                <strong>{campaign.subject}</strong>
                <span>
                  {statusLabels[campaign.status]} ·{" "}
                  {new Date(campaign.createdAt).toLocaleString("vi-VN")}
                </span>
                {(campaign.status === "pending" ||
                  campaign.status === "interrupted") && (
                  <button
                    type="button"
                    disabled={busy || !overview.sendingConfigured}
                    onClick={() => void resume(campaign._id)}
                  >
                    Tiếp tục gửi
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
