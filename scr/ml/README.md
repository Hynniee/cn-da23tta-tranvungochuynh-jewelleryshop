# Machine Learning cho MIRA Jewelry

Bộ fine-tuning **chatbot tiếng Việt trên Colab bằng QLoRA** nằm ở [qlora/README.md](qlora/README.md), gồm dataset và notebook tải lên Colab. Bộ này độc lập với Logistic Regression bên dưới và chưa thay Gemini trong website.

Mô hình **Logistic Regression tự huấn luyện bằng Python chuẩn** (không cần thư viện ngoài). Đầu vào: 5 đặc trưng trong khoảng 0–1 và nhãn `label` (1 = có tương tác tích cực; 0 = không tương tác). Dữ liệu phải có **cả mẫu dương và âm**, ưu tiên log thực tế và cách lấy mẫu âm có giải thích.

## Huấn luyện

Tạo `scr/ml/interactions.csv` với header:

```csv
categoryMatch,materialMatch,styleMatch,priceFit,rating,label
```

Từ `scr/ml` chạy:

```bash
python train.py --data interactions.csv
```

Kết quả `scr/server/src/ml/model.json` được Express đọc để suy luận. Chưa có mô hình thì hệ thống **chỉ dùng DSS**, không giả vờ có ML.

## API

- `GET /api/recommendations/ml-status`: trạng thái mô hình
- `GET /api/recommendations/public?category=Nhẫn&budgetMax=30000000&limit=3`: xem Top 3 từ MongoDB đã cấu hình
- `GET /api/recommendations`: cá nhân hóa người đăng nhập, cần MongoDB để lưu lịch sử

DSS theo ngữ cảnh quyết định điểm và thứ hạng; `mlScore` là tín hiệu tham khảo, không trộn vào điểm DSS. Cách này giữ đóng góp từng tiêu chí có thể kiểm tra và cho phép người dùng điều chỉnh trọng số. Xem [AI Advisor và DSS](../../setup/advisor-dss.md). Dữ liệu thật cần chia theo thời gian hoặc người dùng để tránh rò rỉ; chưa có kết quả Precision@K/Recall@K trên hành vi khách hàng thật.

## Bộ dữ liệu demo đã huấn luyện

- `generate_interactions.py`: tạo lại 1.000 dòng **mô phỏng**, seed cố định.
- `synthetic_interactions.csv`: dữ liệu đầu vào demo, không phải log khách hàng thật.
- `../server/src/ml/model.json`: mô hình đã huấn luyện trên 800 mẫu demo.
- `evaluate_interactions.py`: đánh giá 200 mẫu kiểm tra và ghi `evaluation_metrics.json`.

Chạy lại từ thư mục `scr/ml`:

```bash
python generate_interactions.py
python train.py --data synthetic_interactions.csv
python evaluate_interactions.py
```

Không cần cài thư viện Python ngoài. Kết quả demo chỉ xác nhận pipeline hoạt động; chưa chứng minh ML tốt hơn DSS trên dữ liệu thực. Để đánh giá Precision@3, cần log người dùng–sản phẩm, nhóm đề xuất theo từng người dùng và nhãn tương tác thực tế.
