# Voucher, giảm giá và flash sale

Mở `/admin` và chọn **Khuyến mãi**. Tài khoản admin hoặc manager có thể tạo, sửa, bật/tắt chương trình trong ba tab:

- **Voucher:** mã 3–32 ký tự, giảm theo phần trăm hoặc số tiền, đơn tối thiểu và giảm tối đa mỗi đơn.
- **Giảm giá:** chọn một số sản phẩm hoặc toàn bộ danh mục; giảm theo phần trăm hoặc số tiền.
- **Flash sale:** cùng cách chọn sản phẩm, với lịch bắt đầu/kết thúc rõ ràng. Sản phẩm nhận nhãn Flash Sale khi đây là ưu đãi tạo ra giá thấp nhất.

Ngày giờ nhập theo múi giờ thiết bị, gửi lên API dưới dạng ISO UTC. Chương trình chỉ áp dụng khi được bật và `startsAt <= thời điểm tính giá < endsAt`. Trạng thái gồm Sắp diễn ra, Đang diễn ra, Đã kết thúc và Đã tắt. Tắt chương trình giữ lại lịch sử, không xóa dữ liệu.

## Quy tắc tính tiền

1. Mỗi đơn chỉ dùng một phương án. Hệ thống so sánh giá gốc, nhóm giá Deal của sản phẩm, từng chương trình giảm giá, từng Flash Sale và một voucher khách chọn. Mỗi phương án tính riêng từ giá gốc và chỉ giảm trên sản phẩm đủ điều kiện. Chương trình có tổng tiền phải trả thấp nhất sau phí giao hàng được chọn. Khi bằng nhau, ưu tiên giữ lại voucher.
2. Giỏ hàng và thanh toán dùng chung mã đã chọn trong phiên trình duyệt. Nhập hoặc chọn mã mới sẽ thay mã cũ. Hộp chọn hiển thị sáu mã mỗi trang, sắp xếp theo số tiền có thể giảm. Mã riêng có thể nhập trực tiếp.
3. Ngưỡng áp dụng và các bậc của voucher tính trên tổng giá gốc trước phí giao hàng. Mức giảm tối đa tính theo đơn với voucher và theo đơn vị sản phẩm với chương trình sản phẩm. Phần trăm được làm tròn xuống theo đồng. Voucher không trừ vào phí giao hàng.
4. Server đọc lại giá, tồn kho, chương trình và voucher từ primary khi tạo đơn; không tin giá hay số tiền giảm do client gửi. Nếu tổng tiền khác báo giá khách vừa xác nhận, API trả 409, chưa tạo đơn/trừ tồn kho và yêu cầu xác nhận lại.
5. Đơn hàng lưu giá đã áp dụng, snapshot chương trình từng dòng, mã voucher, số tiền giảm và tổng cuối cùng. Việc tắt/hết hạn chương trình không sửa đơn cũ hoặc giá gốc của sản phẩm.

Voucher thành viên và mã chào mừng chỉ dùng một lần khi mã thực sự được áp dụng. Voucher thông thường có thể dùng lại trong thời hạn hiệu lực. Flash sale chưa có quota tồn kho riêng; vẫn kiểm tra và trừ tồn kho chung của sản phẩm khi đặt đơn.

## API

- `GET /api/promotions`: danh sách quản trị, cần admin/manager.
- `POST /api/promotions`: tạo chương trình.
- `PUT /api/promotions/:id`: sửa đầy đủ chương trình.
- `PATCH /api/promotions/:id/active`: bật/tắt qua `{ "active": true/false }`.
- `POST /api/promotions/quote`: tính báo giá từ danh sách `{ product, quantity, size, engraving? }` và `voucherCode` tùy chọn; khách chưa đăng nhập cũng có thể kiểm tra giỏ.

API thay đổi chương trình kiểm tra kết nối primary trước khi ghi. Nếu Atlas chỉ đọc được secondary, giao diện báo lỗi kết nối; không báo lưu thành công hoặc tự chuyển database.

## Kiểm thử

Chạy `npm run build`, mở web local rồi chạy `npm run test:promotions`. Bộ kiểm thử dùng MongoDB tạm riêng, bao gồm phân quyền, mã trùng, dữ liệu không hợp lệ, điều kiện áp dụng, lịch chạy, giá tốt nhất, tính tổng, lưu đơn, xác nhận lại khi giá đổi và thao tác quản trị/thanh toán trên Chrome. Không tạo khuyến mãi hay đơn thử trong Atlas thật.
