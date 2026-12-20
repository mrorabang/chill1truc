# Deploy Chill 1 Trúc 24/24 trên Oracle Cloud Always Free

## Bước 1 — Tạo VM Ubuntu miễn phí (Always Free)
1. Vào Oracle Cloud Console → **Compute** → **Instances** → **Create instance**.
2. Chọn:
   - **Image:** `Ubuntu 22.04` hoặc `Ubuntu 24.04` (aarch64 nếu chọn ARM).
   - **Shape:** `VM.Standard.A1.Flex` (Ampere ARM) — chọn **2–4 OCPUs**, **12–24 GB RAM**, đánh dấu *Always Free-eligible*.
   - **Boot volume:** `50–100 GB`.
   - **SSH key:** Tải file private key (`.key`) về máy Windows của bạn (vd: `C:\Users\P52\Downloads\ssh-key.key`).
3. Bấm **Create** và copy **Public IP address** của máy ảo.

## Bước 2 — Mở port `8787` trên Oracle Firewall (VCN Security List)
1. Trong trang Instance vừa tạo → bấm vào **Subnet** → bấm vào **Default Security List**.
2. Chọn **Add Ingress Rules**:
   - **Source CIDR:** `0.0.0.0/0`
   - **IP Protocol:** `TCP`
   - **Destination Port Range:** `8787`
   - Bấm **Add Ingress Rules**.

## Bước 3 — Deploy tự động bằng 1 lệnh PowerShell
Chạy lệnh sau trên máy Windows (thay IP và đường dẫn file `.key` của bạn):

```powershell
& "d:\Chill 1 Trúc Platform\deploy\oracle\deploy_remote.ps1" -ServerIp "IP_VPS" -SshKey "C:\Users\P52\Downloads\ssh-key.key"
```

Script sẽ tự động:
1. Đóng gói code (bỏ qua file tạm/nhạc cũ) và đẩy lên `/opt/chill-1-truc`.
2. Cài Docker & Docker Compose (nếu chưa có).
3. Mở port `8787` trên `iptables` mặc định của Oracle Ubuntu.
4. Build & chạy container `chill-1-truc` 24/24 (`restart: unless-stopped`).
5. Thêm cron job tự xóa file upload/output cũ hơn 24h lúc 3h sáng.

Xong mở trình duyệt vào: **`http://IP_VPS:8787`**!
