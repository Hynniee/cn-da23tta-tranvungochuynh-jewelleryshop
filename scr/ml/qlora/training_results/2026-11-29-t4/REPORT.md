# MIRA QLoRA trên Tesla T4 ngày 29/11/2026

**Built with Qwen**

Lần chạy dùng `Qwen/Qwen2.5-3B-Instruct` tại commit `aa8e72537993ba99e69dfaafa59ed015b17504d1`, LoRA rank 8, tối đa 768 token, gradient accumulation 16 và learning rate 0,0002. Huấn luyện 1 epoch gồm 23 bước trên Colab Tesla T4, mất khoảng 5 phút 40 giây.

| Chỉ số | Giá trị |
| --- | ---: |
| Test loss của base model | 2,7213 |
| Test loss sau fine-tune | 1,6025 |
| Test perplexity sau fine-tune | 4,9656 |
| Validation loss cuối epoch | 1,8082 |

Ba tệp dữ liệu trong repo khớp checksum ghi trong `run_config.json`. Bộ dữ liệu tổng hợp có 360 mẫu train, 45 mẫu validation và 45 mẫu test. Log ghi nhận gradient norm vô hạn ở bước 20. Mức giảm test loss mô tả kết quả trên tập test tổng hợp. Cần chấm câu trả lời để đánh giá chất lượng tư vấn.

[ZIP adapter](../../mira_qlora_adapter1.zip) chứa trọng số LoRA mới tạo bằng fine-tuning, tokenizer, cấu hình, lịch sử huấn luyện, biểu đồ loss và năm mẫu trả lời trước và sau fine-tune. Adapter cần cùng base model để chạy và được cung cấp cho nghiên cứu hoặc đánh giá phi thương mại theo [giấy phép Qwen](../../QWEN-LICENSE.txt) và [thông báo ghi công](../../NOTICE).

SHA-256 của ZIP là `cc7c4279ec569931211ab219c3f35d8e083d258c4e8e3555d4eafff9f225a12d`.
