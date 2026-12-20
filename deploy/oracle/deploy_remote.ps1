param(
    [Parameter(Mandatory = $true)]
    [string]$ServerIp,

    [Parameter(Mandatory = $true)]
    [string]$SshKey,

    [string]$SshUser = "ubuntu",
    [string]$AdminUser = "admin",
    [string]$AdminPass = ""
)

$ErrorActionPreference = "Stop"
$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path

if (-not (Test-Path $SshKey)) {
    Write-Host "[!] Khong tim thay SSH key tai: $SshKey" -ForegroundColor Red
    exit 1
}

if ([string]::IsNullOrWhiteSpace($AdminPass)) {
    $EnvLocal = Join-Path $RootDir "deploy\cloudflare\auth.env"
    if (Test-Path $EnvLocal) {
        $line = Get-Content $EnvLocal | Where-Object { $_ -like "ADMIN_PASS=*" } | Select-Object -First 1
        if ($line) { $AdminPass = $line.Split("=", 2)[1].Trim() }
    }
}
if ([string]::IsNullOrWhiteSpace($AdminPass)) {
    $bytes = New-Object byte[] 9
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $AdminPass = [Convert]::ToBase64String($bytes).Replace("+", "a").Replace("/", "b").Replace("=", "")
}

$ArchivePath = Join-Path $env:TEMP "chill_1_truc_deploy.tar.gz"
if (Test-Path $ArchivePath) { Remove-Item $ArchivePath -Force }

Write-Host "[1/4] Dong goi source code..." -ForegroundColor Cyan
tar -czf $ArchivePath `
    -C $RootDir `
    --exclude="backend/storage/uploads/*" `
    --exclude="backend/storage/outputs/*" `
    --exclude="backend/storage/jobs/*" `
    --exclude="__pycache__" `
    --exclude=".git" `
    --exclude=".agents" `
    --exclude="deploy/cloudflare/auth.env" `
    Dockerfile .dockerignore docker-compose.yml backend frontend

Write-Host "[2/4] Upload len $SshUser@$ServerIp..." -ForegroundColor Cyan
scp -i $SshKey -o StrictHostKeyChecking=accept-new $ArchivePath "${SshUser}@${ServerIp}:/tmp/chill_1_truc_deploy.tar.gz"
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "[3/4] Cai Docker, mo port 8787 va build container 24/24..." -ForegroundColor Cyan
$RemoteScript = @"
set -e
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
  sudo usermod -aG docker `$USER || true
fi

sudo mkdir -p /opt/chill-1-truc
sudo chown -R `$USER:`$USER /opt/chill-1-truc
tar -xzf /tmp/chill_1_truc_deploy.tar.gz -C /opt/chill-1-truc
rm -f /tmp/chill_1_truc_deploy.tar.gz

cd /opt/chill-1-truc
printf "ADMIN_USER=%s\nADMIN_PASS=%s\n" '$AdminUser' '$AdminPass' > .env

# Open port 8787 in Oracle Ubuntu default iptables
sudo iptables -C INPUT -p tcp --dport 8787 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 6 -p tcp --dport 8787 -j ACCEPT || sudo iptables -I INPUT -p tcp --dport 8787 -j ACCEPT
if command -v netfilter-persistent >/dev/null 2>&1; then
  sudo netfilter-persistent save || true
fi

sudo docker compose up -d --build

# Auto-clean uploaded/output media older than 24h daily at 03:00
(crontab -l 2>/dev/null | grep -v "chill-1-truc/backend/storage"; echo "0 3 * * * find /opt/chill-1-truc/backend/storage/uploads /opt/chill-1-truc/backend/storage/outputs -type f -mtime +1 -delete") | crontab -
"@

$RemoteScript -replace "`r`n", "`n" | ssh -i $SshKey -o StrictHostKeyChecking=accept-new "${SshUser}@${ServerIp}" "bash -s"
if ($LASTEXITCODE -ne 0) { exit 1 }

Remove-Item $ArchivePath -Force -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "=================================================" -ForegroundColor Green
Write-Host "  DEPLOY 24/24 HOAN TAT!" -ForegroundColor Green
Write-Host "  URL      : http://${ServerIp}:8787" -ForegroundColor Yellow
Write-Host "  Username : $AdminUser" -ForegroundColor Yellow
Write-Host "  Password : $AdminPass" -ForegroundColor Yellow
Write-Host "=================================================" -ForegroundColor Green
