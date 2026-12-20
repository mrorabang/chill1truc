---
title: Chill 1 Trúc Studio
emoji: 🎋
colorFrom: green
colorTo: gray
sdk: docker
app_port: 8787
pinned: false
---

# Chill 1 Trúc Studio

Web studio tạo video nhạc chill (YouTube `16:9` / TikTok `9:16`) chạy bằng FastAPI + Pillow + FFmpeg.

## Tính năng
- Upload ảnh tĩnh hoặc clip lặp ngắn (tự loop xuyên suốt video).
- 7 hiệu ứng hình ảnh (`Vintage Film`, `Retro VHS`, `Camcorder 90s` có số giây `HH:MM:SS` đếm nhảy + đèn đỏ `REC` nhấp nháy, `Warm Nostalgia`, `Đêm Mưa Lạnh`, `Lo-fi Dust`).
- Kéo thả trực tiếp **Tiêu đề bài**, **Lyrics** (hỗ trợ `[mm:ss]` LRC), **Danh sách bài**, **Tên kênh**, và **Logo PNG** trên khung xem thử.
- Tự động chuẩn hóa âm lượng (Loudnorm), ghép crossfade và xuất kèm `timestamps.txt`.

## Cấu hình trên Hugging Face Spaces
Vào **Settings → Variables and secrets** của Space và thêm:
- `ADMIN_USER`: tên đăng nhập (mặc định `admin`)
- `ADMIN_PASS`: mật khẩu truy cập web (nếu đặt, toàn bộ web và API sẽ tự bật khóa đăng nhập)
