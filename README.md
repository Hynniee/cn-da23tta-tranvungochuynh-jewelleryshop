# MIRA Jewelry – Thương mại điện tử trang sức (MERN + TypeScript)

**Website** · [https://mira-jewelry.netlify.app](https://mira-jewelry.netlify.app)

MIRA giúp khách hàng tìm, so sánh và đặt mua trang sức. AI Advisor tư vấn theo nhu cầu và ngân sách. Hệ hỗ trợ ra quyết định (DSS) cho phép điều chỉnh trọng số và giải thích thứ hạng của từng sản phẩm.

Dự án dùng npm workspaces với `scr/server/` (Express, MongoDB, TypeScript) và `scr/client/` (React, Vite, TypeScript).

## Chạy nhanh

Cài Node.js 24 và chuẩn bị MongoDB cục bộ hoặc Atlas. Chạy từ thư mục gốc của dự án.

```bash
npm ci
cp -n scr/server/.env.example scr/server/.env
```

Trên PowerShell, dùng `if (!(Test-Path scr/server/.env)) { Copy-Item scr/server/.env.example scr/server/.env }` thay cho lệnh `cp -n`. Trong `scr/server/.env`, đặt `JWT_SECRET` riêng và cấu hình `MONGO_URI` kèm tên cơ sở dữ liệu, ví dụ `mongodb://127.0.0.1:27017/mira_demo`.

```bash
npm run db:check
npm run dev
```

Mở [giao diện](http://localhost:5173) hoặc [kiểm tra API](http://localhost:5001/api/health). Nếu cổng mặc định đang bận, dùng địa chỉ in trong terminal. Với cơ sở dữ liệu thử nghiệm trống, chạy `npm run catalog:import` ở terminal thứ hai để [nạp dữ liệu mẫu](setup/demo-data/datasets.md).

## Chạy bằng Docker

Khởi động Docker Desktop rồi chạy các lệnh sau để tạo môi trường có MongoDB riêng và nạp danh mục mẫu.

```bash
docker compose -f docker/docker-compose.yml -f docker/docker-compose.local.yml up --build -d
docker compose -f docker/docker-compose.yml -f docker/docker-compose.local.yml exec server npm run seed:catalog
```

Mở [danh mục sản phẩm](http://localhost:8080/products) hoặc [kiểm tra API](http://localhost:5000/api/health). Để dừng dịch vụ và giữ dữ liệu trong volume `mongo_data`, chạy

```bash
docker compose -f docker/docker-compose.yml -f docker/docker-compose.local.yml down
```

## Cấu trúc

- `scr/server/src/{routes,controllers,services,models,middleware}` – API Express và xử lý nghiệp vụ.
- `scr/client/src/{pages,components,store,lib}` – giao diện React và quản lý trạng thái.
- `scr/ml/` – dữ liệu, huấn luyện và đánh giá mô hình.
- `scr/test-data/` – [kiểm thử chức năng, API và giao diện](scr/test-data/evaluation.md).
- `setup/`, `docker/` và `netlify/` – cấu hình, tập lệnh và triển khai.

Xem [sơ đồ dữ liệu](thesis/doc/ERD_Jew_PowerDesigner.png) và [nhật ký kiểm chứng](progress-report/validation-2026-10-21.md).

## Kiểm thử

```bash
npm run build
npm run test:cart
npm test
```

Bộ kiểm thử tích hợp dùng MongoDB tạm và Chrome hoặc Edge. Lần đầu chạy có thể cần Internet để tải MongoDB. Kết quả và ảnh giao diện nằm trong `scr/test-data/results/`.

## Hồ sơ đồ án

**Đề tài** · Xây dựng hệ thống thương mại điện tử bán trang sức ứng dụng mô hình ngôn ngữ lớn và hệ hỗ trợ ra quyết định.

| Sinh viên | Email | Điện thoại |
| --- | --- | --- |
| Trần Vũ Ngọc Huỳnh | [110123012@st.tvu.edu.vn](mailto:110123012@st.tvu.edu.vn) | 0328779845 |

- **Báo cáo tiến độ** · [Tuần 1](progress-report/week-01/BCTD%20T1.docx) · [Tuần 2](progress-report/week-02/BCTD%20T2.docx) · [Tuần 3](progress-report/week-03/BCTD%20T3.docx) · [Tuần 4](progress-report/week-04/BCTD%20T4.docx)
- **Thuyết minh** · [Word](thesis/doc/) · [PDF](thesis/pdf/) · [HTML](thesis/html/)
- **Bảo vệ** · [Slide và tư liệu demo](thesis/abs/) · [Tài liệu tham khảo](thesis/refs/)

## Tài liệu kỹ thuật

| Chủ đề | Tài liệu |
| --- | --- |
| Cài đặt | [Phần mềm hỗ trợ](soft/tools.md) · [Sơ đồ triển khai](setup/deployment-guide.md) · [Cấu hình dịch vụ](setup/configuration.md) |
| Kiến trúc và nghiệp vụ | [Chức năng](setup/features.md) · [MVC](setup/MVC.md) · [Quản trị](setup/admin.md) · [Khuyến mãi](setup/promotions.md) · [Đặt lịch](setup/private-salon.md) |
| Tư vấn và học máy | [AI Advisor và DSS](setup/advisor-dss.md) · [Nâng cấp AI](setup/mira-ai-upgrade.md) · [Huấn luyện ML](scr/ml/training.md) · [QLoRA trên Colab](scr/ml/qlora/colab.md) |
