import type { Intent } from "./gemini.service.js";
import { advisorPrice } from "./advisor-criteria.js";
import { normalizeAdvisorText } from "./advisor-message.js";

const people: Record<string, string> = {
  "ban gai": "bạn gái",
  "ban trai": "bạn trai",
  "nguoi yeu": "người yêu",
  "ban than": "bạn thân",
  "ban nu": "bạn nữ",
  "ban nam": "bạn nam",
  me: "mẹ",
  bo: "bố",
  vo: "vợ",
  chong: "chồng",
  "chi gai": "chị gái",
  "em gai": "em gái",
  "anh trai": "anh trai",
  "em trai": "em trai",
  "con trai": "con trai",
  "con gai": "con gái",
};

// A bare budget is a constraint, not a request to pick a product.
export function isBudgetOnly(text: string, local: Intent) {
  if (local.budgetMax == null && local.budgetMin == null) return false;
  return /^(?:(?:vay|the|thi|con|minh|tui|toi|em|anh|chi|co|ngan sach|gia|tam|khoang|duoi|tren|tu|toi da|toi thieu|nang|tang|len|doi|thanh|la|chi|duoc|den|toi|do lai|tro lai|thoi|di|nhe|nha|a|ha|sao|vnd|dong|d|trieu|tr|k|nghin|ngan|m|\d+(?:trieu|tr|k|m|nghin|ngan|d)?)(?: |$))+$/.test(text);
}

export function consultationTurn(
  text: string,
  local: Intent,
  pending: boolean,
) {
  const recipient = Object.keys(people).find(
    (key) => text === key || text === key + " minh" || text === key + " a",
  );
  if (pending && recipient && !local.recipient) local.recipient = recipient;
  const self =
    /\b(tu deo|tu mua cho minh|mua cho ban than minh|minh deo|tui deo|mua cho minh deo|deo hang ngay)\b/.test(
      text,
    );
  if (self) {
    local.recipient = "self";
    local.occasion ??= "Đeo hằng ngày";
  }
  const direct =
    /\b(cho xem|cho minh xem|xem thu|xem truoc|tu chon|chon giup|khong biet nua|khong co|mien dep|chua nghi|chua tinh|sao cung dc|gi cung dc|gui mau|xem mau|xem luon|goi y luon|ca hai|ca 2|day thoi|mat thoi|co day roi|chua co day|dai di|tuy ban|sao cung duoc|chua biet|khong ro|khong biet|chua co ngan sach|khong gioi han|con k|con ko|con khong)\b/.test(
      text,
    ) || /^(day|mat)$/.test(text);
  const anyGender =
    /\b(?:ca hai|ca 2|nam va nu|nam nu|ca nam lan nu|nam hay nu cung (?:duoc|dc)|khong phan biet|bo qua|khong quan trong|gioi tinh nao cung (?:duoc|dc))\b/.test(
      text,
    );
  const gift =
    /\b(mua qua|chon qua|tim qua|qua tang|mua tang|mua de tang|mua cho|tang qua)\b/.test(
      text,
    );
  const request =
    /^(?:(?:tui|minh|t|toi|em|anh|chi) )?mua\b/.test(text) ||
    (!!local.category && text === normalizeAdvisorText(local.category)) ||
    /\b(muon mua|can mua|muon tim|can tu van|muon tu van|tu van|tv|dang tim|muon sam)\b/.test(
      text,
    );
  const unrelated =
    /\b(viet|dich|giai thich|tai sao|huong dan|cach do|ke chuyen|nghia la gi|lam tho|bao nhieu)\b/.test(
      text,
    );
  const start =
    !unrelated &&
    !direct &&
    (gift ||
      (request &&
        !!(
          local.category ||
          local.recipient ||
          /\b(trang suc|qua|shop)\b/.test(text)
        )) ||
      /^(?:tu van|tv)(?: cho)? (?:t|tui|minh|toi|em)(?: voi| di| nha)?$/.test(
        text,
      ));
  return {
    start: start && !anyGender,
    gift,
    anyGender,
    direct: pending && (direct || anyGender) && !unrelated,
    self,
  };
}

export function nextQuestion(
  intent: Intent,
  pending: boolean,
  silverChain: boolean,
  gift: boolean,
) {
  if (gift && !pending && !intent.gender && !intent.recipient)
    return "Bạn đang chọn quà cho ai vậy?";
  if (silverChain && !pending && !intent.recipient)
    return "Bạn đang muốn mua dây để đeo riêng hay đã có dây rồi và muốn tìm thêm mặt dây?";
  if (!pending && !intent.recipient && !intent.gender && !intent.occasion)
    return intent.category
      ? "Bạn chọn " +
          intent.category.toLowerCase() +
          " để đeo hay để tặng ai vậy?"
      : "Bạn đang chọn cho mình hay muốn tìm quà tặng ai vậy?";
  const person = people[normalizeAdvisorText(intent.recipient || "")];
  if (person)
    return (
      "Bạn dự tính dành khoảng bao nhiêu cho " +
      (intent.occasion === "Sinh nhật" ? "quà sinh nhật" : "món quà") +
      " tặng " +
      person +
      "?"
    );
  if (intent.category === "Nhẫn cưới")
    return "Hai bạn dự tính chi khoảng bao nhiêu cho cả cặp nhẫn?";
  return "Bạn muốn mình chọn trong tầm giá nào?";
}

type Item = {
  name: string;
  category: string;
  price: number;
  salePrice?: number;
  gender?: string;
};

export function describeChoice(item: Item) {
  return (
    item.name +
    " (" +
    advisorPrice(item).toLocaleString("vi-VN") +
    (item.category === "Nhẫn cưới" ? " ₫/cặp)" : " ₫)")
  );
}

export function personalAdvice(items: Item[], intent: Intent) {
  const recipient = people[normalizeAdvisorText(intent.recipient || "")];
  const gift = !!recipient || intent.occasion === "Quà tặng";
  const first = items[0];
  if (!first) return;
  const other = items.find((p) => p.category !== first.category);
  const reasons: Record<string, string> = {
    Nhẫn: intent.size
      ? "Bạn có thể đeo riêng chiếc này để tạo điểm nhấn ở tay."
      : gift
        ? "Nếu muốn giữ bí mật, bạn có thể lấy một chiếc nhẫn người ấy đeo vừa ở đúng ngón để đo ni."
        : "Bạn định đeo ở ngón nào để mình hướng dẫn đo ni cho vừa?",
    "Nhẫn cưới":
      "Giá này đã tính cả hai chiếc. Hai bạn đã biết ni của từng người chưa?",
    "Bông tai": gift
      ? "Món này không cần đo ni như nhẫn. Bạn có biết người nhận thường đeo bông tai kiểu gì không?"
      : "Bạn thử vén tóc một bên để đôi bông tai nổi bật hơn nhé.",
    "Dây chuyền":
      "Nếu hay mặc áo cổ tròn, bạn có thể đo một sợi dây đang đeo vừa ý để chọn độ dài.",
    "Mặt dây chuyền":
      "Đây là mặt dây bán riêng. Bạn đã có dây để phối cùng chưa?",
    Charm:
      "Trước khi chọn, mình muốn kiểm tra xem charm có hợp với chiếc vòng đang dùng không. Bạn có biết kiểu vòng không?",
    "Lắc tay": intent.size
      ? "Bạn có thể phối riêng với áo tay lỡ để lộ phần cổ tay."
      : "Bạn biết số đo cổ tay chưa để mình xem chiều dài nào vừa?",
    "Vòng tay": "Bạn thích đeo vừa cổ tay hay rộng một chút?",
  };
  const lead = recipient
    ? "Để tặng " + recipient + ", mình nghiêng về "
    : "Mình nghiêng về ";
  if (
    other &&
    !intent.category &&
    first.category === "Bông tai" &&
    ["Dây chuyền", "Lắc tay", "Vòng tay"].includes(other.category)
  )
    return (
      lead +
      describeChoice(first) +
      ". Đôi này tạo điểm nhấn khi vén tóc hoặc buộc tóc lên. Nếu " +
      (recipient || "người nhận") +
      " ít đeo bông tai, mình sẽ chọn " +
      describeChoice(other) +
      " để dễ phối hằng ngày."
    );
  if (
    other &&
    !intent.category &&
    other.category === "Nhẫn" &&
    first.category === "Bông tai"
  )
    return (
      lead +
      describeChoice(first) +
      ". Nếu chưa biết ni thì chọn bông tai sẽ dễ hơn. Còn nếu đã biết ni, mình thích " +
      describeChoice(other) +
      " để đeo hằng ngày."
    );
  if (reasons[first.category])
    return lead + describeChoice(first) + ". " + reasons[first.category];
}
