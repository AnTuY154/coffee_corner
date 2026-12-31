# Game nuôi pet học từ vựng

Game học từ vựng tiếng Anh mỗi ngày trên điện thoại: nhận một quả trứng pet
ngẫu nhiên (20 loài, độ hiếm Thường/Hiếm/Sử thi/Huyền thoại), mỗi ngày ôn
luyện đấu quái từ cũ và gặp 10 quái từ mới. Hoàn thành cả hai phần để cho
cả đội pet ăn và tiến hóa; quá 4 ngày không cho ăn cả đội trong sân sẽ chết
và phải nuôi lại từ trứng khởi đầu (tiến độ từ vựng vẫn giữ). Sai một câu
mất 1 tim, có 5 tim; hết tim thì học lại từ sai hoặc đánh lại từ đầu.
Đánh quái thi thoảng rớt trứng (quái thường 8%, Boss 25%, bảo hiểm chắc chắn
ở quái thứ 30 không rớt): trứng vào tổ, chọn 1 trứng để ấp, nở sau bữa ăn
tiếp theo và nuôi song song tối đa 3 pet trong đội (pet dư vào hộp, đổi pet
chính/đổi chỗ trong tab Đội pet).

- **Phaser** vẽ đấu trường, pet và 36 kiểu quái (cuối mỗi phần là Boss).
- **React + Tailwind CSS** cho câu hỏi, nút bấm và nhập chữ.
- **Giao diện game mobile** kiểu Duolingo × Pokémon × idle pet: HUD avatar
  vòng cấp + thanh XP + pill chuỗi/từ, sân khấu pet có đom đóm và bong
  bóng thoại, bản đồ phiêu lưu 5 chặng (Trại học → Đấu trường → Tháp phép
  → Thư viện → Lâu đài trùm), nút 3D chunky lún khi bấm, nút "Vào trận"
  nổi giữa thanh tab, battle kiểu RPG (hộp thoại viền vàng, ngọc chữ cái,
  thanh niệm phép), thẻ học sưu tầm khung theo cấp độ, sổ tay ngữ pháp
  sách phép giấy da, màn chiến thắng sao + rương thưởng, album khung độ
  hiếm; màu theo giai đoạn (học teal · trắc nghiệm violet · tự luận amber
  · trùm rose/gold), safe-area và tôn trọng `prefers-reduced-motion`.
- **PWA**: cài lên màn hình chính, mở offline sau lần tải đầu tiên.
- **Không database, không server.** Toàn bộ tiến độ (loài pet, album, XP,
  từ đã học, chuỗi ngày, cài đặt giọng đọc) lưu trong `localStorage` của
  trình duyệt trên thiết bị, khóa `wordquest-pet:v1`; cache lựa chọn file
  phát âm ở khóa `wordquest-pet:audio:v2`.
- Học trộn **trắc nghiệm + tự luận khoảng 50/50** mỗi buổi, có nhãn dạng
  bài rõ ràng: trắc nghiệm (chọn nghĩa/từ, điền câu, cụm từ, nghe chọn) và
  tự luận (dịch Việt→Anh gõ từ, nghe viết, điền từ gõ tay, đặt câu của
  riêng mình). Boss cuối mỗi phần luôn là tự luận đặt câu, thưởng XP cao
  hơn. Gõ sai 1 ký tự được tính "gần đúng" (hiện chính tả đúng, nửa XP,
  không mất tim); câu tự đặt chấm bằng luật minh bạch (chứa từ đích, ≥5
  từ, không chép câu mẫu), không giả vờ chấm ngữ pháp bằng AI.
- Phát âm ưu tiên **bản ghi người thật** từ hai nguồn: Free Dictionary API
  rồi Wiktionary/Wikimedia Commons (giọng Mỹ trước); đo trên mẫu 120 từ
  (60 chung + 60 IT) độ phủ tăng từ 70% lên 95% so với một nguồn cũ.
  Giọng máy trên thiết bị chỉ là dự phòng cho từ chưa có bản ghi (chủ yếu
  thuật ngữ IT mới) và câu ví dụ dài; Cài đặt có chọn/nghe thử từng giọng
  máy và chỉnh tốc độ. Đây là kết nối mạng duy nhất của game ngoài font
  chữ; tiến độ không bao giờ được gửi đi đâu.

> Lưu ý: xóa dữ liệu trình duyệt, đổi máy hoặc đổi trình duyệt sẽ mất tiến
> độ. Trong **Cài đặt** có xuất sao lưu JSON (tải file hoặc sao chép) và
> khôi phục từ file/dán JSON để chuyển tiến độ sang máy khác.

## Chạy thử

Yêu cầu Node.js 20+ (hoặc Bun).

```bash
npm install
npm run dev        # mở http://localhost:5173
```

## Build và xem bản production

```bash
npm run build      # typecheck + build vào dist/
npm run preview    # xem thử bản build
npm run typecheck  # chỉ kiểm tra TypeScript
```

## Deploy

`dist/` là static site thuần, deploy ở đâu cũng được (GitHub Pages,
Vercel, Netlify, Cloudflare Pages, hoặc bất kỳ static host nào). Build
dùng `base: "./"` nên chạy được cả ở thư mục con, ví dụ
`https://<user>.github.io/<repo>/`. Service worker cần HTTPS (hoặc
localhost) để đăng ký; không có HTTPS game vẫn chạy, chỉ không offline
và không cài như app được.

Không cần biến môi trường hay API key nào.

## Cấu trúc

```
index.html                  entry + thẻ PWA
public/
  manifest.webmanifest      manifest PWA
  sw.js                     service worker (cache app shell)
  icons/                    icon SVG (thường + maskable)
src/
  main.tsx                  mount React + đăng ký service worker
  App.tsx                   giao diện game (trang chủ, đấu trường, album,
                            từ đã học, cài đặt/sao lưu)
  theme.css                 Tailwind + hệ thiết kế đêm/kính mờ
  game/
    Arena.tsx               đấu trường Phaser: pet, quái, hiệu ứng
    species.ts              20 loài pet, độ hiếm, bốc trứng ngẫu nhiên
    words.ts                index + tải lười dữ liệu từ vựng
    word-index.ts           index nhẹ 3.600 từ (tên + metadata)
    data/chunk-01..12.ts    entry đầy đủ, mỗi chunk 30 ngày/300 từ
    state.ts                luật game: phiên học, đói/chết, câu hỏi
    storage.ts              lưu localStorage, chuyển đổi save cũ,
                            xuất/nhập sao lưu JSON
    pronunciation.ts        phát âm từ điển + giọng máy dự phòng
```

## Bộ từ vựng

Đủ 3.600 từ: 2.520 từ chung A1–B2 + 1.080 từ IT/công việc, học trong
360 ngày (mỗi ngày 7 chung + 3 IT). Mỗi mục có IPA, loại từ, nghĩa tiếng
Việt, chủ đề/icon, cấp độ, ví dụ EN/VI, cụm đi kèm và mẹo nhớ. Dữ liệu
chia 12 chunk × 30 ngày, tải lười theo buổi học và được service worker
cache để dùng offline sau lần tải đầu. Kiểm định dataset:

```bash
node tools/validate-vocab.mjs
# total=3600 general=2520 it=1080 unique=3600 days=360 — VALIDATION PASS
```
