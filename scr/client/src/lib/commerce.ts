import config from "../../../server/src/data/storeConfig.json";
export const categories = config.categories;
export const standardShippingFee = config.shippingFee;
export const shippingFee = (subtotal: number) =>
  subtotal <= 0 || subtotal >= config.freeShippingFrom ? 0 : config.shippingFee;
export const freeShippingFrom = config.freeShippingFrom;
export const normalizeSearch = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim();

export function paymentMethodLabel(method?: string) {
  if (method === "COD") return "COD · Thanh toán khi nhận hàng";
  if (method === "BANK_QR") return "Chuyển khoản ngân hàng (QR)";
  return method || "Chưa có thông tin";
}

export const orderLabels: Record<string, string> = config.orderLabels;
export const orderTransitions: Record<string, string[]> =
  config.orderTransitions;
