import { normalizeAdvisorText } from "./advisor-message.js";

export function giftDetails(message: string) {
  const text = normalizeAdvisorText(
    message.replace(/\bnăm\b/giu, "").replace(/nữa/giu, ""),
  );
  const recipient = text.match(
    /\b(?:tang|mua cho|danh cho|cho) (ban gai|ban trai|ban nu|ban nam|nguoi yeu|vo|chong|me|ma|bo|ba|chi gai|em gai|anh trai|em trai|con gai|con trai|ban than)\b/,
  )?.[1];
  const gender =
    /\b(nam va nu|nam nu|ca nam lan nu|chua biet gioi tinh|khong phan biet)\b/.test(
      text,
    )
      ? undefined
      : /\b(nu|ban gai|vo|me|chi gai|em gai|con gai)\b/.test(text)
        ? "Nữ"
        : /\b(nam|ban trai|chong|anh trai|em trai|con trai)\b/.test(text) ||
            (recipient === "bo" && /bố/i.test(message))
          ? "Nam"
          : undefined;
  const size = text.match(
    /\b(?:ni|size|kich thuoc|kich co|co tay|dai)\s*(?:so )?(\d{1,2})\s*(cm)?\b|\b(\d{2})\s*cm\b/,
  );
  return {
    recipient:
      recipient && !["bo", "ma", "ba"].includes(recipient)
        ? recipient
        : undefined,
    gender,
    size: size
      ? (size[1] || size[3]) + (size[2] || size[3] ? " cm" : "")
      : undefined,
    engraving:
      (/\bkhac (ten|chu|ngay|ky tu)\b/.test(text) &&
        !/khong (can )?khac/.test(text)) ||
      undefined,
  };
}

export function advisorPrice(p: any, c?: any): number {
  return (
    p.priceVND ??
    (p.salePrice ?? p.price) *
      (p.category === "Nhẫn cưới" && c?.pair !== "single" ? 2 : 1)
  );
}

export function fitsGift(p: any, criteria: any) {
  if (criteria.engraving && !p.engravingAllowed) return false;
  if (p.category === "Nhẫn cưới") {
    if (
      p.stock < (criteria.pair === "single" ? 1 : 2) ||
      (criteria.giftChat &&
        !criteria.category &&
        (criteria.gender ||
          criteria.size ||
          (criteria.occasion &&
            !["Cưới", "Quà tặng"].includes(criteria.occasion))))
    )
      return false;
  } else if (
    criteria.gender &&
    p.gender &&
    p.gender !== "Chưa xác định" &&
    p.gender !== "Unisex" &&
    p.gender !== criteria.gender
  )
    return false;
  if (criteria.size) {
    if (p.inventoryEstimated) return false;
    const wanted = String(criteria.size);
    if (
      !p.sizeStocks?.some(
        (row: { size: string; stock: number }) =>
          row.stock >=
            (p.category === "Nhẫn cưới" && criteria.pair !== "single"
              ? 2
              : 1) &&
          (row.size === wanted || row.size === wanted + " cm"),
      )
    )
      return false;
  }
  return true;
}

export function giftAdviceForResults(items: any[], criteria: any) {
  const describe = (p: any) =>
    p.name +
    " (" +
    advisorPrice(p).toLocaleString("vi-VN") +
    (p.category === "Nhẫn cưới" ? " ₫/cặp)" : " ₫)");
  const regular = items.find((p) => p.category === "Nhẫn");
  const wedding = items.find((p) => p.category === "Nhẫn cưới");
  const chain = items.find((p) => p.category === "Dây chuyền");
  const pendant = items.find((p) => p.category === "Mặt dây chuyền");
  if (criteria.category === "Dây chuyền" && chain && pendant) {
    const sum = advisorPrice(chain) + advisorPrice(pendant);
    const over =
      criteria.budgetMax != null &&
      (criteria.exclusiveMax
        ? sum >= criteria.budgetMax
        : sum > criteria.budgetMax);
    return (
      "Nếu chưa có dây, bạn có thể chọn " +
      describe(chain) +
      ". Nếu đã có dây và muốn thêm điểm nhấn, bạn xem " +
      describe(pendant) +
      ". Hai món bán riêng, tổng là " +
      sum.toLocaleString("vi-VN") +
      " ₫" +
      (over ? ", vượt mức bạn đặt ra." : ".")
    );
  }
  if (criteria.category === "Nhẫn" && regular && wedding)
    return (
      "Nếu để đeo hằng ngày, mình chọn " +
      describe(regular) +
      ". Nếu đang chuẩn bị cho lễ cưới, bạn xem " +
      describe(wedding) +
      ". Cặp nhẫn cưới cần chọn ni cho từng người."
    );
  const male = items.find(
    (p) => p.gender === "Nam" && p.category !== "Nhẫn cưới",
  );
  const female = items.find(
    (p) => p.gender === "Nữ" && p.category !== "Nhẫn cưới",
  );
  if (male && female && !criteria.gender && male.category === female.category)
    return (
      "Mình chọn hai hướng trong tầm giá của bạn. Mẫu nam là " +
      describe(male) +
      ", còn mẫu nữ là " +
      describe(female) +
      "."
    );
}
