# Deploy Chill 1 Trúc chạy 24/24 trên VPS Linux (Ubuntu 22.04/24.04)

## 1. Cấu hình VPS gợi ý
- **Tối thiểu (2–4 người dùng):** 2 vCPU, 4 GB RAM, 40–60 GB SSD (khoảng **\$5–\$10/tháng** — Hetzner CX22/CX32, Vultr, DigitalOcean, hoặc VPS VN).
- **Lưu ý tốc độ render:** VPS giá rẻ không có GPU nên FFmpeg sẽ tự chuyển sang **CPU `libx264`**. Video 4–5 phút 1080p sẽ mất khoảng **2–4 phút** (lâu hơn GPU Intel QSV trên máy nhà, nhưng online 24/7 và tải file nhanh).

## 2. Đưa code lên VPS & chạy 24/24

```bash
# Cài Docker (nếu VPS chưa có)
curl -fsSL https://get.docker.com | sh

# Clone hoặc upload thư mục project vào /opt/chill-1-truc
cd /opt/chill-1-truc

# Tạo file mật khẩu .env
cat <<EOF > .env
ADMIN_USER=admin
ADMIN_PASS=MatKhauManhCuaBro123
EOF

# Build và chạy nền 24/24 (tự bật lại khi VPS reboot)
docker compose up -d --build
```

Sau khi chạy xong, mở trình duyệt vào:
- `http://IP_CUA_VPS:8787` (nếu chưa gắn domain).

## 3. Tự dọn file rác để không đầy ổ cứng VPS

Thêm cron job xóa file upload/output cũ hơn 24 giờ lúc 3h sáng mỗi ngày:

```bash
(crontab -l 2>/dev/null; echo "0 3 * * * find /opt/chill-1-truc/backend/storage/uploads /opt/chill-1-truc/backend/storage/outputs -type f -mtime +1 -delete") | crontab -
```

## 4. (Tùy chọn) Gắn domain HTTPS miễn phí
Sau khi có tên miền, cài **Caddy** hoặc **Cloudflare Tunnel** trỏ về `http://127.0.0.1:8787` để có khóa xanh `https://`.
