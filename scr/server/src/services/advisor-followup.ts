import { advisorPrice } from "./advisor-criteria.js";
import { fold } from "./catalog-search.js";

type Rate = { rate: number; date: string };
let cached: { value: Promise<Rate | undefined>; until: number } | undefined;

function exchangeRate() {
  if (cached && cached.until > Date.now()) return cached.value;
  const value = fetch("https://api.frankfurter.dev/v2/rate/USD/VND", {
    signal: AbortSignal.timeout(3500),
  })
    .then(async (response) => {
      if (!response.ok) return;
      const data = await response.json();
      if (
        data.base === "USD" &&
        data.quote === "VND" &&
        Number.isFinite(data.rate) &&
        data.rate > 0 &&
        /^\d{4}-\d{2}-\d{2}$/.test(data.date)
      )
        return { rate: data.rate, date: data.date } as Rate;
    })
    .catch(() => undefined);
  cached = { value, until: Date.now() + 3600000 };
  void value.then((rate) => {
    if (!rate && cached?.value === value) cached.until = Date.now() + 60000;
  });
  return value;
}

export async function dollarAmount(message: string) {
  const pattern =
    /(?:\$|\busd\s*)\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(?:usd|đô(?: la)?(?: mỹ)?|do la|dollars?|\$)(?![\p{L}\d])/giu;
  const matches = [...message.matchAll(pattern)];
  if (!matches.length) return;
  const amounts = matches.map((m) =>
    Number((m[1] || m[2]).replace(/[.,](?=\d{3}$)/, "").replace(",", ".")),
  );
  const text = fold(message.replace(pattern, " MONEY "));
  const conversion =
    /\b(bao nhieu (tien viet|dong|vnd|tien vn)|quy doi|sang vnd|doi ra|bang may|bang bao nhieu|ty gia)\b/.test(
      text,
    );
  const amountOnly =
    /^(?:gia |tam |khoang |duoi |cho |con |the |thu |ngan sach |toi da )*money( (di|thoi|nhe|nha|thi sao|dc ko|duoc khong|a|ha))*$/.test(
      text,
    );
  const budget =
    amountOnly ||
    /\b(tim|ngan sach|muc gia|gia money|duoi|toi da|goi y|mua|nhan|bong tai|day chuyen|trang suc|co mau|tam money|khoang money)\b/.test(
      text,
    );
  const fx = await exchangeRate();
  const vnd = fx && amounts.map((amount) => Math.round(amount * fx.rate));
  if (!fx || !vnd?.every((n) => Number.isSafeInteger(n) && n > 0))
    return {
      conversion,
      budget,
      note: "Mình chưa quy đổi được số tiền này. Bạn cho mình mức tiền bằng đồng Việt Nam nhé?",
    };
  const note =
    amounts
      .map(
        (n, i) =>
          `${n.toLocaleString("vi-VN")} USD ≈ ${vnd[i].toLocaleString("vi-VN")} ₫`,
      )
      .join(", ") +
    ` (tỷ giá tham khảo ngày ${fx.date.split("-").reverse().join("/")}).`;
  return {
    conversion,
    budget,
    note,
    amountOnly,
    budgetMax: vnd.at(-1)!,
    budgetMin: vnd.length > 1 ? vnd[0] : undefined,
  };
}

export function resultSummary(p: any) {
  return {
    name: p.name || p.code,
    priceVND: advisorPrice(p),
    priceUnit: p.priceUnit,
    category: p.category,
    material: p.material,
    stone: p.stone,
    style: p.style,
    occasion: p.occasion,
    rating: p.rating || undefined,
    carat: p.carat,
    color: p.color,
    clarity: p.clarity,
    cut: p.cut,
    score: p.score,
    description: p.description?.slice(0, 300),
    availableSizes: p.inventoryEstimated
      ? undefined
      : p.sizeStocks?.filter((s: any) => s.stock > 0).map((s: any) => s.size),
  };
}

export function compareResults(
  items: ReturnType<typeof resultSummary>[],
  message: string,
  criteria: { style?: string; occasion?: string; budgetMax?: number } = {},
) {
  if (items.length === 1) {
    const p = items[0];
    return (
      "Chỉ có 1 mẫu phù hợp là " +
      p.name +
      " (" +
      p.priceVND.toLocaleString("vi-VN") +
      " ₫)." +
      (/so sanh|nao/.test(fold(message))
        ? " Mình chưa có mẫu thứ hai đáp ứng đủ tiêu chí để so sánh."
        : "")
    );
  }
  if (!items.length)
    return "Bạn muốn so sánh hai mẫu nào? Gửi mình tên hoặc đường dẫn của hai mẫu nhé.";
  const money = (value: number) => value.toLocaleString("vi-VN") + " ₫";
  const cheapest = items.reduce((a, b) => (a.priceVND <= b.priceVND ? a : b));
  const best = /\b(re|tiet kiem|gia thap)\b/.test(fold(message))
    ? cheapest
    : items[0];
  if (items.length > 2) {
    const high = Math.max(...items.map((p) => p.priceVND));
    return (
      "Mình gợi ý " +
      best.name +
      " (" +
      money(best.priceVND) +
      ")" +
      (best.score != null ? ", đạt " + best.score + "/100 điểm phù hợp" : "") +
      ". Trong nhóm này, " +
      cheapest.name +
      " có giá thấp nhất " +
      money(cheapest.priceVND) +
      ", mức cao nhất là " +
      money(high) +
      "."
    );
  }
  const other = best === cheapest ? items.find((p) => p !== best)! : cheapest;
  const gap = Math.abs(best.priceVND - other.priceVND);
  const premium = items.find((p) => p !== cheapest)!;
  const sameMetal = cheapest.material && cheapest.material === premium.material;
  const plain = (p: typeof best) =>
    /^khong (?:gan |dinh |co )?da$/.test(fold(p.stone || ""));
  const label = (p: typeof best) =>
    p.name +
    " (" +
    money(p.priceVND) +
    (p.category === "Nhẫn cưới" && p.priceUnit !== "chiếc" ? "/cặp" : "") +
    ")";
  if (sameMetal && plain(cheapest) && premium.stone && !plain(premium)) {
    const preference = fold(
      [message, criteria.style, criteria.occasion].join(" "),
    );
    const highlight =
      /\b(noi bat|du tiec|lap lanh|da hoi)\b/.test(preference) &&
      !/\b(re|tiet kiem|toi gian|nhe nhang)\b/.test(preference) &&
      (criteria.budgetMax == null || premium.priceVND <= criteria.budgetMax);
    const plainLook =
      cheapest.category === "Lắc tay"
        ? "Bạn có thể đeo cùng đồng hồ mà phần cổ tay vẫn trông gọn."
        : "Thiết kế không gắn đá dễ phối cùng những món trang sức bạn đã có.";
    const extra = gap ? "chênh nhau " + money(gap) : "cùng giá";
    const common =
      "Cả hai đều làm từ " + cheapest.material + ", " + extra + ".";
    return highlight
      ? "Nếu muốn tạo điểm nhấn khi đi tiệc, mình chọn " +
          label(premium) +
          ". Phần " +
          premium.stone +
          " sẽ nổi bật khi phối với váy hoặc áo trơn.\n\n" +
          common +
          " Nếu bạn đeo đi làm nhiều hơn, mình chọn " +
          label(cheapest) +
          ". " +
          plainLook
      : "Nếu đeo hằng ngày, mình chọn " +
          label(cheapest) +
          ". " +
          plainLook +
          "\n\n" +
          common +
          " " +
          label(premium) +
          " có thêm " +
          premium.stone +
          ". " +
          (gap
            ? "Mình chỉ thấy đáng chi thêm nếu"
            : "Mình sẽ chọn mẫu này nếu") +
          " bạn thích đeo riêng một món làm điểm nhấn với váy hoặc áo trơn.";
  }
  const describe = (p: typeof best) =>
    [
      p.name,
      money(p.priceVND) + (p.priceUnit ? "/" + p.priceUnit : ""),
      p.material,
      p.stone,
      p.style,
      p.carat && p.carat + " ct",
      p.clarity,
      p.cut,
    ]
      .filter(Boolean)
      .join(" · ");
  const advice = gap
    ? "Nếu ưu tiên ngân sách, mình chọn " +
      cheapest.name +
      " để tiết kiệm " +
      money(gap) +
      "."
    : "Hai mẫu cùng giá.";
  const difference = ["material", "stone", "style", "cut", "clarity"] as const;
  const key = difference.find(
    (k) => premium[k] && cheapest[k] && premium[k] !== cheapest[k],
  );
  return (
    advice +
    "\n\n" +
    describe(cheapest) +
    "\n" +
    describe(premium) +
    (key
      ? "\n\nMình sẽ chọn " +
        premium.name +
        " nếu bạn thích " +
        premium[key] +
        " hơn " +
        cheapest[key] +
        "."
      : "")
  );
}

export function understatedGift(
  items: ReturnType<typeof resultSummary>[],
  question: string,
) {
  if (
    items.length !== 2 ||
    !/\b(nhe nhang|thanh lich|toi gian|diu dang|kin dao)\b/.test(question) ||
    /\b(khong|ko|khong thich|dung|tranh|ngoai tru|nhung|so sanh gia)\b/.test(
      question,
    )
  )
    return;
  const options = items
    .map((item) => {
      const name = fold(item.name);
      const style = fold(item.style || "");
      const subtle =
        /\b(manh|tron|nho|mini|toi gian|thanh manh|thanh lich)\b/.test(
          name + " " + style,
        );
      const accent = /\b(ngoi sao|dinh da|hoa tiet|ban lon|ca tinh)\b/.test(
        name,
      );
      const wrist = ["Lắc tay", "Vòng tay"].includes(item.category);
      const reason: Record<string, string> = {
        "Lắc tay": "một điểm nhấn ở cổ tay rất hợp với áo sơ mi hoặc váy trơn",
        "Vòng tay": "một điểm nhấn ở cổ tay rất hợp với áo sơ mi hoặc váy trơn",
        "Bông tai": "chỉ cần vén tóc một bên là có điểm nhấn nhẹ ở gương mặt",
        Nhẫn: "đeo riêng một chiếc sẽ tạo điểm nhấn gọn gàng trên tay",
        "Dây chuyền": "đeo một dây với áo cổ mở sẽ tạo điểm nhấn nhẹ ở cổ",
        "Mặt dây chuyền":
          "phối với dây mảnh và áo trơn sẽ giữ tổng thể thanh thoát",
      };
      return {
        item,
        reason: reason[item.category],
        score: Number(subtle) * 3 + Number(wrist) - Number(accent),
      };
    })
    .sort((a, b) => b.score - a.score);
  const [best, other] = options;
  if (!best.reason || best.item.category === other.item.category) return;
  return (
    "Với gu nhẹ nhàng, thanh lịch, mình nghiêng về " +
    best.item.name +
    " vì " +
    best.reason +
    ". " +
    (other.item.category === "Bông tai"
      ? "Nếu bạn ấy thích làm nổi bật gương mặt thì mình chọn " +
        other.item.name +
        "."
      : other.item.category === "Nhẫn"
        ? "Còn " +
          other.item.name +
          " sẽ hợp hơn nếu bạn biết chính xác ni nhẫn của bạn ấy."
        : "Bạn có thể tặng riêng món này để bạn ấy dễ phối hằng ngày.")
  );
}
