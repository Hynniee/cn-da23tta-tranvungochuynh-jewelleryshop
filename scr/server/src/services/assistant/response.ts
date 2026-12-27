import { common, type Task } from "./plan.js";
import { fold } from "../catalog-search.js";
import config from "../../data/storeConfig.json" with { type: "json" };
export const responsePrompt =
  common +
  " Dựa trên các khối đã xác minh, trả JSON {intro,question}. intro chỉ là lời dẫn ngắn, không chứa dữ kiện. question là một câu hỏi tự nhiên theo đúng chủ đề questionField nếu có, không chào bán thêm. Không viết lại dữ kiện hay số liệu.";
export function safeText(value: unknown, product?: any) {
  if (typeof value !== "string" || !value.trim() || value.length > 1500) return;
  let clean = fold(value);
  for (const key of ["material", "category", "stone"])
    if (product?.[key]) clean = clean.replaceAll(fold(product[key]), "");
  if (product?.material && fold(product.material).startsWith("bac "))
    clean = clean.replace(/\bbac\b/g, "");
  if (
    /\d|[₫$<>]|https?:|www\.|[\[\]]/i.test(
      clean + value.replace(/\d+\s*[kK]\b/g, "").replace(/925/g, ""),
    ) ||
    /\b(gia|bao hanh|doi tra|thu doi|hoan tien|chong nuoc|chong xuoc|ben hon|cam ket|chat luong|chinh hang|ton kho|khac ten|khac chu|giao mien phi|chinh sach|mien phi|giao hang|van chuyen|tra gop|kho|khuyen mai|con hang|het hang|size|giam gia|dss|dong|trieu|nghin|shop|cua hang|mira|ma san pham|mau [a-z]+ x|chat lieu|kim cuong|vang|bac|platinum|ruby|carat)\b/.test(
      clean,
    )
  )
    return;
  return value.trim();
}
export function topics(q: string): Task[] {
  const result: Task[] = [];
  if (
    /\b(thu doi|doi tra|tra hang|doi hang|bao hanh|chinh sach|phi ship|van chuyen|giao hang|thanh toan|hoan tien)\b/.test(
      q,
    )
  )
    result.push("STORE_POLICY");
  if (
    /\b(la gi|xin mau|bi xin|bi den|khac nhau|tot hon|phan biet|lam sach|bao quan|ve sinh|y nghia|co ben|di ung|co nen deo|deo khi tam|giai thich|4cs la)\b/.test(
      q,
    )
  )
    result.push("KNOWLEDGE_QUESTION");
  if (
    /\b(ngon tay|dang tay|cach chon|chon .* the nao|nen deo|deo gi|kieu gi|chua biet .*mua|phan van|nen mua gi)\b/.test(
      q,
    )
  )
    result.push("PERSONAL_ADVICE");
  return result;
}
export function advice(task: Task, q: string) {
  if (task === "STORE_POLICY") {
    const exchange = /thu doi|doi tra|doi hang/.test(q);
    const shipping = /van chuyen|phi ship|giao hang/.test(q);
    return [
      exchange
        ? "Theo Chính sách thu đổi của MIRA, cửa hàng tiếp nhận yêu cầu và kiểm tra nguồn gốc, chất liệu, tình trạng và điều kiện lúc mua. Mức thu đổi được xác nhận riêng sau khi kiểm tra."
        : "",
      shipping
        ? "Theo cấu hình thanh toán MIRA, phí vận chuyển là " +
          config.shippingFee.toLocaleString("vi-VN") +
          " ₫, miễn phí từ " +
          config.freeShippingFrom.toLocaleString("vi-VN") +
          " ₫."
        : "",
      (!shipping && !exchange) || /doi tra|bao hanh|thanh toan/.test(q)
        ? "Mình chưa có nguồn xác minh điều kiện hoàn tiền hoặc cam kết cụ thể cho yêu cầu này. Bạn có thể hỏi nhân viên MIRA ở mục Hỗ trợ trước khi đặt hàng."
        : "",
    ]
      .join(" ")
      .trim();
  }
  if (task === "PERSONAL_ADVICE") {
    if (q.includes("hang ngay"))
      return "Để đeo hằng ngày, bạn có thể thử dáng trơn hoặc mặt thấp, kiểm tra độ vừa khi cử động và chọn màu dễ phối với trang phục thường mặc.";
    if (q.includes("ngon") || q.includes("dang tay"))
      return "Bạn thử nhẫn có mặt oval đặt dọc hoặc đường chữ V để tạo cảm giác ngón tay dài hơn. Chọn bản vừa, thử co tay và kiểm tra nhẫn qua khớp mà không siết.";
    if (q.includes("nhan cuoi"))
      return "Hai bạn nên thử nhẫn khi tay ở nhiệt độ bình thường, kiểm tra độ ôm, mép trong và cảm giác khi cầm đồ. Nếu đeo mỗi ngày, hãy thử bản trơn trước rồi so với bản có đá và thống nhất ngân sách cả cặp.";
    return "Nếu chưa biết ni tay, dây chuyền là hướng dễ chọn hơn nhẫn. Với quà tặng, bạn có thể dựa vào món người nhận thường đeo và màu họ thích, thay vì chọn theo tuổi.";
  }
  if (q.includes("bac") && q.includes("vang"))
    return "Bạc dễ xỉn khi gặp hợp chất lưu huỳnh. Vàng nguyên chất ít phản ứng hơn, còn màu sắc và độ cứng của vàng trang sức phụ thuộc vào hợp kim. Bạn nên cân nhắc cả màu mình thích và cách chăm sóc.";
  if (q.includes("bac"))
    return "Bạc 925 là hợp kim chứa 92,5% bạc. Bạc có thể xỉn màu khi tiếp xúc với hợp chất lưu huỳnh. Bạn nên lau khô bằng khăn mềm sau khi đeo và cất riêng trong túi kín.";
  if (q.includes("do tinh khiet") || q.includes("clarity"))
    return "Độ tinh khiết mô tả mức độ và vị trí của tạp chất bên trong cùng dấu vết bên ngoài viên kim cương. Hãy đối chiếu cấp ghi trên giấy kiểm định với viên bạn chọn.";
  if (q.includes("kim cuong") && q.includes("mau"))
    return "Trên thang màu D đến Z, D là đầu gần không màu nhất. Nên so các viên dưới cùng nguồn sáng và đối chiếu giấy kiểm định.";
  if (q.includes("4cs"))
    return "4Cs gồm trọng lượng carat, giác cắt, màu và độ tinh khiết. Cùng trọng lượng, hai viên vẫn có thể khác nhau về độ sáng và tạp chất.";
  if (/bao quan|ve sinh/.test(q))
    return "Bạn nên lau nhẹ bằng khăn mềm và cất riêng từng món. Hãy kiểm tra loại đá và lớp phủ trước khi dùng dung dịch vệ sinh.";
  return "Mình chưa có đủ thông tin đáng tin cậy để giải đáp chính xác điểm này.";
}
export async function compose(
  blocks: string[],
  question: string | undefined,
  field: string | undefined,
  started: number,
  context: {
    message: string;
    tasks: Task[];
    criteria: unknown;
    products: unknown[];
  },
) {
  const fallback = [...blocks, question].filter(Boolean).join("\n\n");
  const key = process.env.GEMINI_API_KEY;
  if (!key || Date.now() - started > 8500) return fallback;
  try {
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const r = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" +
        encodeURIComponent(model) +
        ":generateContent",
      {
        method: "POST",
        signal: AbortSignal.timeout(3200),
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: responsePrompt }] },
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: JSON.stringify({
                    context,
                    blocks,
                    questionField: field,
                    question,
                  }),
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            maxOutputTokens: 512,
          },
        }),
      },
    );
    if (!r.ok) {
      await r.body?.cancel();
      return fallback;
    }
    const data = JSON.parse(
      (await r.json()).candidates[0].content.parts
        .filter((x: any) => !x.thought)
        .map((x: any) => x.text)
        .join(""),
    );
    const intro = safeText(data.intro),
      ask = safeText(data.question);
    const anchors: Record<string, RegExp> = {
      gender: /nam|nu/,
      size: /size|kich thuoc|ni tay|co tay/,
      style: /kieu|phong cach/,
      category: /loai trang suc/,
      occasion: /dip/,
      material: /chat lieu/,
      budgetMax: /ngan sach/,
    };
    const valid =
      question &&
      field &&
      ask &&
      ask.length < 115 &&
      /^[^?!.]+\?$/.test(ask) &&
      anchors[field]?.test(fold(ask));
    return [
      intro &&
      /^(Mình|Bạn|Để)[^?.!]{1,55}[.!]$/u.test(intro) &&
      !/(mau|nhan|day chuyen|lac|bong tai|vong tay|san pham|vien da)/.test(
        fold(intro),
      )
        ? intro
        : "",
      ...blocks,
      valid ? ask : question,
    ]
      .filter(Boolean)
      .join("\n\n");
  } catch {
    return fallback;
  }
}
