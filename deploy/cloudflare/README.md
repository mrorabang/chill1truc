# Deploy Chill 1 Trúc bằng Cloudflare Named Tunnel + Khóa OTP Email

Chi phí: **\$0/tháng** (cần 1 domain đang quản lý DNS trên Cloudflare). Giữ nguyên tốc độ render **GPU Intel QSV** trên máy của bạn.

## Bước 1 — Chạy script tạo Tunnel (chỉ làm 1 lần)

Mở PowerShell tại máy đang chạy web và chạy:

```powershell
& "d:\Chill 1 Trúc Platform\deploy\cloudflare\setup_named_tunnel.ps1"
```

Script sẽ tự động:
1. Mở trình duyệt cho bạn đăng nhập Cloudflare và chọn domain.
2. Tạo Named Tunnel cố định tên `chill-1-truc`.
3. Tạo file cấu hình `%USERPROFILE%\.cloudflared\config.yml` trỏ về `http://127.0.0.1:8787`.
4. Tạo bản ghi DNS CNAME cho subdomain bạn nhập (ví dụ `studio.yourdomain.com`).

## Bước 2 — Bật khóa OTP Email (Cloudflare Access) cho team 1–3 người

1. Vào **Cloudflare Zero Trust Dashboard**: `https://one.dash.cloudflare.com/`
2. Vào **Access** → **Applications** → **Add an application** → chọn **Self-hosted**.
3. Điền:
   - **Application name:** `Chill 1 Trúc Studio`
   - **Application domain:** subdomain vừa tạo (vd: `studio.yourdomain.com`)
   - **Session duration:** `7 days` (hoặc `24 hours`)
4. Ở bước **Policies**:
   - **Policy name:** `Team Only`
   - **Action:** `Allow`
   - **Include** → chọn **Emails** → nhập 1–3 email được phép vào (email của bạn + bạn bè).
5. Ở bước **Login methods**: đảm bảo bật **One-time PIN**.
6. Bấm **Save application**.

Từ giờ bất kỳ ai vào `https://studio.yourdomain.com` đều phải nhập **mã OTP 6 số gửi về email nằm trong danh sách** mới truy cập được web.

## Bước 3 — Chạy hằng ngày (1 lệnh duy nhất)

```powershell
& "d:\Chill 1 Trúc Platform\deploy\cloudflare\start_production.ps1"
```

Script sẽ tự kiểm tra port `8787`:
- Nếu backend chưa chạy → tự bật `uvicorn` (không reload, tối ưu ổn định).
- Sau đó chạy `cloudflared tunnel --config ... run chill-1-truc`.
- Khi nhấn `Ctrl+C` sẽ tự tắt gọn tiến trình.

## (Tùy chọn) Tự chạy khi mở Windows

Nhấn `Win + R` → gõ `shell:startup` → tạo shortcut trỏ tới:

```text
powershell.exe -WindowStyle Minimized -ExecutionPolicy Bypass -File "d:\Chill 1 Trúc Platform\deploy\cloudflare\start_production.ps1"
```
