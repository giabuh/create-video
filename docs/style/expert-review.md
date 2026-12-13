# Checklist chuyên gia trước khi user xem bản nháp

Trợ lý đang dựng tự đối chiếu một lượt trên bảng ảnh và kết quả kiểm tra. Bản đầu xem đủ các cảnh.
Khi sửa, ưu tiên bảng `reel-changed-*.jpg` và điểm nối liên quan. Bảng `reel-review-*.jpg` luôn chứa toàn bộ cảnh.
Chỉ mở ảnh riêng ở khung cần xem rõ hơn. Với video dài, gom các lỗi chung để sửa một lần ở thành phần dùng chung.
Đối chiếu nhịp chuyển động ở đoạn có thay đổi thời gian. Giữ những quyết định đã duyệt.
Áp dụng tiêu chí quảng cáo cho video quảng cáo. Với video kiến thức, ưu tiên tính chính xác và khả năng hiểu nội dung.

1. **Brief**: đối tượng, nỗi đau của họ, một lời hứa, bằng chứng (dữ kiện đã xác nhận trong `facts.md`), một hành động cụ thể ở cuối.
2. **Hook**: 3 giây đầu chạm vào nỗi đau hoặc một con số gây tò mò, có người thật trên màn hình.
3. **Xem không tiếng**: thông điệp vẫn rõ khi tắt tiếng (caption bật, chữ chính trên màn hình đủ đọc).
4. **Bằng chứng**: học viên thật và số liệu thật hơn hiệu ứng. Thiếu cảnh học viên nói/nhận xét thì ghi vào `brands/demo/wishlist.md`.
5. **Chính sách quảng cáo**: không cam kết ("cam kết 100%", "đảm bảo đậu"), không before/after phóng đại. Kiểm tra trên kịch bản trước khi render.
6. **Audit**: kết quả kiểm tra có 0 lỗi (mở phần liên quan trong `audit.json` nếu cần); mọi cảnh báo đã có giải thích hợp lý; mọi mục miễn (`audit.allow`) đều được thẩm định xem lý do có chính đáng không.

## Kiểm tra chuyển động và nhịp

- Đối chiếu câu thoại với hành động nhìn thấy. Cảnh lớp học chung chỉ chứng minh không khí lớp. Khi lời nói đến một thao tác cụ thể, kiểm tra thao tác đó có xuất hiện hoặc được minh họa rõ ràng.
- Kiểm tra khung mở đầu và phát liền đoạn khó nhất ở tốc độ thật trong Editor, gồm cả hai điểm nối. Khi tắt tiếng, theo dõi điểm nhìn từ trước đến sau cú cắt. Khi bật tiếng, kiểm tra thứ tự hành động, phản hồi và âm nhấn. Nếu chỉ xem được ảnh, ghi rõ phần chưa kiểm chứng.
- Quan sát nền card ở cả đầu, giữa và cuối. Nền sáng hoặc trong suốt, chữ đủ tương phản cả khi phim nền đổi. Card tránh mặt, tay, sản phẩm và phụ đề. Chỉ thay vị trí khi hành động hoặc bố cục dẫn mắt tới đó.
- Đo từ khi thông tin chính đứng yên đến khi biến mất hoặc có điểm nhìn mới. So với thời gian cần đọc. Audit đếm cả lúc chữ đang chuyển động. Khi cần thêm thời gian, rút ngắn phần vào, giản lược chữ phụ hoặc điều chỉnh khoảng nghỉ trong phạm vi kịch bản.
- Xen kẽ đoạn nhiều chuyển động với đoạn tĩnh. Rà các lần lặp cùng cách vào, rung hoặc phóng cả màn hình. Lời đọc quyết định mốc nội dung, nhạc hỗ trợ cắt trong khoảng nghỉ, SFX theo hành động. Giữ các điểm đã chỉnh tay.

Sau khi sửa, xác minh lỗi vừa xử lý. Dừng khi đã đạt yêu cầu. Ghi lỗi lặp lại ở hai video vào tài liệu kinh nghiệm phù hợp.
