# The Message Bubble (khai-giang-lop-facebook)

Course-promo ad for total beginners ("biết nhắn tin là học được quảng cáo Facebook"), template `free`, 1080x1920, built on `studio/src/kit`.
Look: a friendly chat. Every idea is a chat bubble on a deep navy "chat wall"; real classroom footage keeps its bubbles on top.

## Type
- Bubble text and UI: Be Vietnam Pro 700/800, 44-76 px, always via `FitText` or measured (floor = `0.026 * short` = 28 px).
- Hero numerals (35%, 3, phone): Barlow Condensed 900, 200-420 px, fitted with `widthOf`.

## Palette (from `brands/demo/brand.json`)
- `ink` `#0B1530` (text on light bubbles, stage) | `royal` `#1E3A8A` (big containers, AI avatar) | `sun` `#FFD400` (sent bubbles, highlight, hero) | `white` (received bubbles) | `mist` `#C9D8FF` (AI bubble, skeleton) | `no` `#E5484D` (strike only).

## Shape & Texture
- Bubble = 46 px radius with one 10 px "tail" corner (bottom-right for sent, bottom-left for received), soft drop shadow `0 14px 30px rgba(0,0,0,.28)`, no stroke.
- Stage: navy gradient `ink -> #12275F` with one texture: a faint tiled outline of tiny speech bubbles (6% chalk), drifting slowly.
- No Zalo / Facebook / Meta logos or UI chrome; generic messenger shapes only.

## Motion Tokens (`style.ts`)
- `K = makeTokens({enter: 0.4, stagger: 0.1, spring: {damping: 14, stiffness: 190, mass: 0.7}})`, exit 0.2 s.
- A bubble pops (spring scale 0.86 -> 1 + 24 px rise) exactly on its spoken word (`itemsAt`); typing = three bouncing dots before text.

## Captions & Safe Area
- Template `free` renders captions in the platform band automatically; all graphics inside `useKit().content` (`x 54..928.8`, `y 192..1267.2`).

## Sound Plan
- Music: `Tears of Joy - Michael Ramir C.mp3` (least used track), volume 0.2, ducked to 0.05 under voice.
- SFX: soft `pop` on each bubble and a `ting` on the closing send, via `Beat` layers (volume 0.2).

## Signature: THE MESSAGE BUBBLE
One chat bubble is the through-line: the hook is a bubble being typed over a real person; the clutter snaps into 3 nested bubbles (campaign > ad group > ad); fears become received bubbles that get struck and answered by sent ones; the AI chat types the draft and the user edits it; the offer is a giant 35% bubble; the ending is the send: "Nhắn tin ngay" with the phone number as the hero bubble.
