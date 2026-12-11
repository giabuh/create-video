# Plan — khai giảng lớp Facebook "người chưa biết gì cũng học được" (2026-12-01)

Research: `research.md`. Brand facts: `brands/demo/facts.md` (only confirmed lines). Template `free`, 1080x1920, voice `phuong`, brand `demo`.

## Deliverables
1. **Video dài (~55-60 s)** — project `projects/khai-giang-lop-facebook` (this folder): A + E + F + G + H + proof + CTA.
2. **4 video ngắn (25-30 s)**, same style/components, one project each:
   - `projects/khai-giang-lop-facebook-3-tang` — A + E
   - `projects/khai-giang-lop-facebook-khong-can` — A + F
   - `projects/khai-giang-lop-facebook-ai-viet` — A + G
   - `projects/khai-giang-lop-facebook-truoc-sau` — A + H
   Each = hook A -> body -> proof (classroom footage) -> CTA.

Components live once in `studio/src/videos/khai-giang-lop-facebook/`; the 4 short projects reference them (`"component": "khai-giang-lop-facebook/<Name>"`).

## Brief
- Audience: total beginners (chủ shop, người bán hàng, người chưa từng chạy quảng cáo) in Thuận An / Dĩ An, who think Facebook ads are "khó, phải giỏi công nghệ".
- Pain: fear of jargon and of being too "dở công nghệ". Promise: if you can text on Zalo you can learn this.
- Proof (confirmed facts only): giảng viên kèm 1-1 tại lớp; thực hành trên sản phẩm/tài khoản thật; AI hỗ trợ làm nội dung; học đến khi thành thạo, hỗ trợ sau khóa; giảm 35% học phí; lớp ở Thuận An và Dĩ An.
- Closing action: "Nhắn tin ngay để biết lịch khai giảng" + 0876 929 145. NO opening date, NO laptop/account mention.
- Avoid old angles (see research.md): "chưa biết bắt đầu từ đâu", "đốt tiền", "không ai nhắn", "mang sản phẩm đến lớp" as the hook.

## Signature idea (new): THE MESSAGE BUBBLE
A chat bubble (generic messenger style, no Zalo/Facebook logos) is the through-line: hook = a bubble being typed ("Biết nhắn tin?"); it splits into the 3 tiers; it becomes the AI chat drafting the post; it ends as the CTA bubble "Nhắn tin ngay" with the phone number. Not reused from concepts.md (marker ring, verdict badge, blueprint are taken).

## Script — long video (say uses TTS spelling; caption normal spelling)
| id | say | visual |
|---|---|---|
| hook | Biết nhắn tin Zalo là học được quảng cáo Phây Búc. | real footage (person on phone/laptop) + bubble typing the line |
| roi | Nhìn rối vậy thôi, thật ra chỉ có ba tầng. | full-stage: cluttered UI pieces fall and stack into 3 tiers |
| ba-tang | Chiến dịch là mục tiêu. Nhóm quảng cáo là chọn ai thấy. Quảng cáo là bài khách đọc. | 3-tier staircase, each tier lights on its word (itemsAt) |
| khong-can | Không cần tự mò một mình, không sợ học chậm. | checklist where each "Không cần…" line gets struck and answered (1-1 / học đến khi thành thạo) |
| ai-viet | Không giỏi viết? Ây Ai viết nháp, bạn chỉ sửa cho đúng ý. | AI chat bubble types a draft, cursor edits a few words |
| truoc-sau | Cùng một món bánh: trước chỉ ghi giá, sau nói rõ vì sao nên mua. | two mock posts side by side, label "Minh họa", circled differences; no prices, no results |
| lop-that | Ở Tin học Sao Việt, giảng viên kèm một một, học đến khi thành thạo. | real classroom footage + one info element |
| uu-dai | Đang giảm ba mươi lăm phần trăm học phí, lớp ở Thuận An và Dĩ An. | footage + 35% + place chips |
| cta | Nhắn tin ngay để biết lịch khai giảng: không tám bảy sáu, chín hai chín, một bốn năm. | final bubble = CTA, phone number hero |

F wording uses only confirmed facts (1-1, học đến khi thành thạo). "Không cần biết thiết kế / viết hay" is NOT confirmed: don't use it.
H mock posts are illustrative (label "Minh họa"), no prices, no claimed results.

## Short videos
Same hook scene; body = the matching scene(s) above, extended a little if needed (E: roi + ba-tang; F: khong-can with 3 lines incl. "Không cần giỏi viết — có AI viết nháp"; G: ai-viet; H: truoc-sau); then lop-that + cta (35% folded into cta line). Target 25-30 s.

## Status
- [ ] Video dài: style frame -> components -> prepare -> audit -> stills -> expert review -> render
- [ ] 4 video ngắn
