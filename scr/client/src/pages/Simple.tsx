import WishlistProducts from "../components/WishlistProducts";
export function Wishlist() {
  return (
    <section className="simple">
      <p className="eyebrow">WISHLIST</p>
      <h1>Sản phẩm yêu thích</h1>
      <p>Các sản phẩm bạn bấm ♡ được lưu trên trình duyệt này</p>
      <WishlistProducts />
    </section>
  );
}
