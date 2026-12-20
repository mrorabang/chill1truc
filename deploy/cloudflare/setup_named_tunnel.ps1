$ErrorActionPreference = "Stop"

$TunnelName = "chill-1-truc"
$CfDir = Join-Path $env:USERPROFILE ".cloudflared"
$CertPath = Join-Path $CfDir "cert.pem"
$ConfigPath = Join-Path $CfDir "config.yml"

# 1. Verify cloudflared
if (-not (Get-Command "cloudflared" -ErrorAction SilentlyContinue)) {
    Write-Host "[!] Khong tim thay cloudflared. Cai dat bang: winget install Cloudflare.cloudflared" -ForegroundColor Red
    exit 1
}

# 2. Login once to Cloudflare (opens browser)
if (-not (Test-Path $CertPath)) {
    Write-Host "=== Buoc 1/4: Dang nhap Cloudflare (chon domain ban muon dung) ===" -ForegroundColor Cyan
    cloudflared tunnel login
    if ($LASTEXITCODE -ne 0) { exit 1 }
} else {
    Write-Host "[OK] Da co cert.pem tai $CertPath" -ForegroundColor Green
}

# 3. Create or reuse named tunnel
Write-Host "=== Buoc 2/4: Khoi tao Named Tunnel '$TunnelName' ===" -ForegroundColor Cyan
$ExistingJson = cloudflared tunnel list --output json | ConvertFrom-Json
$Found = $ExistingJson | Where-Object { $_.name -eq $TunnelName } | Select-Object -First 1

if ($null -eq $Found) {
    cloudflared tunnel create $TunnelName
    if ($LASTEXITCODE -ne 0) { exit 1 }
    $ExistingJson = cloudflared tunnel list --output json | ConvertFrom-Json
    $Found = $ExistingJson | Where-Object { $_.name -eq $TunnelName } | Select-Object -First 1
}

$TunnelId = $Found.id
$CredFile = Join-Path $CfDir "$TunnelId.json"
Write-Host "[OK] Tunnel ID: $TunnelId" -ForegroundColor Green

# 4. Ask for subdomain/hostname
$Hostname = Read-Host "Nhap subdomain muon dung (vd: studio.chill1truc.com)"
$Hostname = $Hostname.Trim()
if ([string]::IsNullOrWhiteSpace($Hostname)) {
    Write-Host "[!] Hostname khong duoc de trong." -ForegroundColor Red
    exit 1
}

# 5. Write config.yml
Write-Host "=== Buoc 3/4: Ghi config.yml ===" -ForegroundColor Cyan
$Yaml = @"
tunnel: $TunnelId
credentials-file: $CredFile

ingress:
  - hostname: $Hostname
    service: http://127.0.0.1:8787
    originRequest:
      noTLSVerify: true
      connectTimeout: 30s
  - service: http_status:404
"@
Set-Content -Path $ConfigPath -Value $Yaml -Encoding UTF8
Write-Host "[OK] Da luu $ConfigPath" -ForegroundColor Green

# 6. Route DNS
Write-Host "=== Buoc 4/4: Tro DNS CNAME cho $Hostname ===" -ForegroundColor Cyan
cloudflared tunnel route dns $TunnelName $Hostname
if ($LASTEXITCODE -ne 0) {
    Write-Host "[!] Neu DNS da ton tai, hay kiem tra lai ban ghi CNAME trong Cloudflare Dashboard." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "HOAN TAT SETUP TUNNEL!" -ForegroundColor Green
Write-Host "1) Chay server + tunnel bang:" -ForegroundColor White
Write-Host "   & `"d:\Chill 1 Trúc Platform\deploy\cloudflare\start_production.ps1`"" -ForegroundColor Yellow
Write-Host "2) Bat khoa OTP Email (Cloudflare Access) cho: https://$Hostname" -ForegroundColor White
Write-Host "   Xem chi tiet trong deploy\cloudflare\README.md" -ForegroundColor Gray
