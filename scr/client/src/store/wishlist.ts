import { request, token } from "../lib/api";
import { readStoredObject } from "../lib/storage";
import { notify } from "../lib/notifications";
import { trackBehavior } from "../lib/behavior";

function key() {
  const user = readStoredObject<{ id?: string; _id?: string }>("mira_user", {});
  const owner = user.id || user._id;
  return token() && owner ? "mira_wishlist:" + owner : "mira_wishlist";
}
function publish(owner: string, items: string[]) {
  localStorage.setItem(owner, JSON.stringify(items));
  window.dispatchEvent(new Event("wishlistchange"));
}
let revision = 0;
export async function syncWishlist() {
  const owner = key(),
    ticket = ++revision;
  window.dispatchEvent(new Event("wishlistchange"));
  if (owner === "mira_wishlist") return;
  try {
    const items = await request("/auth/me/favorites");
    if (ticket === revision && owner === key() && Array.isArray(items))
      publish(owner, items);
  } catch {}
}
export function getWishlist(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(key()) || "[]");
    return Array.isArray(value)
      ? value.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}
const pending = new Set<string>();
export async function toggleWishlist(id: string) {
  const owner = key(),
    tag = owner + ":" + id;
  if (pending.has(tag)) return;
  const adding = !getWishlist().includes(id);
  pending.add(tag);
  revision++;
  try {
    if (owner !== "mira_wishlist")
      await request("/auth/me/favorites/" + encodeURIComponent(id), {
        method: adding ? "PUT" : "DELETE",
      });
    if (owner !== key()) return;
    const ids = getWishlist().filter((x) => x !== id);
    publish(owner, adding ? [...ids, id] : ids);
    if (adding) trackBehavior("WISHLIST", { product: id });
    notify(
      adding
        ? "Đã thêm sản phẩm vào danh sách yêu thích"
        : "Đã xóa sản phẩm khỏi danh sách yêu thích",
    );
  } catch {
    notify("Chưa thể cập nhật danh sách. Vui lòng thử lại.", "info");
  } finally {
    pending.delete(tag);
  }
}
