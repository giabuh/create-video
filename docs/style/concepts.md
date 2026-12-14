# Ý tưởng hình ảnh đã dùng

> ĐÃ ĐÓNG (2026-12-14, ADR 0004). Không đọc và không ghi thêm vào file này khi dựng video. Nhận xét về hình ảnh nay gắn với từng mẫu cảnh: `python3 tools/scenes.py accept|reject <Id> --reason "..."`. Bảng dưới chỉ còn là lịch sử.

Mục đích: mỗi concept đã dùng (video, component, phản hồi của user). Component per-video được khen 2 lần là ứng viên đưa vào `motion/` dùng chung: Claude đề xuất, user quyết. Tránh lặp concept của video explainer trước của cùng thương hiệu.

| Video | Concept | Component | Verdict |
|-------|---------|-----------|---------|
| reference | Thẻ ảnh cơ sở rơi vào lưới 13 cơ sở | (video tham chiếu, không có code) | style bar |
| reference | Danh sách quyền lợi trên khung kính phủ footage lớp học | (video tham chiếu) | style bar |
| reference | Số "1-1" khổ lớn trên nền navy + vòng tròn đánh dấu trên footage | (video tham chiếu) | style bar |
| reference | Thẻ ảnh + thẻ bước đánh số (01, 03) cạnh footage | (video tham chiếu) | style bar |
| reference | Biểu đồ đường "kỹ năng theo buổi học" với ảnh nhỏ gắn điểm | (video tham chiếu) | style bar |
| reference | Thanh tiến trình Đang học, Vững dần, Thành thạo kèm hạt lấp lánh | (video tham chiếu) | style bar |
| reference | Gõ prompt vào ô chat AI rồi các khóa học hiện ra | (video tham chiếu) | style bar |
| reference | Tài liệu miễn phí: tờ giáo trình xoay ra thư viện + dòng thời gian khóa học | (video tham chiếu) | style bar |
| reference | Bản đồ 3D dạng đĩa theo tỉnh, cột vàng = cơ sở, bảng đếm bên cạnh | (video tham chiếu) | style bar |
| reference | Dòng thời gian Sáng, Chiều, Tối trên nền bầu trời đổi màu theo giờ | (video tham chiếu) | style bar |
| reference | Lịch tuần (T2 đến CN) theo nhóm học viên | (video tham chiếu) | style bar |
| reference | Hồ sơ chứng nhận dạng thư mục + ba thẻ chứng chỉ nối bằng mũi tên 3 bước | (video tham chiếu) | style bar |
| reference | Bảng đánh giá Google Maps đếm tăng + thẻ nổi tổng số | (video tham chiếu) | style bar |
| reference | Lưới trích dẫn học viên, từng trích dẫn phóng to, gạch chân cụm chính | (video tham chiếu) | style bar |
| reference | Khung chat "Tư vấn viên đang đồng hành" chọn lộ trình, rồi lưới quyền lợi | (video tham chiếu) | style bar |
| 2026-11-24-tin-hoc-van-phong-giay | Thẻ giấy góc "Việc x/3" có chấm tiến độ + thẻ ghi chú trên footage (phong cách giấy) | 2026-11-24-tin-hoc-van-phong-giay/PaperNote | v1 "tạm ổn" |
| 2026-11-24-tin-hoc-van-phong-giay | Trang giấy bảng tính: con trỏ "Bạn" gõ công thức, vòng tròn vẽ tay, tham chiếu tô màu trùng ô, thẻ tách phép tính, sửa số tự tính lại | 2026-11-24-tin-hoc-van-phong-giay/SheetMock + PaperPage | v1 "tạm ổn" |
| 2026-11-24-tin-hoc-van-phong-giay | Cùng bảng tính thu nhỏ sang cạnh footage, ô âm tự tô đỏ (giữ liên tục vật thể) | 2026-11-24-tin-hoc-van-phong-giay/SheetMock | v1 "tạm ổn" |
| 2026-11-24-tin-hoc-van-phong-giay | Trang văn bản: tiêu đề lộn xộn thành đều nhau, mục lục tự dựng | 2026-11-24-tin-hoc-van-phong-giay/DocMock (toc) | v1 "tạm ổn" |
| 2026-11-24-tin-hoc-van-phong-giay | Thư mẫu ô «Tên» xoè thành chồng thư có tên riêng + bộ đếm ×50 | 2026-11-24-tin-hoc-van-phong-giay/DocMock (merge) | v1 "tạm ổn" |
| 2026-11-29-spike-engine | Chữ kính + chip vàng bật đúng từ đang đọc, trên footage toàn màn hình | Slab | bản A: "rất tốt, ưng ý" (chốt 2026-11-29) |
| 2026-11-29-spike-engine | Thẻ địa điểm có ghim trên footage lớp học | PlaceCard | bản A: "rất tốt, ưng ý" |
| 2026-11-29-spike-engine | Sân khấu motion 3 bước: thanh tiến trình + tiêu đề đổi theo lời + hình minh họa từng bước | ProcessBoard | bản A: "rất tốt, ưng ý" |
| 2026-11-29-spike-engine | Ba thẻ kính lần lượt hiện trên footage + thanh 3 bước | ClassStep | bản A: "rất tốt, ưng ý" |
| 2026-11-29-spike-engine | CTA tự dựng: số điện thoại là nhân vật chính, chip địa điểm | CtaPhone | bản A: "rất tốt, ưng ý" |
| 2026-11-29-spike-aplus | Một vật dẫn xuyên video: vòng bút dạ vàng khoanh từ khóa, đi qua các cảnh cắt, thành vòng chọn khách hàng rồi khoanh số điện thoại | MarkerRing (per-video) | A+: "tốt hơn A, chốt" (2026-11-29) |
| 2026-11-29-spike-aplus | Sân khấu bản vẽ kỹ thuật: mỗi bước là một mock tự làm việc (khoanh chọn người, gõ mẫu quảng cáo, cột đổi theo thanh ngân sách) | per-video | A+: "tốt hơn A, chốt" |
| 2026-11-29-spike-aplus | Chữ poster hiện theo đúng từ đang đọc trên footage phủ kín màn hình có máy quay đẩy chậm | per-video | A+: "tốt hơn A, chốt" |
| 2026-11-29-spike-kien-thuc | Huy hiệu phán quyết ở góc: vòng nét đứt, đóng dấu X đỏ khi nêu lỗi, lật thành tích xanh khi nêu cách sửa, cuối video thành điện thoại | per-video | "ok được, sau này cải thiện thêm" (2026-11-29) |
| 2026-11-29-spike-kien-thuc | Mẫu quảng cáo giả: dòng vi phạm bị gạch rồi gõ lại dòng đúng | per-video | "ok được, sau này cải thiện thêm" |
| khai-giang-lop-facebook-chatgpt | Bó hoa và ô viết bài, lấy câu khách hỏi để mở bài quảng cáo | per-video | User chê kịch bản, yêu cầu đổi đề xuất. |
| 2026-11-29-facebook-thuc-chien-aplus v1 | Bản dựng lại theo ý tưởng A+, chữ poster và vòng vàng dẫn qua các cảnh | Open, Steps, Class, Cta | 2026-12-13, chủ video xem lại và nhận xét tổng thể “vẫn chưa tốt”. Chưa kết luận về từng thành phần. |
| 2026-11-29-spike-aplus | Đánh giá lại cả bản thử đã chốt ngày 29/11 | Tổng thể | 2026-12-13, chủ video xác nhận A+ vẫn rất tệ. Đánh giá này thay cho kết luận cũ ở ba dòng A+ phía trên. Không lấy A+ làm mẫu chuẩn. |
