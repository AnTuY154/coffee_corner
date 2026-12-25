# Game nuôi pet học từ vựng

Game học từ vựng tiếng Anh mỗi ngày trên điện thoại: nhận một quả trứng pet
ngẫu nhiên (20 loài, độ hiếm Thường/Hiếm/Sử thi/Huyền thoại), mỗi ngày ôn
luyện đấu quái từ cũ và gặp 10 quái từ mới. Hoàn thành cả hai phần để cho
pet ăn và tiến hóa; quá 4 ngày không cho ăn pet sẽ chết và phải nuôi lại từ
trứng (tiến độ từ vựng vẫn giữ). Sai một câu mất 1 tim, có 5 tim; hết tim
thì học lại từ sai hoặc đánh lại từ đầu.

- **Phaser** vẽ đấu trường, pet và 36 kiểu quái (cuối mỗi phần là Boss).
- **React + Tailwind CSS** cho câu hỏi, nút bấm và nhập chữ.
- **PWA**: cài lên màn hình chính, mở offline sau lần tải đầu tiên.
- **Không database, không server.** Toàn bộ tiến độ (loài pet, album, XP,
  từ đã học, chuỗi ngày, cài đặt giọng đọc) lưu trong `localStorage` của
  trình duyệt trên thiết bị, khóa `wordquest-pet:v1`; cache lựa chọn file
  phát âm ở khóa `wordquest-pet:audio:v1`.
- Phát âm ưu tiên bản ghi từ điển (Free Dictionary API, giọng Mỹ), giọng
  máy trên thiết bị chỉ là dự phòng. Đây là kết nối mạng duy nhất của game
  ngoài font chữ; tiến độ không bao giờ được gửi đi đâu.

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
  theme.css                 Tailwind + biến màu sáng/tối
  game/
    Arena.tsx               đấu trường Phaser: pet, quái, hiệu ứng
    species.ts              20 loài pet, độ hiếm, bốc trứng ngẫu nhiên
    words.ts                bộ từ vựng (150 từ/15 ngày, mục tiêu 3.600)
    state.ts                luật game: phiên học, đói/chết, câu hỏi
    storage.ts              lưu localStorage, chuyển đổi save cũ,
                            xuất/nhập sao lưu JSON
    pronunciation.ts        phát âm từ điển + giọng máy dự phòng
```

## Bộ từ vựng

Bản hiện tại đóng gói 150 từ cho 15 ngày (105 từ chung + 45 từ IT, mỗi
ngày 7 chung + 3 IT) trên mục tiêu 3.600 từ (2.520 chung + 1.080 IT).
Thêm từ bằng cách bổ sung mục vào `src/game/words.ts` theo cùng định
dạng; tiến độ người học không bị ảnh hưởng.
