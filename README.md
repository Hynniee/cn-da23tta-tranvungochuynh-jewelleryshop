<div align="center">

# MIRA Jewelry

### Thương mại điện tử trang sức ứng dụng mô hình ngôn ngữ lớn và hệ hỗ trợ ra quyết định

[![Website](https://img.shields.io/badge/Website-Netlify-007C78?style=for-the-badge&logo=netlify&logoColor=white)](https://mira-jewelry.netlify.app)
![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-222222?style=for-the-badge&logo=express)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-298447?style=for-the-badge&logo=mongodb&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)

**[https://mira-jewelry.netlify.app](https://mira-jewelry.netlify.app)**

[Khám phá trang sức](https://mira-jewelry.netlify.app/products) · [Hỏi MIRA](https://mira-jewelry.netlify.app/advisor) · [So sánh kim cương](https://mira-jewelry.netlify.app/diamond-dss) · [Đặt lịch tư vấn](https://mira-jewelry.netlify.app/appointments)

</div>

---

## Mục lục

- [Tổng quan](#tong-quan)
- [Giới thiệu đồ án](#gioi-thieu-do-an)
- [Chức năng chính](#chuc-nang-chinh)
- [Kiến trúc](#kien-truc)
- [AI Advisor và DSS](#ai-advisor-va-dss)
- [Công nghệ](#cong-nghe)
- [Bảo mật](#bao-mat)
- [Cấu trúc thư mục](#cau-truc-thu-muc)
- [Bắt đầu nhanh](#bat-dau-nhanh)
- [Biến môi trường](#bien-moi-truong)
- [Scripts thường dùng](#scripts-thuong-dung)
- [Tài liệu API](#tai-lieu-api)
- [Mô hình dữ liệu](#mo-hinh-du-lieu)
- [Docker](#docker)
- [Triển khai Netlify và Render](#trien-khai-netlify-va-render)
- [Kiểm thử và chất lượng](#kiem-thu-va-chat-luong)
- [Xử lý sự cố](#xu-ly-su-co)
- [Hướng phát triển](#huong-phat-trien)
- [Hồ sơ đồ án](#ho-so-do-an)
- [Phát triển và đóng góp](#phat-trien-va-dong-gop)

---

<a id="tong-quan"></a>

## Tổng quan

**MIRA Jewelry** là website bán trang sức kết hợp tìm kiếm theo bộ lọc và tư vấn bằng hội thoại. Khách hàng có thể mô tả nhu cầu bằng lời, điều chỉnh tiêu chí xếp hạng và xem lý do từng sản phẩm được đề xuất.

Ví dụ, khách cần mua **nhẫn bạc tặng sinh nhật dưới 1 triệu đồng**. Sau khi xem các mẫu đầu tiên, khách có thể nhắn “giảm xuống 700 nghìn” rồi chọn hai mẫu để đối chiếu. MIRA giữ lại loại trang sức, chất liệu và dịp tặng khi cập nhật ngân sách.

| Bạn muốn làm gì? | Nơi bắt đầu |
| --- | --- |
| Tìm sản phẩm theo danh mục, giá và chất liệu | [Cửa hàng](https://mira-jewelry.netlify.app/products) |
| Nhờ trợ lý gợi ý và giải thích thứ hạng | [AI Advisor](https://mira-jewelry.netlify.app/advisor) |
| Cân nhắc giữa trọng lượng và chất lượng kim cương | [DSS kim cương](https://mira-jewelry.netlify.app/diamond-dss) |
| Hẹn tư vấn trực tiếp | [Private Salon](https://mira-jewelry.netlify.app/appointments) |
| Trao đổi với nhân viên về đơn đã mua | [Hỗ trợ](https://mira-jewelry.netlify.app/support) |

<a id="gioi-thieu-do-an"></a>

## Giới thiệu đồ án

| Thông tin | Nội dung |
| --- | --- |
| Đề tài | Xây dựng hệ thống thương mại điện tử bán trang sức ứng dụng mô hình ngôn ngữ lớn và hệ hỗ trợ ra quyết định |
| Đơn vị | Khoa Công nghệ thông tin, Trường Kỹ thuật và Công nghệ |
| Sinh viên thực hiện | Trần Vũ Ngọc Huỳnh |
| MSSV · Lớp | 110123012 · DA23TTA |
| Giảng viên hướng dẫn | ThS. Nguyễn Hoàng Duy Thiện |
| Liên hệ | [110123012@st.tvu.edu.vn](mailto:110123012@st.tvu.edu.vn) |

### Mục tiêu

- Hỗ trợ trọn quy trình từ tìm trang sức, chọn kích cỡ, áp dụng ưu đãi đến đặt hàng và theo dõi thanh toán.
- Chuyển yêu cầu bằng ngôn ngữ tự nhiên thành tiêu chí tìm kiếm để khách có thể sửa từng điều kiện trong hội thoại.
- Giải thích thứ hạng qua điểm của từng tiêu chí, cho phép khách tự điều chỉnh mức ưu tiên.
- Cung cấp cho nhân viên công cụ quản lý danh mục, tồn kho, khuyến mãi, đơn hàng, lịch hẹn và hỗ trợ sau bán hàng.

<a id="chuc-nang-chinh"></a>

## Chức năng chính

### Khách hàng

| Nhóm | Chức năng |
| --- | --- |
| Tài khoản | Đăng ký, đăng nhập, liên kết Google, đặt lại mật khẩu và chỉnh sửa hồ sơ |
| Sổ địa chỉ | Thêm, sửa, xóa và đặt địa chỉ nhận hàng mặc định |
| Cửa hàng | Tìm theo tên, duyệt danh mục, lọc theo nhu cầu và xem chi tiết từng mẫu |
| Sản phẩm | Xem bộ ảnh, chọn kích cỡ, kiểm tra tồn kho và lưu vào danh sách yêu thích |
| Tư vấn | Hỏi đáp nhiều lượt, đổi ngân sách và so sánh từ 2 đến 4 sản phẩm |
| Kim cương | Chọn carat mục tiêu, điều chỉnh trọng số 4Cs và xem nhóm kết quả phù hợp nhất |
| Giỏ hàng | Cập nhật số lượng, kiểm tra giá, chọn voucher và xem tổng tiền sau ưu đãi |
| Đặt hàng | Nhập địa chỉ, chọn COD hoặc chuyển khoản bằng mã QR theo cấu hình |
| Sau mua | Tra cứu đơn, liên kết đơn khách vãng lai với tài khoản, xem lịch sử và đánh giá |
| Thành viên | Xem quyền lợi và voucher theo hạng thành viên |
| Private Salon | Chọn salon, ngày giờ, ngân sách, nhận mã hẹn và theo dõi lịch |
| Hỗ trợ | Nhắn tin với nhân viên, đính kèm đơn liên quan và xem lại hội thoại |

### Quản trị

Truy cập [khu quản trị](https://mira-jewelry.netlify.app/admin) bằng tài khoản có quyền phù hợp. API kiểm tra vai trò ở phía máy chủ.

| Phân hệ | Tác vụ |
| --- | --- |
| Tổng quan | Theo dõi chỉ số bán hàng và các thông báo cần xử lý |
| Danh mục | Tạo, đổi tên, ẩn hoặc hiện danh mục trên menu và bộ lọc |
| Kho hàng | Chỉnh thông tin sản phẩm, tải ảnh và quản lý số lượng theo kích cỡ |
| Khuyến mãi | Lập lịch giảm giá, flash sale, tạo voucher và chọn sản phẩm theo ảnh, tên, giá |
| Đơn hàng | Xem chi tiết, cập nhật trạng thái và ghi nhận hoàn tiền |
| Khách hàng | Tìm khách, xem lịch sử mua, cập nhật thông tin và quản lý thành viên |
| Lịch hẹn | Xem lịch mới, đánh dấu đã đọc và cập nhật trạng thái tiếp nhận |
| Tin nhắn | Lọc hội thoại, trả lời khách và mở đơn hàng liên quan |
| Nội dung | Quản lý banner, bài viết, đánh giá và bản tin email |
| Báo cáo | Xem phân tích bán lẻ và tra cứu nhật ký thao tác |

Xem thêm [quản trị](setup/admin.md), [khuyến mãi](setup/promotions.md) và [đặt lịch](setup/private-salon.md).

<a id="kien-truc"></a>

## Kiến trúc

### 1. Tổng thể hệ thống

```mermaid
flowchart LR
  U[Khách hàng] --> UI[React + Vite]
  A[Nhân viên] --> UI
  UI -->|/api| API[Express + TypeScript]
  API --> DB[(MongoDB)]
  API --> S[Dịch vụ tư vấn]
  S --> D[DSS trang sức và kim cương]
  S --> ML[Mô hình sở thích]
  S -. Tùy cấu hình .-> G[Gemini]
  API --> P[Thanh toán QR]
  API -.-> M[SMTP]
  API -.-> O[Google OAuth]
```

Giao diện gọi đường dẫn tương đối `/api`. Khi phát triển, Vite chuyển tiếp yêu cầu đến Express. Với Docker, Nginx đảm nhiệm bước này. Trên Netlify, quy tắc chuyển tiếp được tạo khi dựng website.

### 2. Các lớp của backend

| Thành phần | Vị trí trong `scr/server/src/` | Trách nhiệm |
| --- | --- | --- |
| Khởi động | `index.ts`, `config.ts` | Đọc cấu hình, kết nối MongoDB và mở cổng |
| Ứng dụng | `app.ts` | CORS, giới hạn yêu cầu, khai báo nhóm API và xử lý lỗi |
| Điều hướng | `routes/` | Ghép phương thức HTTP, đường dẫn và các bước kiểm tra |
| Kiểm soát truy cập | `middleware/` | Kiểm tra phiên, vai trò và trạng thái cơ sở dữ liệu |
| Xử lý yêu cầu | `controllers/` | Đọc dữ liệu đầu vào, điều phối nghiệp vụ và trả phản hồi |
| Nghiệp vụ | `services/` | Tính giá, giữ tồn, tư vấn, xếp hạng và gửi email |
| Lưu trữ | `models/` | Khai báo lược đồ và truy vấn MongoDB qua Mongoose |

Một số nhóm như danh mục xử lý trực tiếp trong tệp route. Khi lần theo một chức năng, bắt đầu từ [app.ts](scr/server/src/app.ts) và tìm tệp tương ứng trong [routes](scr/server/src/routes/).

### 3. Luồng tạo đơn hàng

```mermaid
sequenceDiagram
  actor K as Khách hàng
  participant UI as Giỏ hàng
  participant API as Express
  participant DB as MongoDB
  UI->>API: POST /api/promotions/quote
  API-->>UI: Báo giá và ưu đãi
  K->>UI: Xác nhận đặt hàng
  UI->>API: POST /api/orders
  API->>DB: Đọc lại giá, ưu đãi và tồn kho
  alt Tổng tiền đã thay đổi
    API-->>UI: 409, yêu cầu xác nhận lại
  else Tổng tiền hợp lệ
    API->>DB: Giữ tồn theo sản phẩm và kích cỡ
    alt Không đủ tồn
      API->>DB: Hoàn các dòng đã giữ
      API-->>UI: 409, thông báo hết hàng
    else Đủ hàng
      API->>DB: Lưu đơn và giá đã áp dụng
      API-->>UI: Trả thông tin đơn
    end
  end
```

- [Route đặt hàng](scr/server/src/routes/orders.ts) tiếp nhận cả khách vãng lai và người dùng đã đăng nhập.
- [Controller đơn hàng](scr/server/src/controllers/orders.controller.ts) tính lại tổng tiền. Khi client gửi `quotedTotal`, máy chủ so sánh số này với kết quả mới.
- [Dịch vụ tồn kho](scr/server/src/services/inventory.service.ts) giữ số lượng theo từng kích cỡ. Nếu một dòng thất bại, controller hoàn lại các dòng đã giữ trước đó.
- Đơn lưu thông tin giá và khuyến mãi tại thời điểm tạo để việc thay đổi chương trình sau này không làm sai lịch sử mua hàng.

### 4. Cách tính ưu đãi

[Dịch vụ khuyến mãi](scr/server/src/services/promotion.service.ts) tính riêng từng phương án từ giá gốc. Hệ thống so sánh tổng phải trả sau phí giao hàng và chọn một phương án cho đơn. Nếu cùng tổng tiền, voucher khách đã chọn được ưu tiên.

Ví dụ với giỏ hàng 2.000.000 ₫, giả sử toàn bộ sản phẩm đủ điều kiện và phí vận chuyển giống nhau.

| Phương án | Giảm | Tiền hàng sau giảm |
| --- | ---: | ---: |
| Giá gốc | 0 ₫ | 2.000.000 ₫ |
| Giảm 10% | 200.000 ₫ | 1.800.000 ₫ |
| Flash sale 15% | 300.000 ₫ | 1.700.000 ₫ |
| Voucher 250.000 ₫ | 250.000 ₫ | 1.750.000 ₫ |

Trong ví dụ này, flash sale đem lại tổng thấp nhất. Ba khoản giảm không cộng dồn. Giá thực tế còn phụ thuộc thời hạn, sản phẩm áp dụng, ngưỡng đơn và mức giảm tối đa.

### 5. Phía frontend

| Thư mục trong `scr/client/src/` | Nội dung |
| --- | --- |
| `pages/` | Các màn hình như [cửa hàng](scr/client/src/pages/Shop.tsx), tài khoản và quản trị |
| `components/` | Thành phần dùng lại, biểu mẫu và các phân hệ quản trị |
| `store/` | Trạng thái chia sẻ giữa các màn hình |
| `lib/` | Hàm tiện ích và xử lý dữ liệu |
| `controllers/`, `models/` | Logic điều phối và mô hình dữ liệu phía giao diện |

Xem [cách tổ chức mã nguồn theo MVC](setup/MVC.md).

<a id="ai-advisor-va-dss"></a>

## AI Advisor và DSS

### Từ hội thoại đến danh sách gợi ý

```mermaid
flowchart TD
  Q[Tin nhắn mới] --> C[Cập nhật tiêu chí trong phiên]
  C --> E{Đủ thông tin?}
  E -->|Chưa| H[Hỏi thêm điều kiện còn thiếu]
  H --> Q
  E -->|Đủ| F[Lọc sản phẩm còn hàng và đúng ràng buộc]
  F --> R[Chuẩn hóa tiêu chí và tính điểm]
  R --> T[Trả kết quả kèm lý do]
  T --> W[Khách điều chỉnh ưu tiên]
  W --> R
```

| Lượt | Khách hàng | Điều cần kiểm tra |
| --- | --- | --- |
| 1 | “Tôi muốn mua nhẫn bạc.” | Trợ lý nhận diện danh mục, chất liệu và hỏi thêm ngân sách nếu thiếu |
| 2 | “Dưới 1 triệu, tặng sinh nhật.” | Hệ thống áp dụng trần giá và ghi nhận dịp tặng |
| 3 | “Giảm xuống 700 nghìn.” | Ngân sách thay đổi, các điều kiện trước vẫn được giữ |
| 4 | “So sánh hai mẫu đầu.” | Có thể đối chiếu giá, thông số và lý do xếp hạng |

Dùng **Hội thoại mới** khi chuyển sang nhu cầu khác. Trang tư vấn và khung Hỏi MIRA dùng chung ngữ cảnh trong cùng tab.

### Sáu tiêu chí xếp hạng trang sức

| Tiêu chí | Trọng số gốc | Ý nghĩa |
| --- | ---: | --- |
| Loại trang sức | 25 | Phù hợp danh mục khách cần |
| Chất liệu | 20 | Phù hợp chất liệu mong muốn |
| Ngân sách | 20 | Mức phù hợp với khoảng giá hoặc trần chi tiêu |
| Phong cách | 15 | Mức khớp với phong cách khách chọn |
| Dịp sử dụng | 15 | Mức phù hợp với dịp tặng hoặc sử dụng |
| Đánh giá | 5 | Điểm đánh giá đã chuẩn hóa |

Điểm từng tiêu chí nằm trong khoảng 0–1. Dịch vụ điều chỉnh trọng số theo ngữ cảnh và chuẩn hóa tổng về 1 trước khi tính điểm.

```text
Điểm DSS = 100 × tổng (điểm tiêu chí × trọng số đã chuẩn hóa)
```

Ví dụ, nếu chất liệu có trọng số 0,20 và điểm phù hợp 0,90, tiêu chí này đóng góp 18 điểm. Khi khách kéo thanh ưu tiên, giao diện phân bổ lại phần còn lại để tổng bằng 100%. Chọn **Xếp hạng lại** để xem thứ tự mới.

### Kim cương và 4Cs

- **Carat** đo mức gần với trọng lượng mục tiêu.
- **Cut** thể hiện chất lượng giác cắt.
- **Color** và **Clarity** lần lượt phản ánh cấp màu và độ tinh khiết.
- Chọn Top 3, 5 hoặc 10 để giới hạn kết quả. Thử tăng ưu tiên giác cắt trong khi giữ nguyên ngân sách để quan sát thay đổi.

Điểm DSS biểu thị mức phù hợp với yêu cầu đã nhập. Mô hình học máy cung cấp thêm tín hiệu về sở thích. Điểm này không thể dùng để suy ra xác suất khách sẽ mua hàng.

Tham khảo [tài liệu Advisor và DSS](setup/advisor-dss.md), [mã tính trọng số](scr/server/src/services/dss.service.ts) và [dịch vụ kim cương](scr/server/src/services/diamond.service.ts).

<a id="cong-nghe"></a>

## Công nghệ

| Thành phần | Công nghệ | Vai trò |
| --- | --- | --- |
| Frontend | React 18, TypeScript, Vite 6 | Xây dựng giao diện và đóng gói tài nguyên |
| Backend | Node.js, Express 5, TypeScript | Cung cấp REST API |
| Dữ liệu | MongoDB, Mongoose 8 | Lưu tài khoản, sản phẩm, đơn hàng và lịch sử tương tác |
| Xác thực | JSON Web Token, bcryptjs, Google OAuth | Kiểm tra phiên, băm mật khẩu và đăng nhập Google |
| Tư vấn | Gemini, logic xử lý ngữ cảnh, DSS | Phân tích yêu cầu và xếp hạng có giải thích |
| Học máy | Python, Logistic Regression, QLoRA | Mô hình sở thích và thử nghiệm tinh chỉnh mô hình ngôn ngữ |
| Hạ tầng | Docker Compose, Nginx, Netlify, Render | Chạy dịch vụ, phân phối giao diện và chuyển tiếp API |

Phiên bản phụ thuộc cụ thể nằm trong [client/package.json](scr/client/package.json), [server/package.json](scr/server/package.json) và [package-lock.json](package-lock.json).

<a id="bao-mat"></a>

## Bảo mật

- **Phiên đăng nhập** — API đọc `Authorization: Bearer <token>`, xác minh JWT và đối chiếu phiên với tài khoản trong cơ sở dữ liệu.
- **Phân quyền** — Middleware `admin` cho phép `admin` và `manager`. Một số thao tác như khóa tài khoản khách yêu cầu riêng vai trò `admin`.
- **Giới hạn yêu cầu** — Express áp dụng giới hạn chung và giới hạn riêng cho đăng nhập, tra cứu đơn, tư vấn và đặt hàng.
- **Dữ liệu giao dịch** — Máy chủ kiểm tra lại giá và tồn kho. Webhook thanh toán dùng cấu hình bí mật riêng.
- **Cấu hình** — Chỉ đưa tệp mẫu vào Git. Giữ chuỗi kết nối, khóa JWT, mật khẩu SMTP và khóa dịch vụ trên máy hoặc trong biến môi trường của dịch vụ triển khai.
- **CORS** — Đặt `CLIENT_URL` theo các địa chỉ giao diện được phép gọi API. Khi đổi tên miền, kiểm tra cả cấu hình OAuth.

Mã liên quan nằm trong [middleware xác thực](scr/server/src/middleware/auth.ts) và [kiểm tra kết nối dữ liệu](scr/server/src/middleware/database.ts).

<a id="cau-truc-thu-muc"></a>

## Cấu trúc thư mục

```text
MIRA-Jewelry/
├── scr/
│   ├── client/
│   │   ├── public/              Ảnh và tài nguyên tĩnh
│   │   └── src/
│   │       ├── pages/           Màn hình khách hàng và quản trị
│   │       ├── components/      Thành phần giao diện
│   │       ├── store/           Trạng thái dùng chung
│   │       └── lib/             Hàm tiện ích
│   ├── server/
│   │   ├── .env.example         Mẫu cấu hình API
│   │   └── src/
│   │       ├── app.ts           Khai báo middleware và API
│   │       ├── index.ts         Khởi động dịch vụ
│   │       ├── routes/          Định tuyến
│   │       ├── controllers/     Điều phối yêu cầu
│   │       ├── services/        Xử lý nghiệp vụ
│   │       ├── models/          Lược đồ Mongoose
│   │       ├── middleware/      Xác thực, giới hạn và kiểm tra DB
│   │       └── scripts/         Nạp dữ liệu mẫu
│   ├── ml/                      Dữ liệu, huấn luyện và kết quả
│   └── test-data/               Kiểm thử tự động
├── setup/
│   ├── scripts/                 Chạy ứng dụng và tạo cấu hình triển khai
│   └── demo-data/               Tài liệu dữ liệu mẫu
├── docker/                      Dockerfile, Compose và Nginx
├── netlify/                     Các hàm Netlify
├── progress-report/             Báo cáo từng tuần
├── thesis/                      Thuyết minh và tài liệu bảo vệ
├── soft/                        Thông tin phần mềm hỗ trợ
├── netlify.toml                 Cấu hình dựng giao diện
└── package.json                 npm workspaces và lệnh dùng chung
```

<a id="bat-dau-nhanh"></a>

## Bắt đầu nhanh

### Yêu cầu hệ thống

- Git, Node.js 24 và npm. Netlify cũng được cấu hình dùng Node.js 24.
- MongoDB cục bộ hoặc MongoDB Atlas nếu chạy trực tiếp bằng Node.js.
- Nếu muốn dùng MongoDB trong container, xem [hướng dẫn Docker](#docker).

### 1. Lấy mã nguồn và cài thư viện

```bash
git clone https://github.com/Hynniee/cn-da23tta-tranvungochuynh-jewelleryshop.git
cd cn-da23tta-tranvungochuynh-jewelleryshop
npm ci
```

Chạy lệnh từ thư mục chứa `package.json` gốc. npm cài thư viện cho cả hai workspace trong một lần.

### 2. Tạo cấu hình máy chủ

Trên PowerShell, giữ nguyên `.env` nếu đã có.

```powershell
if (!(Test-Path scr/server/.env)) {
    Copy-Item scr/server/.env.example scr/server/.env
}
```

Trên Bash, macOS hoặc Linux.

```bash
cp -n scr/server/.env.example scr/server/.env
```

Mở `scr/server/.env`, đặt `MONGO_URI` và thay `JWT_SECRET` bằng giá trị riêng. Với MongoDB chạy trên máy, có thể dùng cấu hình sau cho môi trường thử nghiệm.

```dotenv
MONGO_URI=mongodb://127.0.0.1:27017/mira_demo
CLIENT_URL=http://localhost:5173
```

### 3. Kiểm tra kết nối và chạy ứng dụng

```bash
npm run db:check
npm run dev
```

| Dịch vụ | Địa chỉ mặc định |
| --- | --- |
| Website | [http://localhost:5173](http://localhost:5173) |
| Danh mục | [http://localhost:5173/products](http://localhost:5173/products) |
| API | [http://localhost:5001/api/health](http://localhost:5001/api/health) |

Nếu cổng bận, [script khởi động](setup/scripts/dev-full.mjs) tìm cổng trống. Ưu tiên địa chỉ in trong terminal.

### 4. Nạp dữ liệu thử nghiệm

Lệnh khởi động không tự thêm sản phẩm. Với cơ sở dữ liệu thử nghiệm trống, kiểm tra lại tên database trong `MONGO_URI` rồi mở terminal thứ hai tại thư mục gốc.

```bash
npm run catalog:import
```

Tải lại trang sản phẩm. Có thể thử tìm một mẫu nhẫn, chọn kích cỡ còn hàng, thêm vào giỏ và kiểm tra báo giá. Chỉ tạo đơn thử trên môi trường dành cho kiểm thử.

<a id="bien-moi-truong"></a>

## Biến môi trường

Dùng [scr/server/.env.example](scr/server/.env.example) làm mẫu. Các tính năng tích hợp cần thông tin riêng của từng nhà cung cấp.

| Biến | Mục đích |
| --- | --- |
| `MONGO_URI` | Chuỗi kết nối có tên database |
| `JWT_SECRET` | Khóa ký và kiểm tra token của ứng dụng |
| `PORT`, `WEB_PORT` | Chọn cổng API và Vite khi khởi chạy |
| `CLIENT_URL` | Danh sách địa chỉ giao diện, ngăn cách bằng dấu phẩy |
| `MONGO_DNS_SERVERS`, `MONGO_READ_PREFERENCE` | Tùy chỉnh DNS và cách đọc dữ liệu MongoDB |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Đăng nhập và liên kết Google |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Cấu hình mô hình dùng cho tư vấn |
| `BANK_NAME`, `BANK_BIN` | Tên và mã ngân hàng nhận tiền |
| `BANK_ACCOUNT_NO`, `BANK_ACCOUNT_NAME`, `QR_TEMPLATE` | Thông tin người nhận và mẫu QR |
| `PAYMENT_WEBHOOK_SECRET` | Kiểm tra thông báo thanh toán |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | Máy chủ và phương thức kết nối email |
| `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Tài khoản gửi thư và địa chỉ người gửi |
| `ENABLE_NEWSLETTER`, `NEWSLETTER_PUBLIC_URL` | Bật bản tin và thiết lập địa chỉ công khai |
| `PRODUCT_UPLOAD_DIR` | Thay đổi thư mục lưu ảnh sản phẩm trên máy chủ |
| `RENDER_API_URL` | Đặt trong môi trường build Netlify để tạo quy tắc chuyển tiếp API |

<a id="scripts-thuong-dung"></a>

## Scripts thường dùng

| Lệnh tại thư mục gốc | Tác dụng |
| --- | --- |
| `npm ci` | Cài phiên bản phụ thuộc theo lockfile |
| `npm run dev` | Khởi chạy API và giao diện |
| `npm run dev:full` | Gọi cùng script với `npm run dev` |
| `npm run db:check` | Kiểm tra kết nối MongoDB |
| `npm run catalog:import` | Nạp danh mục mẫu vào database đang cấu hình |
| `npm run build` | Biên dịch server trước rồi dựng client |
| `npm --workspace scr/client run build` | Chỉ dựng giao diện trong `scr/client/dist` |
| `npm --workspace scr/server run build` | Biên dịch TypeScript của API |
| `npm --workspace scr/server run start` | Chạy API đã biên dịch |
| `npm run format:check` | Kiểm tra định dạng bằng Prettier |
| `npm test` | Chạy bộ kiểm thử tổng hợp |

<a id="tai-lieu-api"></a>

## Tài liệu API

URL gốc khi chạy bằng Node.js là `http://localhost:5001/api`. Các bảng dưới đây ghi đầy đủ tiền tố `/api`. Thay `:id`, `:slug` hoặc `:code` bằng giá trị thực tế.

| Ký hiệu | Điều kiện |
| --- | --- |
| Công khai | Route không yêu cầu đăng nhập. Một số thao tác vẫn cần mã đơn, mã hẹn hoặc thông tin xác minh |
| Tùy chọn | Nhận thêm thông tin tài khoản nếu có phiên hợp lệ |
| Tài khoản | Cần token của người dùng hợp lệ |
| Quản trị | Cần quyền `admin` hoặc `manager` |
| Admin | Chỉ tài khoản `admin` |
| Webhook | Dành cho dịch vụ thông báo thanh toán |

### Trạng thái hệ thống

```bash
curl http://localhost:5001/api/health
```

Phản hồi khi Express đã kết nối MongoDB.

```json
{
  "ok": true,
  "name": "MIRA API",
  "database": "mongodb"
}
```

Nếu `database` là `disconnected`, tiến trình API vẫn có thể trả lời yêu cầu kiểm tra. Các chức năng cần cơ sở dữ liệu có thể trả `503`.

### Xác thực và tài khoản

| Phương thức | Đường dẫn | Quyền | Chức năng |
| --- | --- | --- | --- |
| `POST` | `/api/auth/google/start` | Công khai | Bắt đầu đăng nhập Google |
| `POST` | `/api/auth/google/exchange` | Công khai | Đổi mã xác thực Google |
| `POST` | `/api/auth/google/link` | Công khai | Liên kết tài khoản Google |
| `POST` | `/api/auth/forgot-password` | Công khai | Yêu cầu khôi phục mật khẩu |
| `POST` | `/api/auth/reset-password` | Công khai | Đặt lại mật khẩu |
| `PATCH` | `/api/auth/me/password` | Tài khoản | Đổi mật khẩu |
| `GET` | `/api/auth/me/favorites` | Tài khoản | Danh sách yêu thích |
| `PUT` | `/api/auth/me/favorites/:id` | Tài khoản | Thêm sản phẩm yêu thích |
| `DELETE` | `/api/auth/me/favorites/:id` | Tài khoản | Bỏ yêu thích |
| `POST` | `/api/auth/register` | Công khai | Đăng ký |
| `POST` | `/api/auth/login` | Công khai | Đăng nhập |
| `GET` | `/api/auth/me/membership` | Tài khoản | Xem hạng thành viên |
| `GET` | `/api/auth/me` | Tài khoản | Đọc hồ sơ |
| `GET` | `/api/auth/me/reviews` | Tài khoản | Xem đánh giá đã viết |
| `PATCH` | `/api/auth/me` | Tài khoản | Cập nhật hồ sơ |
| `GET` | `/api/auth/me/addresses` | Tài khoản | Lấy sổ địa chỉ |
| `POST` | `/api/auth/me/addresses` | Tài khoản | Thêm địa chỉ |
| `PATCH` | `/api/auth/me/addresses/:id/default` | Tài khoản | Đặt địa chỉ mặc định |
| `PATCH` | `/api/auth/me/addresses/:id` | Tài khoản | Sửa địa chỉ |
| `DELETE` | `/api/auth/me/addresses/:id` | Tài khoản | Xóa địa chỉ |

### Danh mục, sản phẩm và đánh giá

| Phương thức | Đường dẫn | Quyền | Chức năng |
| --- | --- | --- | --- |
| `GET` | `/api/categories` | Công khai | Liệt kê danh mục |
| `POST` | `/api/categories` | Quản trị | Tạo danh mục |
| `PATCH` | `/api/categories/:key` | Quản trị | Đổi tên hoặc ẩn hiện |
| `DELETE` | `/api/categories/:key` | Quản trị | Xóa danh mục hợp lệ |
| `GET` | `/api/products` | Công khai | Tìm và lọc sản phẩm |
| `GET` | `/api/products/home-highlights` | Công khai | Sản phẩm nổi bật trang chủ |
| `GET` | `/api/products/admin/all` | Quản trị | Danh sách quản trị |
| `POST` | `/api/products/admin/feature-all` | Quản trị | Cập nhật cờ nổi bật hàng loạt |
| `POST` | `/api/products/write-status` | Quản trị | Kiểm tra khả năng ghi |
| `GET` | `/api/products/:slug` | Công khai | Chi tiết theo slug |
| `POST` | `/api/products` | Quản trị | Tạo sản phẩm |
| `PUT` | `/api/products/:id` | Quản trị | Cập nhật sản phẩm |
| `DELETE` | `/api/products/:id` | Quản trị | Xóa sản phẩm |
| `GET` | `/api/products/:slug/reviews` | Tùy chọn | Xem đánh giá |
| `POST` | `/api/products/:slug/reviews` | Tài khoản | Gửi đánh giá |

### Hội thoại, sở thích và kim cương

| Phương thức | Đường dẫn | Quyền | Chức năng |
| --- | --- | --- | --- |
| `POST` | `/api/assistant` | Tùy chọn | Gửi tin nhắn cho Hỏi MIRA |
| `POST` | `/api/advisor` | Tài khoản | Yêu cầu tư vấn theo tài khoản |
| `POST` | `/api/behaviors` | Tùy chọn | Ghi nhận tương tác |
| `GET` | `/api/behaviors/preference` | Tài khoản | Đọc hồ sơ sở thích |
| `GET` | `/api/recommendations/ml-status` | Công khai | Trạng thái mô hình |
| `GET` | `/api/recommendations/public` | Công khai | Gợi ý công khai |
| `GET` | `/api/recommendations` | Tài khoản | Gợi ý cá nhân |
| `POST` | `/api/recommendations/:id/feedback` | Tài khoản | Phản hồi về gợi ý |
| `GET` | `/api/diamonds` | Công khai | Danh sách kim cương |
| `POST` | `/api/diamonds/rank` | Công khai | Xếp hạng theo 4Cs |
| `GET` | `/api/diamonds/:id` | Công khai | Xem thông số một viên |

### Khuyến mãi

| Phương thức | Đường dẫn | Quyền | Chức năng |
| --- | --- | --- | --- |
| `GET` | `/api/promotions/available` | Tùy chọn | Xem ưu đãi hiện có |
| `POST` | `/api/promotions/quote` | Tùy chọn | Tính báo giá giỏ hàng |
| `GET` | `/api/promotions` | Quản trị | Danh sách chương trình |
| `POST` | `/api/promotions` | Quản trị | Tạo chương trình |
| `PUT` | `/api/promotions/:id` | Quản trị | Sửa chương trình |
| `PATCH` | `/api/promotions/:id/active` | Quản trị | Bật hoặc tắt chương trình |

### Đơn hàng và địa chỉ giao nhận

| Phương thức | Đường dẫn | Quyền | Chức năng |
| --- | --- | --- | --- |
| `GET` | `/api/locations/provinces` | Công khai | Danh sách tỉnh, thành |
| `GET` | `/api/locations/provinces/:code/wards` | Công khai | Danh sách phường, xã |
| `POST` | `/api/orders/lookup` | Tùy chọn | Tra cứu đơn |
| `POST` | `/api/orders` | Tùy chọn | Tạo đơn |
| `POST` | `/api/orders/claim` | Tài khoản | Liên kết đơn với tài khoản |
| `GET` | `/api/orders/mine` | Tài khoản | Đơn của tôi |
| `GET` | `/api/orders` | Quản trị | Danh sách đơn quản trị |
| `GET` | `/api/orders/:id` | Tài khoản | Chi tiết đơn |
| `PATCH` | `/api/orders/:id/refund` | Quản trị | Ghi nhận hoàn tiền |
| `PATCH` | `/api/orders/:id/status` | Quản trị | Cập nhật trạng thái |
| `PATCH` | `/api/orders/:id/cancel` | Tài khoản | Yêu cầu hủy đơn |

### Thanh toán

| Phương thức | Đường dẫn | Quyền | Chức năng |
| --- | --- | --- | --- |
| `GET` | `/api/payments/options` | Công khai | Phương thức thanh toán khả dụng |
| `POST` | `/api/payments/create/:orderId` | Tùy chọn | Tạo thanh toán cho đơn |
| `GET` | `/api/payments/order/:orderId` | Tài khoản | Tra cứu thanh toán của đơn |
| `POST` | `/api/payments/webhook` | Webhook | Nhận thông báo giao dịch |

### Lịch tư vấn

| Phương thức | Đường dẫn | Quyền | Chức năng |
| --- | --- | --- | --- |
| `POST` | `/api/appointments` | Tùy chọn | Tạo lịch hẹn |
| `GET` | `/api/appointments/mine` | Tài khoản | Lịch hẹn của tôi |
| `PATCH` | `/api/appointments/mine/:code` | Tài khoản | Đổi lịch |
| `DELETE` | `/api/appointments/mine/:code` | Tài khoản | Hủy lịch |
| `GET` | `/api/appointments/:code` | Công khai | Tra cứu theo mã |
| `POST` | `/api/appointments/:code/email` | Công khai | Gửi lại thư xác nhận |

### Hỗ trợ khách hàng

| Phương thức | Đường dẫn | Quyền | Chức năng |
| --- | --- | --- | --- |
| `GET` | `/api/support/mine` | Tài khoản | Hội thoại của tôi |
| `POST` | `/api/support/mine/messages` | Tài khoản | Gửi tin nhắn |
| `POST` | `/api/support/mine/read` | Tài khoản | Đánh dấu đã đọc |
| `GET` | `/api/support/admin/unread` | Quản trị | Số tin chưa đọc |
| `GET` | `/api/support/admin` | Quản trị | Danh sách hội thoại |
| `GET` | `/api/support/admin/:id` | Quản trị | Chi tiết hội thoại |
| `POST` | `/api/support/admin/:id/messages` | Quản trị | Nhân viên trả lời |
| `PATCH` | `/api/support/admin/:id/unread` | Quản trị | Cập nhật dấu chưa đọc |
| `POST` | `/api/support/admin/:id/read` | Quản trị | Đánh dấu đã đọc |
| `PATCH` | `/api/support/admin/:id` | Quản trị | Đổi trạng thái hội thoại |

### Khách hàng và thông báo quản trị

| Phương thức | Đường dẫn | Quyền | Chức năng |
| --- | --- | --- | --- |
| `GET` | `/api/customers` | Quản trị | Tìm kiếm khách hàng |
| `GET` | `/api/customers/membership` | Quản trị | Xem chương trình thành viên |
| `PUT` | `/api/customers/membership` | Quản trị | Cập nhật chương trình |
| `GET` | `/api/customers/:id` | Quản trị | Xem hồ sơ khách |
| `PATCH` | `/api/customers/:id/lock` | Admin | Khóa hoặc mở khóa |
| `PATCH` | `/api/customers/:id` | Quản trị | Cập nhật thông tin khách |
| `GET` | `/api/admin/notifications` | Quản trị | Tổng hợp thông báo |
| `POST` | `/api/admin/notifications/customers/read` | Quản trị | Đánh dấu tin khách hàng đã đọc |
| `GET` | `/api/admin/notifications/appointments` | Quản trị | Danh sách lịch hẹn |
| `POST` | `/api/admin/notifications/appointments/read-page` | Quản trị | Đánh dấu cả trang lịch |
| `POST` | `/api/admin/notifications/appointments/read` | Quản trị | Đánh dấu lịch đã đọc |
| `PATCH` | `/api/admin/notifications/appointments/:code` | Quản trị | Cập nhật lịch hẹn |

### Nội dung, hình ảnh và bản tin

| Phương thức | Đường dẫn | Quyền | Chức năng |
| --- | --- | --- | --- |
| `GET` | `/api/editorial/blog` | Công khai | Xem bài viết công khai |
| `GET` | `/api/editorial/banner` | Công khai | Đọc banner |
| `PUT` | `/api/editorial/banner` | Quản trị | Cập nhật banner |
| `GET` | `/api/editorial/posts` | Quản trị | Danh sách bài quản trị |
| `PATCH` | `/api/editorial/posts/:id/visibility` | Quản trị | Đổi trạng thái hiển thị |
| `POST` | `/api/editorial/posts` | Quản trị | Đăng bài |
| `GET` | `/api/editorial/reviews` | Quản trị | Danh sách đánh giá |
| `PATCH` | `/api/editorial/reviews/:id` | Quản trị | Kiểm duyệt đánh giá |
| `POST` | `/api/uploads/products` | Quản trị | Tải ảnh sản phẩm lên |
| `POST` | `/api/uploads/covers` | Quản trị | Tải ảnh bìa lên |
| `GET` | `/api/uploads/covers/:id` | Công khai | Đọc ảnh bìa |
| `POST` | `/api/newsletter/subscribe` | Công khai | Đăng ký nhận tin |
| `POST` | `/api/newsletter/unsubscribe` | Công khai | Hủy đăng ký |
| `GET` | `/api/newsletter/admin` | Quản trị | Danh sách quản trị bản tin |
| `POST` | `/api/newsletter/admin/campaigns` | Quản trị | Tạo chiến dịch |
| `POST` | `/api/newsletter/admin/campaigns/:id/resume` | Quản trị | Tiếp tục chiến dịch |

### Báo cáo và nhật ký

| Phương thức | Đường dẫn | Quyền | Chức năng |
| --- | --- | --- | --- |
| `GET` | `/api/analytics` | Quản trị | Xem thống kê tổng quan |
| `GET` | `/api/analytics/retail` | Quản trị | Phân tích bán lẻ |
| `GET` | `/api/audit` | Quản trị | Tra cứu lịch sử thao tác |

### Mã phản hồi thường gặp

| HTTP | Ý nghĩa và cách xử lý |
| --- | --- |
| `400` | Kiểm tra trường bắt buộc, kiểu dữ liệu và định dạng đầu vào |
| `401` | Đăng nhập lại để có phiên hợp lệ |
| `403` | Kiểm tra quyền của tài khoản đang dùng |
| `404` | Kiểm tra mã tài nguyên, slug hoặc đường dẫn |
| `409` | Đọc thông báo xung đột, tải lại tồn kho hoặc xác nhận lại báo giá |
| `429` | Giảm tần suất gửi yêu cầu và thử lại sau |
| `503` | Kiểm tra kết nối và khả năng ghi của MongoDB |

<a id="mo-hinh-du-lieu"></a>

## Mô hình dữ liệu

Các thực thể chính nằm trong [scr/server/src/models](scr/server/src/models/). Sơ đồ dưới đây tóm tắt các quan hệ nghiệp vụ. Một số dữ liệu như dòng hàng được lưu trực tiếp trong đơn.

```mermaid
erDiagram
    CATEGORY ||--o{ PRODUCT : groups
    USER o|--o{ ORDER : places
    ORDER ||--|{ ORDER_ITEM : contains
    PRODUCT ||--o{ ORDER_ITEM : appears_in
    ORDER ||--o{ PAYMENT : records
    USER ||--o{ REVIEW : writes
    PRODUCT ||--o{ REVIEW : receives
    USER ||--o{ BEHAVIOR : generates
    USER ||--o| USER_PREFERENCE : has
    USER o|--o{ APPOINTMENT : books
    USER ||--o{ SUPPORT_CONVERSATION : opens
    SUPPORT_CONVERSATION ||--o{ SUPPORT_MESSAGE : contains
```

| Nghiệp vụ | Model liên quan |
| --- | --- |
| Tài khoản và hành vi | `User`, `Behavior`, `UserPreference` |
| Danh mục | `Category`, `Product`, `Diamond`, `Review` |
| Giao dịch | `Order`, `Payment`, `Promotion` |
| Tư vấn | `AdvisorSession`, `AIConversation`, `RecommendationLog` |
| Chăm sóc khách hàng | `Appointment`, `SupportConversation`, `SupportMessage`, `Newsletter` |
| Nhật ký quản trị | `AuditLog` |

Khi cần tái lập dữ liệu thử nghiệm, dùng một database riêng và [script nạp danh mục](scr/server/src/scripts/seed-catalog.ts). Sao lưu dữ liệu đang sử dụng trước khi thay đổi hàng loạt. Tách bản sao MongoDB và thư mục ảnh sản phẩm vì ảnh tải lên có thể nằm ngoài database.

<a id="docker"></a>

## Docker

### Chạy cả website, API và MongoDB

Từ thư mục gốc, chạy Docker Compose với hai tệp cấu hình. Tệp thứ hai bổ sung MongoDB 7 và ghi đè chuỗi kết nối của dịch vụ `server` trong container.

```bash
docker compose -f docker/docker-compose.yml -f docker/docker-compose.local.yml up --build -d
docker compose -f docker/docker-compose.yml -f docker/docker-compose.local.yml ps
```

Khi MongoDB và API đã sẵn sàng, nạp dữ liệu mẫu nếu cần.

```bash
docker compose -f docker/docker-compose.yml -f docker/docker-compose.local.yml exec server npm run seed:catalog
```

| Dịch vụ | Địa chỉ hoặc nơi lưu |
| --- | --- |
| `web` | [http://localhost:8080](http://localhost:8080) |
| `server` | [http://localhost:5000/api/health](http://localhost:5000/api/health) |
| `mongo` | `mongodb://mongo:27017/mira_jewelry` bên trong mạng Compose |
| Dữ liệu MongoDB | Volume `mongo_data` |
| Ảnh sản phẩm | Volume `product_uploads` |

### Xem log và dừng dịch vụ

```bash
docker compose -f docker/docker-compose.yml -f docker/docker-compose.local.yml logs --tail=80 server
docker compose -f docker/docker-compose.yml -f docker/docker-compose.local.yml down
```

Lệnh `down` trên giữ lại các volume. Dùng cùng bộ tệp Compose khi khởi động và khi dừng.

### Dùng MongoDB có sẵn

Cấu hình `MONGO_URI` trong `scr/server/.env` rồi chạy riêng tệp Compose chính.

```bash
docker compose -f docker/docker-compose.yml up --build -d
```

Nếu MongoDB chạy trên máy chủ Docker Desktop, kiểm tra địa chỉ `host.docker.internal`. Trong container, `localhost` trỏ về chính container đó.

<a id="trien-khai-netlify-va-render"></a>

## Triển khai Netlify và Render

**Website đã triển khai** · [https://mira-jewelry.netlify.app](https://mira-jewelry.netlify.app)

```mermaid
flowchart LR
  B[Trình duyệt] --> N[Netlify]
  N -->|Trang và tài nguyên| V[React SPA]
  N -->|/api/*| R[Express trên Render]
  R --> M[(MongoDB)]
```

### Backend trên Render

1. Chọn thư mục gốc repository làm thư mục làm việc.
2. Cấu hình lệnh build `npm ci && npm --workspace scr/server run build`.
3. Dùng lệnh khởi động `npm --workspace scr/server run start`.
4. Đặt `MONGO_URI`, `JWT_SECRET` và `CLIENT_URL=https://mira-jewelry.netlify.app`. Thêm biến dịch vụ tương ứng cho OAuth, email, Gemini và thanh toán nếu sử dụng.
5. Kiểm tra `/api/health` trên dịch vụ API trước khi nối với giao diện.

### Frontend trên Netlify

| Thiết lập | Giá trị |
| --- | --- |
| Cấu hình | [netlify.toml](netlify.toml) |
| Node.js | `24` |
| Build command | `npm --workspace scr/client run build && node setup/scripts/netlify-redirects.mjs` |
| Publish directory | `scr/client/dist` |
| Biến môi trường | `RENDER_API_URL`, ví dụ `https://ten-dich-vu.onrender.com` |

[Script tạo chuyển hướng](setup/scripts/netlify-redirects.mjs) yêu cầu địa chỉ HTTPS gốc của dịch vụ Render. Không thêm `/api`, cổng tùy chỉnh hoặc tham số truy vấn. Script tạo tệp `_redirects` trong thư mục build.

- Yêu cầu `/api/*` được chuyển tiếp tới backend, giữ nguyên phần đường dẫn phía sau.
- Các đường dẫn giao diện còn lại được trả về `index.html` để mở trực tiếp hoặc tải lại trang con.

### Kiểm tra sau triển khai

- Mở [API health](https://mira-jewelry.netlify.app/api/health) và xem trường `database`.
- Tải lại [trang sản phẩm](https://mira-jewelry.netlify.app/products) để kiểm tra định tuyến và dữ liệu.
- Mở trang tư vấn, thử đổi ngân sách và kiểm tra liên kết đến sản phẩm được gợi ý.
- Kiểm tra ảnh sau khi khởi động lại dịch vụ nếu backend sử dụng bộ nhớ đĩa cục bộ.

<a id="kiem-thu-va-chat-luong"></a>

## Kiểm thử và chất lượng

### Chạy các bộ kiểm thử

```bash
npm run build
npm run test:cart
npm run test:decision-support
npm test
```

Các bài tích hợp có thể cần MongoDB tạm, Chrome hoặc Edge và kết nối mạng ở lần tải đầu. Với các bài kiểm thử giao diện, khởi chạy website trong terminal riêng theo yêu cầu của từng bộ.

| Lệnh | Phạm vi kiểm tra |
| --- | --- |
| `npm run test:cart` | Số lượng, biến thể, tồn kho và phí vận chuyển |
| `npm run test:inventory` | Quản lý tồn kho theo biến thể |
| `npm run test:sizes` | Kích cỡ sản phẩm |
| `npm run test:promotions` | Voucher, flash sale, báo giá và tạo đơn |
| `npm run test:decision-support` | Tạo ứng viên, trọng số, thứ hạng và 4Cs |
| `npm run test:advisor-reset` | Khởi tạo lại hội thoại tư vấn |
| `npm run test:appointments` | Đặt lịch, xác nhận và email giả lập |
| `npm run test:admin-notifications` | Thông báo và thay đổi trạng thái quản trị |
| `npm run test:support` | Tin nhắn hỗ trợ và phân quyền |
| `npm run test:uploads` | Tải ảnh và biểu mẫu quản trị |
| `npm run test:db-errors` | Xử lý lỗi kết nối dữ liệu |
| `npm run test:ui` | Tìm kiếm, menu di động, đăng nhập và trạng thái lỗi |
| `npm run test:layout` | Bố cục ở các kích thước màn hình |
| `npm run test:checkout-ui` | Thanh toán QR mô phỏng trên nhiều độ rộng |
| `npm run test:account-checkout` | Sổ địa chỉ, đặt hàng và xác nhận đơn |

Mã kiểm thử ở [scr/test-data](scr/test-data/). Các bài có chụp ảnh hoặc xuất tổng hợp ghi kết quả trong `scr/test-data/results/`. Kiểm tra báo cáo của lần chạy gần nhất trước khi kết luận một chức năng đã đạt.

### Đánh giá mô hình ngôn ngữ

Thử nghiệm QLoRA ngày 29/11/2026 sử dụng **Qwen/Qwen2.5-3B-Instruct** trên Tesla T4. Bộ dữ liệu tổng hợp gồm 360 mẫu huấn luyện, 45 mẫu xác thực và 45 mẫu kiểm tra.

| Chỉ số | Giá trị |
| --- | ---: |
| Test loss trước tinh chỉnh | 2,7213 |
| Test loss sau tinh chỉnh | 1,6025 |
| Test perplexity sau tinh chỉnh | 4,9656 |
| Validation loss cuối epoch | 1,8082 |

[Báo cáo lần chạy](scr/ml/qlora/training_results/2026-11-29-t4/REPORT.md) ghi nhận gradient norm vô hạn ở bước 20. Các số trên mô tả thử nghiệm với dữ liệu tổng hợp. Để đánh giá tư vấn thực tế, cần chấm thêm câu trả lời và kiểm tra mức phù hợp của sản phẩm.

### Kịch bản nghiệm thu gợi ý

| Tình huống | Kết quả mong đợi |
| --- | --- |
| Đổi trần giá trong hội thoại | Giữ danh mục và chất liệu, cập nhật danh sách theo ngân sách mới |
| Chỉnh một trọng số DSS | Tổng các trọng số bằng 100%, có thể giải thích thay đổi thứ hạng |
| Chọn hai kích cỡ của cùng mẫu | Tồn kho được kiểm tra riêng cho từng kích cỡ |
| Khuyến mãi hết hạn trước lúc đặt | Nếu tổng tiền thay đổi, người mua được yêu cầu xác nhận lại |
| Chọn sản phẩm hết hàng trong đơn nhiều dòng | Các dòng đã giữ trước đó được hoàn tồn |
| Gửi lại cùng một thông báo thanh toán | Không ghi nhận giao dịch hai lần |

<a id="xu-ly-su-co"></a>

## Xử lý sự cố

| Hiện tượng | Cách kiểm tra |
| --- | --- |
| API trả `ok: true` nhưng cửa hàng không tải được dữ liệu | Xem trường `database`, chạy `npm run db:check` và kiểm tra chuỗi kết nối |
| Trang danh mục trống | Xác nhận đúng tên database, kiểm tra dữ liệu mẫu và xóa bộ lọc đang áp dụng |
| Cổng 5173 hoặc 5001 không phản hồi | Đọc địa chỉ thực tế trong terminal khởi động |
| Gọi API qua Netlify nhận HTML | Kiểm tra `RENDER_API_URL` và thứ tự hai quy tắc trong `dist/_redirects` |
| Đăng nhập Google thất bại sau khi đổi tên miền | Đối chiếu redirect URI và tên miền được phép với cấu hình OAuth |
| Đã có mã lịch hẹn nhưng chưa nhận thư | Kiểm tra trạng thái gửi trên trang xác nhận, cấu hình SMTP và thư rác |
| Không thấy ảnh sau khi tạo lại container | Kiểm tra volume `product_uploads` và thư mục lưu ảnh của server |
| Không thể xóa danh mục | Kiểm tra danh mục hệ thống và các sản phẩm còn tham chiếu đến danh mục đó |

<a id="huong-phat-trien"></a>

## Hướng phát triển

Các hạng mục dưới đây là đề xuất cho những lần đánh giá tiếp theo.

- [ ] Gán nhãn thêm tình huống mua quà theo ngân sách, chất liệu, phong cách và dịp tặng.
- [ ] Đo độ chính xác nhận diện ý định, Precision@5, Recall@5, Hit Rate@5 và độ trễ theo từng nhóm yêu cầu.
- [ ] So sánh thứ hạng khi dùng trọng số tự động và khi khách tự đặt trọng số.
- [ ] Kiểm tra đồng thời nhiều đơn mua kích cỡ cuối cùng trong kho.
- [ ] Mở rộng kiểm thử giao diện quản trị trên điện thoại và máy tính bảng.

<a id="ho-so-do-an"></a>

## Hồ sơ đồ án

| Tuần | Báo cáo tiến độ |
| --- | --- |
| 01 | [BCTD T1.docx](progress-report/week-01/BCTD%20T1.docx) |
| 02 | [BCTD T2.docx](progress-report/week-02/BCTD%20T2.docx) |
| 03 | [BCTD T3.docx](progress-report/week-03/BCTD%20T3.docx) |
| 04 | [BCTD T4.docx](progress-report/week-04/BCTD%20T4.docx) |

- [Thuyết minh đồ án](thesis/doc/) · [Tư liệu trình bày](thesis/abs/) · [Tài liệu tham khảo](thesis/refs/)
- [Nhật ký kiểm chứng](progress-report/validation-2026-10-21.md) · [Dữ liệu QLoRA](scr/ml/qlora/dataset/DATASET_CARD.md)

<a id="phat-trien-va-dong-gop"></a>

## Phát triển và đóng góp

1. Tạo nhánh riêng cho tính năng hoặc lỗi cần sửa.
2. Khi thay đổi API, cập nhật đồng thời route, phần gọi API ở client và bảng tài liệu tương ứng.
3. Thêm ca kiểm thử mô tả hành vi mong đợi, nhất là khi thay đổi cách tính giá, giữ tồn hoặc xếp hạng.
4. Chạy `npm run format:check`, `npm run build` và bộ kiểm thử liên quan.
5. Khi gửi thay đổi giao diện, kèm ảnh trước và sau ở kích thước màn hình bị ảnh hưởng. Loại thông tin cá nhân và khóa dịch vụ khỏi ảnh, log và dữ liệu thử.

---

<div align="center">

**[MIRA Jewelry](https://mira-jewelry.netlify.app)** · [Mã nguồn](https://github.com/Hynniee/cn-da23tta-tranvungochuynh-jewelleryshop) · [Liên hệ](mailto:110123012@st.tvu.edu.vn)

</div>
