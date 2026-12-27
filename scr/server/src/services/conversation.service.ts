import {
  responseSchema,
  intentPrompt,
  parsePlan,
  type Plan,
} from "./assistant/plan.js";
import storeConfig from "../data/storeConfig.json" with { type: "json" };
import { cleanIntent, type Intent } from "./gemini.service.js";

type Turn = { role?: string | null; text?: string | null };
type Reply =
  | { kind: "chat" | "product"; answer: string }
  | { kind: "search"; intent: Intent; action?: "more" | "pick" };

export async function converse(
  message: string,
  turns: Turn[],
  criteria: unknown,
  product?: Record<string, any>,
  lastResults: { priceVND?: number }[] = [],
  usdConversion?: string,
  focused = false,
  advisor = false,
): Promise<Reply | Plan | undefined> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const [first, second] = lastResults;
  const priceGapVND =
    lastResults.length === 2 &&
    first.priceVND != null &&
    second.priceVND != null
      ? Math.abs(first.priceVND - second.priceVND)
      : undefined;
  const currentProduct = product && {
    name: product.name,
    category: product.category,
    description: product.description?.slice(0, 800),
    material: product.material,
    stone: product.stone,
    style: product.style,
    occasion: product.occasion,
    priceVND: product.salePrice ?? product.price,
    stock: product.stock,
    sizes: product.sizes,
    sizeStocks: product.inventoryEstimated ? undefined : product.sizeStocks,
    engravingAllowed: product.engravingAllowed,
  };
  const history = turns.slice(focused ? -4 : -10).map(({ role, text }) => ({
    role: role === "assistant" ? "model" : "user",
    parts: [{ text: text?.slice(0, 2000) }],
  }));
  const deadline = Date.now() + 8500;
  const request = () =>
    fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())),
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: intentPrompt,
              },
            ],
          },
          contents: [
            ...(advisor ? [] : history),
            {
              role: "user",
              parts: [
                {
                  text: advisor
                    ? "Ngữ cảnh: " +
                      JSON.stringify({
                        criteria,
                        turns: turns
                          .slice(-8)
                          .map((t) => ({
                            role: t.role,
                            text: t.text?.slice(0, 1000),
                          })),
                        lastResults,
                      }) +
                      ". Tin nhắn cuối: " +
                      message
                    : JSON.stringify({
                        criteria,
                        currentProduct,
                        lastResults,
                        comparisonPrices:
                          priceGapVND === undefined
                            ? undefined
                            : {
                                prices: lastResults.map(
                                  (p) =>
                                    p.priceVND?.toLocaleString("vi-VN") + " ₫",
                                ),
                                priceGapVND:
                                  priceGapVND.toLocaleString("vi-VN") + " ₫",
                              },
                        usdConversion,
                        message,
                      }),
                },
              ],
            },
          ],
          generationConfig: {
            responseSchema,
            temperature: 0.1,
            responseMimeType: "application/json",
            maxOutputTokens: focused ? 512 : 2048,
          },
        }),
      },
    );
  for (let attempt = 0; attempt < (focused ? 1 : 2); attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 400));
    try {
      const response = await request();
      if (!response.ok) {
        console.warn("MIRA chat HTTP", response.status);
        await response.body?.cancel();
        if ([408, 429, 500, 502, 503, 504].includes(response.status)) continue;
        return;
      }
      const result = await response.json();
      const candidate = result.candidates?.[0];
      const text = candidate?.content?.parts
        ?.filter((part: { thought?: boolean }) => !part.thought)
        .map((part: { text?: string }) => part.text ?? "")
        .join("");
      if (!text) {
        console.warn("MIRA chat empty response", candidate?.finishReason);
        return;
      }
      const reply = JSON.parse(text);
      if (reply?.tasks) {
        const plan = parsePlan(reply);
        if (
          plan?.tasks.length === 1 &&
          plan.tasks[0] === "GENERAL_CHAT" &&
          typeof reply.answer === "string"
        )
          return { kind: "chat", answer: reply.answer };
        return plan;
      }
      if (advisor && !reply?.kind && Object.keys(cleanIntent(reply)).length)
        return { kind: "search", intent: cleanIntent(reply) };
      if (reply?.kind === "search")
        return {
          kind: "search",
          intent: cleanIntent(reply.intent ?? {}),
          ...(reply.action === "more" || reply.action === "pick"
            ? { action: reply.action }
            : {}),
        };
      if (
        (reply?.kind === "chat" || (product && reply?.kind === "product")) &&
        typeof reply.answer === "string" &&
        reply.answer.trim()
      )
        return { kind: reply.kind, answer: reply.answer.trim() };
      console.warn("MIRA chat unexpected reply format");
    } catch (error) {
      if (
        error instanceof Error &&
        ["TimeoutError", "SyntaxError"].includes(error.name)
      )
        return;
      console.warn(
        "MIRA chat request failed",
        error instanceof Error ? error.name : "unknown",
      );
    }
  }
}
