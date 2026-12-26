import { useEffect, useState } from "react";
import { Gem, Check, Copy } from "lucide-react";
import { request, token } from "../lib/api";
import "./membership.css";

export type Tier = {
  id: string;
  name: string;
  points: number;
  percent: number;
  cap: number;
};
type Voucher = {
  name: string;
  code: string;
  percent: number;
  cap: number;
  endsAt: string;
  used: boolean;
  expired: boolean;
  sent: boolean;
};
type Membership = {
  current: Tier;
  next: Tier | null;
  tiers: Tier[];
  points: number;
  pointValue: number;
  vouchers: Voucher[];
  emailEnabled: boolean;
};
const number = (n: number) => n.toLocaleString("vi-VN");

export function useMembership(active: boolean) {
  const [data, setData] = useState<Membership | null>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!token()) return;
    const controller = new AbortController();
    setFailed(false);
    request("/auth/me/membership", { signal: controller.signal })
      .then((result: Membership | null) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [active, attempt]);
  return { data, failed, retry: () => setAttempt((n) => n + 1) };
}

function Progress({ data }: { data: Membership }) {
  const { points, next } = data;
  return (
    <>
      <progress
        aria-label="Tiến độ tích điểm"
        value={next ? points : 1}
        max={next?.points || 1}
      />
      <span>
        {next
          ? number(points) +
            " / " +
            number(next.points) +
            " điểm · Còn " +
            number(next.points - points) +
            " điểm lên " +
            next.name
          : number(points) + " điểm · Hạng cao nhất"}
      </span>
    </>
  );
}
export function MemberSummary({
  data,
  open,
}: {
  data: Membership;
  open: () => void;
}) {
  return (
    <button className="account-tier member-summary" onClick={open}>
      <small>HẠNG THÀNH VIÊN</small>
      <strong>MIRA {data.current.name.normalize("NFC")}</strong>
      <Progress data={data} />
      <em>Xem voucher →</em>
    </button>
  );
}

function Reward({ v, emailEnabled }: { v: Voucher; emailEnabled: boolean }) {
  const [feedback, setFeedback] = useState("");
  const status = v.used ? "Đã sử dụng" : v.expired ? "Hết hạn" : "";
  async function copy() {
    try {
      await navigator.clipboard.writeText(v.code);
      setFeedback("Đã sao chép");
    } catch {
      setFeedback("Hãy chọn và sao chép mã bên trên");
    }
  }
  return (
    <article className="member-reward">
      <div>
        <b>
          {v.name} · Giảm {v.percent}%
        </b>
        <p>
          Tối đa {number(v.cap)}₫ · Hạn{" "}
          {new Date(v.endsAt).toLocaleString("vi-VN", {
            dateStyle: "short",
            timeStyle: "short",
          })}
        </p>
        {!status && emailEnabled && (
          <small>
            {v.sent
              ? "Đã gửi đến email đăng ký"
              : "Đang chờ gửi email · Có thể dùng ngay"}
          </small>
        )}
      </div>
      {status ? (
        <b>{status}</b>
      ) : (
        <div>
          <code>{v.code}</code>
          <button onClick={copy}>
            {feedback === "Đã sao chép" ? (
              <Check size={15} />
            ) : (
              <Copy size={15} />
            )}
            <span aria-live="polite">{feedback || "Sao chép"}</span>
          </button>
        </div>
      )}
    </article>
  );
}
export function MemberPanel({
  data,
  failed,
  retry,
}: ReturnType<typeof useMembership>) {
  if (failed)
    return (
      <div role="alert">
        Chưa tải được hạng thành viên. <button onClick={retry}>Thử lại</button>
      </div>
    );
  if (!data)
    return (
      <p role="status">
        {data === null
          ? "Chương trình dành cho tài khoản khách hàng."
          : "Đang tải hạng thành viên…"}
      </p>
    );
  return (
    <section className="member-panel">
      <header>
        <Gem size={32} strokeWidth={1.3} />
        <small>HẠNG THÀNH VIÊN</small>
        <h2>MIRA {data.current.name.normalize("NFC")}</h2>
        <Progress data={data} />
      </header>
      <h3>Voucher của bạn</h3>
      <p>
        Mỗi hạng tặng một mã dùng một lần trong 30 ngày. Chọn mã khi thanh toán
        bằng tài khoản này.
      </p>
      {data.vouchers.map((v) => (
        <Reward key={v.code} v={v} emailEnabled={data.emailEnabled} />
      ))}
      <h3>Cách tích điểm</h3>
      <p>
        Mỗi {number(data.pointValue)}₫ tiền hàng sau giảm giá được 1 điểm. Chỉ
        tính đơn đã thanh toán và hoàn tất, không tính phí vận chuyển.
      </p>
      <div className="member-levels">
        {data.tiers.map((t) => (
          <div
            key={t.id}
            aria-current={t.id === data.current.id ? "step" : undefined}
          >
            <b>
              {t.name} {t.id === data.current.id && <Check size={15} />}
            </b>
            <span>Từ {number(t.points)} điểm</span>
            <strong>Giảm {t.percent}%</strong>
            <span>Tối đa {number(t.cap)}₫</span>
          </div>
        ))}
      </div>
    </section>
  );
}
