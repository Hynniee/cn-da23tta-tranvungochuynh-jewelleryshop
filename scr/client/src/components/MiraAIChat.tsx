import MiraChibi from "./MiraChibi";
import Image from "./Image";
import { FormEvent, useEffect, useRef, useState } from "react";
import { ChevronDown, Send, X } from "lucide-react";
import { Link, useLocation, useMatch } from "react-router-dom";
import { token } from "../lib/api";
import {
  useAdvisorConversation,
  type AdvisorReply,
} from "../controllers/useAdvisorConversation";

const chatPrice = (p: any) =>
  p.priceVND ??
  Number(p.salePrice ?? p.price) * (p.category === "Nhẫn cưới" ? 2 : 1);

type FollowUp = { label: string; question: string; slug?: string };

function followUps(reply: AdvisorReply): FollowUp[] {
  if (reply.askingGender)
    return ["Nam", "Nữ", "Cả hai"].map((label) => ({ label, question: label }));
  const products = reply.products || [];
  const first = products[0];
  if (!first) {
    const diamond = reply.diamonds?.[0];
    if (!diamond) return [];
    return [
      {
        label: `Màu ${diamond.color} là gì?`,
        question: `Màu ${diamond.color} của viên kim cương ${diamond.carat} ct vừa gợi ý có ý nghĩa gì?`,
      },
      {
        label: `Độ sạch ${diamond.clarity}`,
        question: `Giải thích giúp mình độ tinh khiết ${diamond.clarity} của viên kim cương vừa gợi ý.`,
      },
    ];
  }
  const options: FollowUp[] = [];
  const add = (label: string, question: string) =>
    options.push({ label, question, slug: first.slug });
  if (products.length > 1) {
    const price = chatPrice;
    const cheapest = products.reduce((a, b) => (price(a) <= price(b) ? a : b));
    options.push({
      label: "Mẫu nào hợp hơn?",
      question:
        "Trong các mẫu vừa gợi ý, cái nào ok hơn? So sánh giúp mình nhé.",
    });
    if (price(cheapest) < price(first))
      options.push({
        label: "Xem mẫu giá thấp nhất",
        question: `Tư vấn giúp mình mẫu có giá thấp nhất trong danh sách là ${cheapest.name}.`,
        slug: cheapest.slug,
      });
  }
  if (first.stock > 0 && (first.sizes?.length || first.sizeStocks?.length))
    add("Còn size nào?", `${first.name} còn những size nào?`);
  if (first.engravingAllowed)
    add("Khắc tên được không?", `${first.name} có hỗ trợ khắc tên không?`);
  if (first.material)
    add(
      `Bảo quản ${first.material}`,
      `Cách bảo quản ${first.name} bằng ${first.material} thế nào?`,
    );
  add("Cách phối đồ", `Mình nên phối đồ thế nào với ${first.name}?`);
  return options;
}
// A reload starts a new document. Returning from /advisor only remounts the chat.
let reloadPending =
  (
    performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined
  )?.type === "reload";

export default function MiraAIChat() {
  const productSlug = useMatch("/product/:slug")?.params.slug;
  const [open, setOpen] = useState(false),
    [input, setInput] = useState("");
  const [greetingId, setGreetingId] = useState(1);
  const [wave, setWave] = useState(0);
  const { key, pathname } = useLocation();
  useEffect(() => {
    const loginPending = sessionStorage.getItem("mira_welcome_pending");
    if (!reloadPending && !loginPending) return;
    const welcome = reloadPending || Boolean(token());
    reloadPending = false;
    sessionStorage.removeItem("mira_welcome_pending");
    if (welcome && !open) {
      setGreetingId((previous) => previous + 1);
      setWave((previous) => previous + 1);
    }
  }, [key, open]);
  useEffect(() => {
    if (!greetingId) return;
    const timer = window.setTimeout(() => setGreetingId(0), 3000);
    return () => window.clearTimeout(timer);
  }, [greetingId]);
  useEffect(() => {
    if (!wave) return;
    const timer = window.setTimeout(() => setWave(0), 2600);
    return () => window.clearTimeout(timer);
  }, [wave]);
  const {
    messages,
    busy,
    error,
    send: sendConversation,
    reset,
  } = useAdvisorConversation({ productSlug });
  const latest = messages[messages.length - 1];
  const suggestions =
    !busy && latest?.reply && latest.pageSlug === productSlug
      ? followUps(latest.reply)
          .filter((s) => s.question !== messages[messages.length - 2]?.text)
          .slice(0, latest.reply.askingGender ? 3 : 2)
      : [];
  const messageList = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) inputRef.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    const list = messageList.current;
    if (open && list)
      list.scrollTo({ top: list.scrollHeight, behavior: "instant" });
  }, [messages, busy, open, productSlug]);
  async function send(text = input, targetSlug?: string) {
    const q = text.trim();
    if (!q || busy) return;
    setInput("");
    try {
      await sendConversation(q, undefined, targetSlug);
    } catch {
      setInput(q);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    send();
  }
  return (
    <div className="mira-ai-root">
      {open && (
        <section className="mira-ai-panel" aria-label="MIRA AI Assistant">
          <header>
            <div className="mira-ai-brand">
              <span
                className="mira-chibi-avatar"
                aria-hidden="true"
                style={{ width: 44, height: 44 }}
              />
              <b>MIRA AI</b>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Đóng">
              <X size={19} />
            </button>
          </header>
          <div className="decision-actions chat-actions">
            <button disabled={busy} onClick={reset}>
              Hội thoại mới
            </button>
            <Link to="/advisor" onClick={() => setOpen(false)}>
              So sánh & điều chỉnh tiêu chí
            </Link>
          </div>
          <div className="mira-ai-messages" ref={messageList}>
            {messages.map((m, i) => (
              <div key={i} className={`mira-msg ${m.from}`}>
                <div className="mira-bubble">
                  {i === 0 && m.from === "ai" && !m.reply
                    ? "Chào bạn, mình là MIRA 👋 Hôm nay bạn muốn mình giúp gì nè?"
                    : m.from === "ai"
                      ? m.text.replace(/\*\*([^*]+)\*\*/g, "$1")
                      : m.text}
                </div>
                {m.reply?.products?.length ? (
                  <div className="mira-chat-products">
                    {m.reply.products.map((p) => (
                      <article className="mira-chat-product-card" key={p._id}>
                        <Link
                          className="mira-chat-product-main"
                          to={`/product/${p.slug}`}
                          onClick={() => setOpen(false)}
                        >
                          <Image
                            src={p.images?.[0] || "/placeholder.svg"}
                            alt={p.name}
                          />
                          <div>
                            <b>{p.name}</b>
                            <span>
                              {chatPrice(p).toLocaleString("vi-VN")}₫
                              {p.category === "Nhẫn cưới" &&
                              p.priceUnit !== "chiếc"
                                ? " / cặp"
                                : ""}
                            </span>
                            {p.category !== "Nhẫn cưới" &&
                              ["Nam", "Nữ"].includes(p.gender) && (
                                <small>{p.gender}</small>
                              )}
                            {m.reply?.alternativeProducts && (
                              <small>
                                {[p.material, p.stone]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </small>
                            )}
                          </div>
                        </Link>
                        <Link
                          className="mira-chat-detail-btn"
                          to={`/product/${p.slug}`}
                          onClick={() => setOpen(false)}
                        >
                          Xem chi tiết sản phẩm →
                        </Link>
                      </article>
                    ))}
                  </div>
                ) : null}
                {m.reply?.diamonds?.length ? (
                  <div className="mira-chat-diamonds">
                    {m.reply.diamonds.map((d) => (
                      <article key={d._id}>
                        <Link
                          to={`/diamond/${d._id}`}
                          onClick={() => setOpen(false)}
                        >
                          Xem chi tiết kim cương →
                        </Link>
                        <b>
                          {d.carat} ct · {d.cut}
                        </b>
                        <span>
                          {d.color} · {d.clarity}
                        </span>
                        <small>
                          {Number(d.price).toLocaleString("vi-VN")}₫ · Điểm{" "}
                          {d.score}%
                        </small>
                      </article>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
            {suggestions.length > 0 && (
              <div className="mira-ai-suggestions">
                {suggestions.map(({ label, question, slug }) => (
                  <button key={question} onClick={() => send(question, slug)}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            {busy && (
              <div className="mira-thinking">
                <span
                  className="mira-chibi-avatar"
                  aria-hidden="true"
                  style={{ width: 24, height: 24 }}
                />{" "}
                MIRA đang trả lời...
              </div>
            )}
          </div>
          {!token() && (
            <div className="mira-ai-login">
              Đăng nhập để MIRA ghi nhớ sở thích và gợi ý phù hợp hơn{" "}
              <Link to="/login" onClick={() => setOpen(false)}>
                Đăng nhập
              </Link>
            </div>
          )}
          <form onSubmit={submit}>
            <input
              ref={inputRef}
              aria-label="Tin nhắn cho MIRA AI"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi MIRA bất cứ điều gì..."
              maxLength={2000}
            />
            <button disabled={busy || !input.trim()} aria-label="Gửi">
              <Send size={18} />
            </button>
          </form>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </section>
      )}
      {pathname !== "/checkout" &&
        pathname !== "/cart" &&
        greetingId > 0 &&
        !open && (
          <div className="mira-ai-greeting">
            <button
              type="button"
              className="mira-greeting-message"
              onClick={() => {
                setGreetingId(0);
                setOpen(true);
              }}
            >
              <span>
                Xin chào, mình là <strong>MIRA</strong>!<br />
                Bạn muốn hỏi gì hôm nay?
              </span>
              <small>Bạn cần gì thì nhắn cho mình nhé!</small>
            </button>
            <button
              type="button"
              className="mira-greeting-close"
              aria-label="Đóng lời chào của MIRA"
              onClick={() => setGreetingId(0)}
            >
              <X size={17} />
            </button>
          </div>
        )}
      <button
        aria-label={open ? "Thu gọn MIRA" : "Hỏi MIRA"}
        aria-expanded={open}
        className="mira-ai-launcher"
        onClick={() => {
          setGreetingId(0);
          setOpen((v) => !v);
        }}
      >
        {open ? (
          <ChevronDown size={23} />
        ) : (
          <MiraChibi key={wave} waving={wave > 0} />
        )}
      </button>
    </div>
  );
}
