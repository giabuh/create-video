# Báo cáo hoàn thành chạy qua đêm — Bộ khung dựng cảnh & Cổng kiểm định chất lượng

Ngày hoàn thành: 2026-11-30  
Nhánh Git: `scene-kit` (14 commit độc lập theo từng hạng mục, chưa đẩy lên mạng, không đụng nhánh `main`, không để ứng dụng/máy chủ nào chạy nền).

---

## 1. Hệ thống hiện đã làm được gì (nói ngắn gọn)

Toàn bộ kế hoạch nâng cấp đã hoàn tất (Task 0 đến Task 14, trừ bước xóa file cũ được giữ lại theo Quyết định #1):

- **Bộ khung dựng cảnh riêng cho từng video (`studio/src/kit`) và mẫu dựng mới `free` (mặc định cho video dọc):**
  - Phụ đề tự động nằm gọn ngay phía trên vùng nút bấm/mô tả của TikTok, không bao giờ bị thanh giao diện TikTok che khuất.
  - Chữ tự động co giãn vừa khung, không nhỏ hơn mức tối thiểu dễ đọc trên điện thoại, và bám đúng nhịp từng từ giọng đọc tiếng Việt.
  - Ảnh tải từ mạng (cho video kiến thức) khi đưa qua bộ khung sẽ tự động gắn dòng ghi nguồn (`Ảnh: Tác giả · Giấy phép`) ngay trên màn hình và tự động xuất danh sách nguồn `CREDITS.md` — không cần gõ tay.
- **Cổng kiểm định chất lượng tự động (`python3 tools/audit.py projects/<tên-dự-án>`):**
  - Đo thực tế từng khung hình đã dựng để bắt lỗi chữ bị tràn/cắt, chữ đè lên nhau, chữ quá nhỏ, chữ hoặc nút gọi hành động lọt vào vùng che của TikTok, dòng chữ hiện quá ngắn không kịp đọc.
  - Tự kiểm tra số điện thoại, trang web, giá tiền, ngày tháng, phần trăm so với danh sách thông tin đã xác nhận (`brands/demo/facts.md`) — đồng thời bắt luôn số điện thoại/website lạ xuất hiện trên biển tường trong cảnh quay lớp học (đã rà soát và ghi nhận `visibleText` cho toàn bộ 77 file trong thư viện).
- **Nhập tư liệu mạng an toàn bản quyền (`tools/ingest.py`):** đọc file giấy phép đi kèm (`.license.json`) khi nhập ảnh từ `inbox/`, tự động từ chối ảnh có điều khoản cấm thương mại (`NC`) hoặc cấm chỉnh sửa (`ND`).
- **Tất cả video cũ vẫn giữ nguyên 100% hình ảnh như trước** (đã so sánh từng điểm ảnh trên 6 khung hình của 2 dự án cũ).

### Hai video dựng lại hoàn chỉnh (mở xem trong ứng dụng bằng `make app`, mục Editor / Bản render)

1. **Video quảng cáo khóa học Facebook thực chiến (24,1 giây, dọc 1080×1920):**
   - File video: `/home/giabao/dev/create-video/projects/2026-11-29-facebook-thuc-chien-aplus/reel-v1.mp4`
   - Lưới kiểm tra vùng an toàn TikTok: `/home/giabao/dev/create-video/projects/2026-11-29-facebook-thuc-chien-aplus/preview/safe.png`
2. **Video kiến thức “3 lỗi khiến quảng cáo Facebook bị từ chối” (40,6 giây, dọc 1080×1920):**
   - File video: `/home/giabao/dev/create-video/projects/2026-11-29-3-loi-quang-cao-facebook/reel-v1.mp4`
   - Lưới kiểm tra vùng an toàn TikTok: `/home/giabao/dev/create-video/projects/2026-11-29-3-loi-quang-cao-facebook/preview/safe.png`
   - File nguồn kiến thức: `/home/giabao/dev/create-video/projects/2026-11-29-3-loi-quang-cao-facebook/research.md`
   - Danh sách ghi nguồn ảnh: `/home/giabao/dev/create-video/projects/2026-11-29-3-loi-quang-cao-facebook/CREDITS.md`

---

## 2. Kết quả kiểm định chất lượng (`audit`) và kiểm tra file xuất (`check.py`)

### Video 1: `2026-11-29-facebook-thuc-chien-aplus`
- **Dòng kết quả `audit`:** `audit: 0 lỗi, 0 cảnh báo, 0 miễn` (121 khung hình lấy mẫu, 24,1 giây).
- **Cảnh báo cần trả lời:** Không có (0 cảnh báo).
- **Miễn trừ (`audit.allow`):** Không sử dụng miễn trừ nào (0 miễn).
- **Kiểm tra kỹ thuật `check.py --platform tiktok`:** 13 mục kiểm tra, **0 lỗi (FAIL)**, 2 lưu ý nhẹ chuẩn của Remotion (`colour bt709/iec61966-2-1`, không gắn track phụ đề rời vì phụ đề đã in sẵn vào hình). Âm lượng tổng `-13,5 LUFS`, đỉnh âm `-0,9 dBTP` (đạt).
- **Lưới vùng an toàn (`safe.png`):** Toàn bộ chữ, phụ đề, số hotline `0876 929 145` và logo nằm hoàn toàn trong vùng thoáng, không chạm vùng tô đỏ của TikTok.

### Video 2: `2026-11-29-3-loi-quang-cao-facebook`
- **Kiểm định lượt 1 (thử với clip kết thúc cũ `video-ngang-toan-canh-phong-dao-tao-tin-hoc.mp4`):**
  - `audit: 2 lỗi, 0 cảnh báo, 0 miễn` — bắt chính xác 2 lỗi `footage_unconfirmed_text` ở cảnh `s10`: số `0899444135` và trang `tinhocsaoviet.com` trên biển tường chưa được xác nhận trong `facts.md`.
- **Kiểm định lượt cuối (sau khi đổi sang clip lớp học dọc `video-doc-nhieu-hoc-vien-thuc-hanh-tin-hoc-van-phong.mp4` sạch chữ và sửa 2 góp ý của reviewer độc lập):**
  - **Dòng kết quả `audit`:** `audit: 0 lỗi, 0 cảnh báo, 0 miễn` (204 khung hình lấy mẫu, 40,6 giây).
  - **Cảnh báo cần trả lời:** Không có (0 cảnh báo).
  - **Miễn trừ (`audit.allow`):** Không sử dụng miễn trừ nào (0 miễn).
- **Kiểm tra kỹ thuật `check.py --platform tiktok`:** 13 mục kiểm tra, **0 lỗi (FAIL)**, 2 lưu ý nhẹ (`colour`, không có track phụ đề rời). Âm lượng tổng `-13,6 LUFS`, đỉnh âm `-1,0 dBTP` (đạt).
- **Lưới vùng an toàn (`safe.png`):** Toàn bộ chữ, phụ đề 1–2 dòng, dòng ghi nguồn ảnh, thẻ đánh số và khung gọi `0876 929 145` nằm gọn 100% trong vùng thoáng.

---

## 3. Đối chiếu tiêu chí nghiệm thu của bản thiết kế (Spec mục 6)

| Tiêu chí | Kết quả | Bằng chứng cụ thể |
|---|---|---|
| **1.** Dựng lại quảng cáo A+ trên bộ khung & mẫu `free`, `audit` 0 lỗi, `safe.png` sạch | **ĐẠT** | `projects/2026-11-29-facebook-thuc-chien-aplus`: `audit: 0 lỗi, 0 cảnh báo, 0 miễn`; `check.py` 0 FAIL; `preview/safe.png` sạch hoàn toàn. |
| **2.** `audit` trên bản thử A (`2026-11-29-spike-engine`) bắt lỗi phụ đề `outside_safe` | **ĐẠT** | Kết quả thực chạy (Task 10): `audit: 17 lỗi, 1 cảnh báo, 0 miễn` (gồm **14 lỗi `outside_safe`** ở phụ đề `y=1455..1525` lọt quá đáy an toàn `1498`, 1 lỗi `overlap` ở `"Bình Dương / Thuận An · Dĩ An"`, 2 lỗi `footage_unconfirmed_text` `0899444135` và `tinhocsaoviet.com` ở cảnh `tai-lop`, 1 cảnh báo `line_unread`). |
| **3.** `audit` trên `khai-giang-khoa-hoc-facebook-thuc-chien` bắt `0812 114 345` và `tinhocsaoviet.com` lỗi `unconfirmed_fact` | **ĐẠT** | Kết quả thực chạy (Task 10): `audit: 27 lỗi, 0 cảnh báo, 0 miễn` (gồm **3 lỗi `unconfirmed_fact`**: `0812114345` ở cảnh `lich-khai-giang` và `cta`, `tinhocsaoviet.com` ở `cta`; 2 lỗi `footage_unconfirmed_text` `0899444135` & `tinhocsaoviet.com` ở `tai-lop`; 22 lỗi `outside_safe`). |
| **4.** Dự án cũ giữ nguyên hình ảnh trước và sau nâng cấp (so 3 khung hình) | **ĐẠT** | So sánh PSNR trước/sau cho cả 2 dự án cũ (`2026-11-24-tin-hoc-van-phong-giay` khung `156, 778, 1400` và `khai-giang-khoa-hoc-facebook-thuc-chien` khung `101, 503, 905`): **cả 6/6 khung hình đều đạt `PSNR r:inf g:inf b:inf average:inf min:inf max:inf`** (giống hệt từng điểm ảnh). |
| **5.** Dựng lại video kiến thức trên bộ khung; nạp ảnh qua `ingest` kèm giấy phép, ghi nguồn tự động, xuất `CREDITS.md`; `audit` bắt hotline biển tường ở clip kết cũ cho tới khi đổi clip sạch | **ĐẠT** | Cả 3 ảnh web đã nạp qua `tools/ingest.py` kèm `.license.json`; lượt 1 `audit` bắt 2 lỗi `footage_unconfirmed_text` (`0899444135`, `tinhocsaoviet.com`) trên `video-ngang-toan-canh-phong-dao-tao-tin-hoc.mp4`; đổi sang clip sạch đạt `audit: 0 lỗi, 0 cảnh báo, 0 miễn`; `CREDITS.md` và dòng `Ảnh: ...` tự động hoạt động (ghi chú: cảnh 6 vẽ minh họa theo Quyết định #4 nên `CREDITS.md` còn 2 ảnh thực dùng trên hình). |
| **6.** Xóa các thư mục thử nghiệm (`spike-*`) và `web-spike-kt-*` | **ĐỂ MỞ (đúng chủ đích)** | Giữ nguyên chưa xóa theo Quyết định #1 — xem danh sách chờ xóa ở Mục 6 bên dưới. |

- **Kiểm tra toàn bộ bài test tự động (`make test` và `make audit-selftest`):**
  - `pytest tools/tests`: **129/129 đạt**.
  - `studio` (`npx tsc --noEmit`): **0 lỗi**.
  - `app` (`vitest` + `tsc`): **50 file, 295/295 bài test đạt**, **0 lỗi kiểu**.
  - `make audit-selftest`: **`audit-fixture PASS`** (45 khung) + **`audit-fixture-free PASS`** (10 khung) -> **PASS**.

---

## 4. Thông tin riêng của video kiến thức (nguồn, trích dẫn cần kiểm tra, ghi nguồn ảnh)

### Ba luận điểm chính sách & đường link nguồn gốc (Meta Transparency Center)
1. **C1 — Không hỏi hay ngụ ý biết đặc điểm cá nhân của người xem** (cảnh `s3`, `s4`, `s9`):
   - Nguồn: https://transparency.meta.com/policies/ad-standards/objectionable-content/privacy-violations-personal-attributes/
   - Ý chính: Quảng cáo không được hỏi hoặc ngụ ý biết thông tin riêng tư/đặc điểm cá nhân (ví dụ: *"Bạn có bị tiểu đường không?"*), mà nên mô tả sản phẩm hoặc dịch vụ.
2. **C2 — Không dùng ảnh so sánh trước/sau cạnh nhau cho giảm cân hoặc trị nhăn** (cảnh `s5`, `s9`):
   - Nguồn: https://transparency.meta.com/policies/ad-standards/restricted-goods-services/health-wellness/
   - Ý chính: Chính sách áp dụng cụ thể cho nhóm mỹ phẩm, giảm cân, trị nhăn (không áp đặt chung cho mọi loại quảng cáo). Lưu ý: câu *"Hãy chỉ cho xem chính sản phẩm"* ở cảnh `s6` là lời khuyên thực hành của người viết, không gán cho Meta.
3. **C3 — Không dùng logo hay nhạc của bên thứ ba khi chưa có phép; quảng cáo có nhạc phải có giấy phép** (cảnh `s7`, `s8`, `s9`):
   - Nguồn: https://transparency.meta.com/policies/ad-standards/intellectual-property-infringement/third-party-infringement/ và https://transparency.meta.com/policies/ad-standards/intellectual-property-infringement/copyright-and-trademarks/
   - Ý chính: Không vi phạm bản quyền/nhãn hiệu bên thứ ba; có dùng nhạc thì phải có giấy phép hợp lệ. Lưu ý: gợi ý *"dùng ảnh tự chụp"* ở cảnh `s8` là lời khuyên thực hành của người viết.

### Trích dẫn cần người mở trình duyệt kiểm tra lại trước khi đăng
- **Cả 3 trích dẫn tiếng Anh của C1, C2 và C3** trong `projects/2026-11-29-3-loi-quang-cao-facebook/research.md` đều được đánh dấu **`quote read through a summarising tool, not verbatim`** (vì trang Meta chặn tải tự động bằng dòng lệnh nên phiên trước đọc qua công cụ tóm tắt `WebFetch`). Trước khi đăng video công khai, bạn nên mở nhanh 4 đường link Meta phía trên trên trình duyệt để đối chiếu đúng từng câu chữ.

### Danh sách ghi nguồn ảnh thực tế dùng trong video (`CREDITS.md`)
- `hook-woman-stressed-laptop.jpg`: Shixart1985, CC BY 2.0 (https://creativecommons.org/licenses/by/2.0) — https://upload.wikimedia.org/wikipedia/commons/0/03/Tired_woman_sitting_at_kitchen_counter_looking_stressed_while_working_on_laptop.jpg
- `phone-photo-table.jpg`: Artem Beliaikin, CC0 (http://creativecommons.org/publicdomain/zero/1.0/deed.en) — https://upload.wikimedia.org/wikipedia/commons/d/d8/Woman_taking_photo_of_bread_and_wine_on_her_smartphone_in_restaurant._%2831299887987%29.jpg

*(Ảnh thứ 3 `cosmetic-jar-hands.jpg` của Shixart1985, CC BY 2.0 đã được nạp vào thư viện cùng giấy phép ở Bước 1, nhưng cuối cùng không đưa lên màn hình ở cảnh 6 theo Quyết định #4 — xem Mục 5.)*

---

## 5. Công việc bỏ qua, lỗi gặp phải và các quyết định tự chọn

### Hạng mục thất bại hoặc bỏ qua
- **Không có hạng mục nào thất bại.** Tất cả Task 0–13 đã hoàn thành, qua kiểm tra và commit từng bước trên nhánh `scene-kit`. Task 14 hoàn thành Bước 1, 2, 4, 5.
- **Hạng mục cố ý bỏ qua:** **Task 14, Bước 3** (xóa các thư mục/file thử nghiệm `spike` và commit file chỉ mục tự sinh `studio/src/videos/index.ts`), thực hiện đúng theo **Quyết định #1** để không xóa bất kỳ dữ liệu nào ngoài Git khi bạn đang ngủ.

### Các quyết định tự chọn ở những chỗ kế hoạch để mở
1. **Cảnh 6 video kiến thức (ảnh hũ kem `cosmetic-jar-hands.jpg` — theo Quyết định #4):** Khi thử cắt khung sát sang trái (`focus: [0.06, 0.65]`), đầu và mặt em bé đã bị cắt khỏi khung hoàn toàn, nhưng cánh tay và ngón tay nhỏ của em bé vẫn chọc thẳng vào hũ kem nên không thể cắt bỏ mà vẫn giữ nguyên hũ kem (đồng thời reviewer độc lập cũng yêu cầu bắt buộc sửa mục này). Vì vậy đã chọn **vẽ cảnh minh họa hũ kem sạch đẹp trên bệ trưng bày** trong `Showcase.tsx` (không còn bàn tay trẻ em hay chữ nhãn tiếng Đức), và `CREDITS.md` tự động cập nhật còn 2 ảnh web thực dùng.
2. **Sửa cảnh quay và chữ trong video quảng cáo (`2026-11-29-facebook-thuc-chien-aplus`) sau góp ý reviewer độc lập:**
   - Thay clip nền cảnh `mo-lop` (vốn quay bảng tính Excel không hợp chủ đề quảng cáo Facebook) bằng clip học viên nữ học trên laptop và ghi chép (`video-doc-hoc-vien-nu-hoc-tren-laptop-ghi-chep.mp4`).
   - Thay clip cảnh `tai-lop` (có bảng kế toán và huy hiệu che mặt giảng viên) bằng ảnh thực hành quảng cáo Facebook (`sv-facebook-hoc-vien-thuc-hanh.jpg`) và thay clip kết có bảng hotline `0899 444 135` bằng clip lớp học đông học viên sạch chữ (`video-doc-lop-hoc-dong-hoc-vien-tai-phong-may.mp4`).
   - Thêm dòng lời kêu gọi ngắn `"Gọi tư vấn ngay"` dưới số hotline, rút gọn tiêu đề mẫu quảng cáo thành `"Bài bán hàng"` để hết cảnh báo `line_unread`, và đẩy nhẹ dòng `"Thuận An · Dĩ An"` lên cho thoáng.
3. **Sửa chi tiết video kiến thức (`2026-11-29-3-loi-quang-cao-facebook`) sau góp ý reviewer độc lập:**
   - Ở cảnh `s4`, giữ lại dòng câu hỏi sai bị gạch chéo mờ phía trên dòng `"Mô tả sản phẩm"` để người xem so sánh trực tiếp sai/đúng suốt cả cảnh (vừa dễ hiểu hơn vừa tránh cảnh báo chữ biến mất quá nhanh).
   - Ở cảnh `s8`, sửa vùng chữ tô vàng từ `"có giấy"` (bị tách đôi từ ghép) thành nguyên cụm `"có giấy phép"`.
   - Ở cảnh `s7`, thu nhỏ và đặt ổ khóa đỏ lệch góc dưới bên phải từng ô để biểu tượng logo và nốt nhạc luôn nhìn rõ khi tắt tiếng; làm nền trắng đặc cho vòng tròn chờ ở `s1` và để các nhóm số điện thoại chưa đọc mờ nhẹ ở `s10` cho cân bố cục.
   - Chọn clip kết thúc `s10` là `video-doc-nhieu-hoc-vien-thuc-hanh-tin-hoc-van-phong.mp4` (`from: 2`, dọc nguyên bản, thấy màn hình biểu đồ phân tích và nhiều học viên thực hành, không có số điện thoại/web trên tường).
4. **Hiệu chỉnh âm thanh và đo đạc:**
   - Hạ nhẹ âm lượng nhạc nền/hiệu ứng (`music.volume: 0.10`, `sfx.volume: 0.12` trên video kiến thức) để đỉnh âm `true peak` đạt chuẩn TikTok (`<= -1 dBTP`).
   - Nhịp lấy mẫu kiểm định giữ nguyên mặc định **6 khung hình/lần** (đạt ~47,5 giây cho video 24 giây — nhanh hơn hẳn mục tiêu 90 giây).
5. **Ghi chú kỹ thuật cho lần nâng cấp bộ kit sau (theo yêu cầu Task 12 & 13):**
   - Thời gian dựng lại: ~14 phút cho video quảng cáo (Task 12), ~23 phút cho video kiến thức (Task 13, gồm cả vòng review độc lập và vẽ lại cảnh 6).
   - Điểm bộ kit còn thiếu nhẹ: `itemsAtShape` hiện chỉ chấp nhận mảng chuỗi (chưa nhận dạng đối tượng `{word, occurrence}` như `props.py` hỗ trợ, nên gặp từ lặp trong 1 câu phải chọn từ neo khác); hai mảnh nhỏ `Beat` (neo hiệu ứng âm thanh) và `Plate`/`WordRow` (hiển thị từng từ theo nhịp đọc trong cùng 1 khối đo DOM) đang viết cục bộ theo từng video; file `style.ts` phải giữ thuần TypeScript không chứa JSX nên phần giao diện dùng chung đặt ở `parts.tsx`.
   - Không có báo động giả nào từ `tools/audit.py` sau khi hoàn thiện bộ đo.

---

## 6. Những việc đang chờ bạn quyết định

### A. Danh sách file & thư mục cũ đang chờ bạn duyệt xóa (Task 14, Bước 3)
Khi bạn đồng ý dọn sạch các bản thử nghiệm cũ, hãy bảo tôi xóa các mục sau rồi chạy `prepare.py --preview` và commit `studio/src/videos/index.ts`:
- 3 thư mục dự án thử nghiệm:
  - `projects/2026-11-29-spike-engine/` (gồm cả thư mục HyperFrames bên trong)
  - `projects/2026-11-29-spike-aplus/`
  - `projects/2026-11-29-spike-kien-thuc/`
- 3 thư mục giao diện cảnh thử nghiệm:
  - `studio/src/videos/2026-11-29-spike-engine/`
  - `studio/src/videos/2026-11-29-spike-aplus/`
  - `studio/src/videos/2026-11-29-spike-kien-thuc/`
- 3 ảnh thử nghiệm trong thư viện + ảnh thu nhỏ + mục tương ứng trong `library/media-index.json`:
  - `library/web-spike-kt-hook.jpg`, `library/web-spike-kt-jar.jpg`, `library/web-spike-kt-phone.jpg`
  - `library/thumbs/web-spike-kt-hook.jpg`, `library/thumbs/web-spike-kt-jar.jpg`, `library/thumbs/web-spike-kt-phone.jpg`
- Các bản sao đã xử lý nằm trong `inbox/_done/` (`web-spike-kt-*.jpg`, cùng bản sao 3 ảnh + `.license.json` mới nhập của video kiến thức).

### B. Các thông tin chưa xác nhận mà hệ thống kiểm định & rà soát thư viện phát hiện
Hiện `brands/demo/facts.md` chỉ xác nhận: tên **Tin Học Sao Việt**, số điện thoại **0876 929 145**, và địa điểm **Bình Dương (Thuận An, Dĩ An) và Biên Hòa (Đồng Nai)**. Các số điện thoại và website dưới đây **chưa được xác nhận** (tôi không tự ý thêm vào `facts.md`):
- **Trong dự án cũ `projects/khai-giang-khoa-hoc-facebook-thuc-chien`:**
  - Số điện thoại `0812 114 345` (xuất hiện ở cảnh `lich-khai-giang` và `cta`).
  - Website `tinhocsaoviet.com` (xuất hiện ở `cta`).
- **Trong 6 file hình/video thuộc thư viện (`library/media-index.json`):**
  - `02-hoc-tin-hoc-van-phong-cap-toc.jpg`: hiện số `0812 114 345`.
  - `09-trung-tam-tin-hoc-sao-viet.jpg`: hiện số `0818 552 558`.
  - `17-khoa-hoc-autocad-tphcm.jpg`: hiện số `0812 114 345`.
  - `video-ngang-hoc-vien-deo-khau-trang-thuc-hanh-tin-hoc-van-phong.mp4`: bảng tường hiện `Hotline: 0899 444 135`, `www.tinhocsaoviet.com`.
  - `video-ngang-toan-canh-lop-hoc-tin-hoc-buoi-toi.mp4`: bảng tường hiện `Hotline: 0899 444 135`, `www.tinhocsaoviet.com`.
  - `video-ngang-toan-canh-phong-dao-tao-tin-hoc.mp4`: bảng tường hiện `Hotline: 0899 444 135`, `www.tinhocsaoviet.com`.
- *(Nếu bất kỳ số điện thoại hoặc website nào ở trên là thông tin chính thức bạn muốn cho phép xuất hiện trên video, chỉ cần nhắn lại để tôi cập nhật vào `brands/demo/facts.md`.)*
- **Các file thư viện có chữ nhỏ/mờ đánh dấu `unsure:` (Task 8):** Có **57/77** file (không tính 3 file spike) ghi nhận chi tiết dạng `"unsure: ..."` trong `library/media-index.json` (chủ yếu là chữ trên màn hình máy tính quay từ xa, chữ in bị gấp trên áo học viên, hoặc mép biển tường bị cắt góc không đọc rõ số). Những mục này không chứa số điện thoại hay địa chỉ web đọc được nên không chặn dựng video; bạn có thể tra chi tiết từng file trực tiếp trong `library/media-index.json`.

---

## 7. Những gì chưa được kiểm tra tự động (cần bạn xem qua)

1. **Đối chiếu bằng mắt 3 trích dẫn chính sách Meta** ở Mục 4 trên trình duyệt trước khi đăng video kiến thức lên kênh chính thức.
2. **Xem và nghe trọn vẹn 2 file video MP4** trong ứng dụng (`make app`, mở `http://127.0.0.1:5317`, xem mục Editor / Bản render) để cảm nhận trực tiếp độ tự nhiên của giọng đọc, nhịp chuyển động, nhạc nền và tiếng hiệu ứng (hệ thống chỉ kiểm tra ảnh khung tĩnh, thông số âm lượng và đo bố cục tự động).
3. **Bộ test trình duyệt E2E của giao diện web (`npm run e2e`, `npm run e2e:chat`)** không chạy trong phiên đêm; toàn bộ test đơn vị và tích hợp cốt lõi (`make test` + `make audit-selftest`) đã chạy và đạt 100%.
4. **Cảnh quay thực tế còn thiếu** (màn hình thao tác Trình quản lý quảng cáo Facebook, học viên chia sẻ kết quả) vẫn đang chờ quay bổ sung theo danh sách `brands/demo/wishlist.md`.
