import { useEffect, useState } from "react";
import { request } from "../lib/api";
import { getCart } from "../store/cart";
export type AdvisorReply = {
  conversationId: string;
  conversationReset?: boolean;
  cartContext?: boolean;
  mode: string;
  intent: Record<string, any>;
  missingCriteria: string[];
  optionalCriteria?: string[];
  askingGender?: boolean;
  automaticWeights?: Record<string, number>;
  tasks?: string[];
  strategy?: string;
  followUp?: string;
  resultSetId?: string;
  answer: string;
  products: any[];
  alternativeProducts?: boolean;
  alternatives?: any[];
  matchedProducts?: any[];
  diamonds: any[];
};
export type AdvisorMessage = {
  from: "user" | "ai";
  text: string;
  reply?: AdvisorReply;
  pageSlug?: string;
};
type Conversation = { conversationId?: string; messages: AdvisorMessage[] };
const pending = new Set<string>();
function localCartReply(
  cart: ReturnType<typeof getCart>,
  conversationId = "",
): AdvisorReply {
  const lines = cart
    .slice(0, 10)
    .map((p) =>
      [
        p.name,
        p.material,
        p.stone,
        p.price.toLocaleString("vi-VN") + " ₫ × " + p.quantity,
      ]
        .filter(Boolean)
        .join(" · "),
    );
  return {
    conversationId,
    cartContext: true,
    mode: "advisor",
    intent: {},
    missingCriteria: [],
    products: [],
    diamonds: [],
    answer: cart.length
      ? "Mình xem được giỏ trên thiết bị này. Giá lưu trong giỏ chưa được xác minh với cửa hàng.\n" +
        lines.join("\n") +
        (cart.length > 10
          ? "\nCòn " + (cart.length - 10) + " dòng khác trong giỏ."
          : "")
      : "Giỏ hàng trên thiết bị này đang trống. Bạn thêm mẫu yêu thích rồi mình so sánh nhé.",
  };
}
const greeting: AdvisorMessage = {
  from: "ai",
  text: "Chào bạn, mình là MIRA 👋 Bạn cần mình tư vấn gì?",
};
function ownerKey() {
  try {
    const user = JSON.parse(localStorage.getItem("mira_user") || "{}");
    return `mira_advisor:${user.id || user._id || "guest"}`;
  } catch {
    return "mira_advisor:guest";
  }
}
function read(key: string): Conversation {
  try {
    const value = JSON.parse(
      localStorage.getItem(key) || sessionStorage.getItem(key) || "null",
    );
    if (Array.isArray(value?.messages)) {
      const first = value.messages[0];
      if (first?.from === "ai" && !first.reply) value.messages[0] = greeting;
      return value;
    }
  } catch {
    /* Session storage may be unavailable. */
  }
  return { messages: [greeting] };
}
const memory = new Map<string, Conversation>();
function current(key: string) {
  return memory.get(key) || read(key);
}
function publish(key: string, value: Conversation) {
  memory.set(key, value);
  try {
    localStorage.setItem(key, JSON.stringify(value));
    sessionStorage.removeItem(key);
  } catch {
    /* Keep this tab usable. */
  }
  window.dispatchEvent(new Event("mira-advisor-change"));
}
export function useAdvisorConversation(chat?: { productSlug?: string }) {
  const key = ownerKey();
  const [conversation, setConversation] = useState(() => current(key));
  const [busy, setBusy] = useState(pending.has(key)),
    [error, setError] = useState("");
  useEffect(() => {
    const update = () => {
      setConversation(current(key));
      setBusy(pending.has(key));
    };
    update();
    window.addEventListener("mira-advisor-change", update);
    return () => window.removeEventListener("mira-advisor-change", update);
  }, [key]);
  async function send(
    text: string,
    weights?: Record<string, number> | null,
    targetSlug?: string,
    rerank = false,
  ) {
    if (!text.trim() || pending.has(key)) return;
    pending.add(key);
    setError("");
    const before = current(key);
    const messages: AdvisorMessage[] = [
      ...before.messages,
      { from: "user", text: text.trim() },
    ];
    publish(key, { ...before, messages });
    try {
      const question = text.trim().normalize("NFC").toLowerCase();
      const asksCart =
        /(?:^|\s)(?:giỏ|gio hang|cart|trong gio|xem gio|gio cua)(?=$|[\s,.!?])/u.test(
          question,
        ) ||
        (before.messages.at(-1)?.reply?.cartContext &&
          /^(?:so sánh|so sanh|mẫu nào (?:rẻ|đẹp|hợp|tốt)|cái nào (?:rẻ|đẹp|hợp|tốt)|trong các mẫu vừa gợi ý)/.test(
            question,
          ));
      const cart = asksCart && !rerank ? getCart() : undefined;
      const response: AdvisorReply = await request("/assistant", {
        method: "POST",
        body: JSON.stringify({
          message: text.trim(),
          ...(cart
            ? { cartProductIds: [...new Set(cart.map((p) => p._id))] }
            : {}),
          ...(rerank ? { rerank: true } : {}),
          ...(chat
            ? {
                channel: "chat",
                productSlug: targetSlug ?? chat.productSlug,
                selectedSuggestion: Boolean(targetSlug),
              }
            : {}),
          conversationId: before.conversationId,
          ...(weights !== undefined ? { weights } : {}),
        }),
      }).catch((error) => {
        if (
          cart &&
          (!error.status || error.status === 404 || error.status >= 500)
        )
          return localCartReply(
            cart,
            error.status === 404 ? "" : before.conversationId,
          );
        throw error;
      });
      const reply =
        cart && !response.cartContext && !response.conversationReset
          ? localCartReply(cart, response.conversationId)
          : response;
      publish(key, {
        conversationId: reply.conversationId || undefined,
        messages: [
          ...(reply.conversationReset ? [greeting] : messages.slice(-39)),
          {
            from: "ai" as const,
            text: reply.answer,
            reply,
            pageSlug: chat?.productSlug,
          },
        ],
      });
      return reply;
    } catch (e: any) {
      setError(e.message);
      publish(key, before);
      throw e;
    } finally {
      pending.delete(key);
      window.dispatchEvent(new Event("mira-advisor-change"));
    }
  }
  function reset() {
    if (!pending.has(key)) {
      publish(key, { messages: [greeting] });
      setError("");
    }
  }
  const data = [...conversation.messages]
    .reverse()
    .find((message) => message.reply)?.reply;
  return { messages: conversation.messages, data, busy, error, send, reset };
}
