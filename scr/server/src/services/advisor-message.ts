export function normalizeAdvisorText(message: string) {
  return message
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function clearsAdvisorMaterial(message: string) {
  const text = normalizeAdvisorText(message);
  return /\b(?:(?:bo|khong can|khong gioi han|khong rang buoc)(?: gioi han| rang buoc| tieu chi)?(?: ve)? chat lieu|chat lieu(?: nao)? (?:cung duoc|khong quan trong|khong bat buoc)|(?:bat ky|tuy y) chat lieu)\b/.test(
    text,
  );
}

const greeting =
  /^(?:good morning|good afternoon|good evening|xin chao|chao buoi sang|chao buoi toi|hello+|hi+|hey+|helo+|chao|alo)(?:\s+|$)/;
const restart =
  /^(?:bat dau lai(?: tu dau)?|bat dau (?:hoi thoai|tu van) moi|hoi thoai moi|tu van moi|lam lai tu dau|reset|start over|new chat|tu van lai tu dau|doi chu de|quen (?:cac |nhung )?(?:tieu chi|thong tin|nhu cau)(?: cu| truoc do| truoc)?)(?:\s+|$)/;

// A request for another product can cross categories. "Mẫu khác" stays in the same one.
export function wantsAnyProduct(message: string) {
  const text = normalizeAdvisorText(message);
  if (/\b(khong can|khong muon|dung goi y|viet|dich|giai thich)\b/.test(text))
    return false;
  return /\b(?:sp|san pham|trang suc|loai san pham|danh muc) (?:nao )?(?:khac|bat ki|bat ky|cung duoc|cung ok|gi cung duoc)\b|\b(?:bat ki|bat ky) (?:sp|san pham|trang suc)\b|\b(?:loai|mon|mau) nao cung (?:duoc|ok)\b/.test(
    text,
  );
}

export function shortShoppingReply(message: string) {
  const text = normalizeAdvisorText(message);
  if (
    /^con(?: gi| mau| cai| nua| them| mau nao| mau nao nua)* (?:k|ko|khong|hong|hem|hok|khum|hông)(?: a| nha| vay| v| shop)*$/.test(
      text,
    )
  )
    return "more";
  if (
    /^(?:(?:ban|mira|shop|cu) )?(?:(?:chon|lay|goi y|tu chon|pick) )?(?:dai|tuy ban|tuy shop|sao cung duoc|gi cung duoc|bat ki|bat ky|ngau nhien|ho (?:minh|t)|giup (?:minh|t|tui)|dum (?:minh|t|tui))(?: mot| 1| mon| cai| mau| di| nha| nhe| cho| t| minh| tui| luon)*$/.test(
      text,
    )
  )
    return "pick";
}

export function asksForMore(message: string) {
  // Keep colour and size enquiries on the product-advice path.
  if (/\bmàu(?:\s|$)/iu.test(message) && !message.toLowerCase().includes("mẫu"))
    return false;
  const text = normalizeAdvisorText(message);
  if (/\b(?:size|kich co|so sanh|khong can them|khong muon xem)\b/.test(text))
    return false;
  return (
    /\b(?:con|co) (?:them )?(?:mau|cai|kieu|mon|san pham|sp|lua chon|thiet ke|vien)(?: nao)?(?: khac| nua| khac nua)?(?: khong| ko| k| hong| hem| hok| hum| hung| khum| nua| nao| khac)\b/.test(
      text,
    ) ||
    /\b(?:them (?:vai |may )?(?:mau|san pham|sp|lua chon)|(?:mau|cai|kieu|mon|san pham|sp|lua chon|goi y|vien) khac|mau nua|xem tiep)\b/.test(
      text,
    ) ||
    /^(?:con (?:gi |cai gi )?nua|(?:cho (?:minh|t|toi|em) )?(?:xem|goi y) them)(?: hong| khong| ko| k| hem| khum| hok| di| nhe| nha| a)*$/.test(
      text,
    )
  );
}

// Only match complete reactions so "ok, cho mình xem nhẫn" remains a request.
export function casualReply(message: string) {
  const text = normalizeAdvisorText(message);
  if (!text && /\p{Extended_Pictographic}/u.test(message)) return "😊";
  if (
    /^(?:ok+|oke+y*|okay|oki+|okie+|da|ua|uh+|um+|u+|uk+|roi|duoc|dung|yes|no|co|khong|thoi|hay|haha+|hihi+|hehe+|dep|xinh|tuyet|tot|(?:minh |em |t )?(?:hieu|biet))(?: (?:ok+|roi|nha+|nhe+|ne|a|ha|luon|vay|v|qua|ban|shop|mira))*$/.test(
      text,
    ) ||
    /^vâng[.! ]*$/iu.test(message)
  )
    return "Oke bạn nha 😊";
  if (
    /^(?:(?:ok+|oke|da|vang) )?(?:cam on|cam on nhe|camon|thanks?|thank you|tks|thank kiu|thx)(?: (?:ban|mira|shop|nha|nhe|a|nhieu|nhiu|nhe+))*$/.test(
      text,
    )
  )
    return "Không có gì đâu 😊";
  if (
    /^(?:tam biet|bye+|bai bai|hen gap lai)(?: (?:nha|nhe|mira|ban))*$/.test(
      text,
    )
  )
    return "Hẹn gặp lại bạn nhé 👋";
}

export function refersToOpenProduct(message: string) {
  const text = normalizeAdvisorText(message);
  return /\b(?:sp|san pham|mau|mon|chiec|cai|em|doi|bo|nhan|bong tai|hoa tai|lac tay|day chuyen|vong tay|charm|trang suc) (?:nay|nay ne|dang (?:mo|xem)|(?:minh|toi|t|tui|em) dang xem)\b|\b(?:this product|this item|this ring)\b/.test(
    text,
  );
}

export function requestsProductContext(message: string) {
  const text = normalizeAdvisorText(message);
  return /\b(?:tu van|gop y|nhan xet|goi y|hop voi|co hop|hop khong|nen mua|dang mua|dep khong|dep ko|on khong|on ko|cai nao|mau nao|chiec nao|em nao|chiec nay|em nay|sp nay|mon nay|size|kich co|kich thuoc|bao nhieu|gia|con hang|ton kho|phoi do|bao quan|khac chu|deo|chon giup|loai nao|mau nay|mau khac)\b/.test(
    text,
  );
}

function isShoppingMessage(text: string) {
  return (
    /\b(?:trang suc|nhan(?! vien| tin)|day chuyen|mat day|bong tai|hoa tai|vong tay|lac tay|lac chan|charm|kim cuong|diamond|jewelry|jewellery|ring|necklace|earrings?|bracelet|bac|vang|bach kim|platinum|ngoc trai|ruby|sapphire|emerald|zircon|da mau|loai da|dinh da|khong da|tron|thach anh|chat lieu|phong cach|toi gian|don gian|co dien|hien dai|cau hon|sinh nhat|ky niem|qua tang|mua qua|tim qua|qua cho|tang qua|hang ngay|ngan sach|budget|carat|4cs|clarity|cut|color|giac cat|tinh khiet|trong so|uu tien|tieu chi|danh gia|re hon|dat hon|cheaper|mau khac|loai khac|cai khac|mau nay|mau do|mau thu|mau dau|mau cuoi|mau so|chi tiet|cai nay|cai do|cai thu|san pham|lua chon|so sanh|them mau|giam|tang len|giu nguyen|bo gioi han)\b/.test(
      text,
    ) ||
    /\d+\s*(?:trieu|nghin|ngan|k|tr|m)\b/.test(text) ||
    /\b(?:duoi|tren|tu|toi da|khoang|tam)\s+\d+/.test(text) ||
    /^\d+(?:\s*\d+)*(?:\s*(?:k|tr|m|ct))?$/.test(text) ||
    /\b(?:vvs[12]|vs[12]|si[12]|excellent)\b/.test(text) ||
    /^(?:co|khong|dung roi|yes|no)$/.test(text)
  );
}

export function classifyAdvisorMessage(message: string): {
  kind: "continue" | "restart" | "unrelated";
  hasRequest: boolean;
  greetingOnly: boolean;
} {
  let text = normalizeAdvisorText(message);
  let startsFresh = false;
  let greeted = false;
  let restarted = false;
  // Consume repeated salutations, optional names and explicit restart commands.
  for (let count = 0; count < 5; count++) {
    const salutation = text.match(greeting);
    const prefix = salutation || text.match(restart);
    if (!prefix) break;
    startsFresh = true;
    if (salutation) greeted = true;
    else restarted = true;
    text = text
      .slice(prefix[0].length)
      .replace(
        /^(?:(?:mira(?: ai)?|shop|ban|em|chi|anh)(?: oi)?|oi)(?:\s+|$)/,
        "",
      )
      .trim();
  }
  const hasRequest = isShoppingMessage(text) || asksForMore(message);
  return {
    kind: startsFresh ? "restart" : hasRequest ? "continue" : "unrelated",
    hasRequest,
    greetingOnly:
      greeted && !restarted && /^(?:a|nha|nhe|ne|nhe shop)?$/.test(text),
  };
}

export function freshAdvisorAnswer(message: string) {
  const text = normalizeAdvisorText(message);
  if (/\b(?:cam on|thank you|thanks|thank u)\b/.test(text))
    return "Rất vui được hỗ trợ bạn! Bạn có thể hỏi thêm hoặc điều chỉnh nhu cầu ngay trong cuộc trò chuyện này";
  if (/\b(?:ban la ai|mira la ai|who are you)\b/.test(text))
    return "Mình là MIRA AI, trợ lý tư vấn trang sức của MIRA. Bạn đang tìm loại trang sức nào và ngân sách khoảng bao nhiêu?";
  if (/\b(?:tam biet|bye|goodbye)\b/.test(text))
    return "Tạm biệt bạn! Khi quay lại, bạn có thể tiếp tục cuộc trò chuyện này nhé";
  if (restart.test(text))
    return "Để đặt lại tiêu chí, bạn hãy bấm nút bắt đầu lại phía trên.";
  return "Xin chào! Mình là MIRA AI. Bạn muốn mình hỗ trợ thêm điều gì về trang sức?";
}

export function advisorRecommendationAnswer(name: string) {
  return `Chào bạn, mình là tư vấn viên MIRA. Dựa trên ngân sách và tiêu chí của bạn, mình thấy “${name}” là lựa chọn phù hợp nhất.`;
}
