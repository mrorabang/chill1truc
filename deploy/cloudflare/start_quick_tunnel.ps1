$ErrorActionPreference = "Stop"

$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$BackendDir = Join-Path $RootDir "backend"
$EnvFile = Join-Path $PSScriptRoot "auth.env"

# Load or create auth.env (so user can customize username/password anytime)
if (-not (Test-Path $EnvFile)) {
    $RandBytes = New-Object byte[] 9
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($RandBytes)
    $GenPass = [Convert]::ToBase64String($RandBytes).Replace("+", "a").Replace("/", "b").Replace("=", "")
    @(
        "ADMIN_USER=admin"
        "ADMIN_PASS=$GenPass"
    ) | Set-Content -Path $EnvFile -Encoding UTF8
    Write-Host "[OK] Da tao mat khau moi tai $EnvFile" -ForegroundColor Green
}

Get-Content $EnvFile | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
        $k, $v = $line.Split("=", 2)
        Set-Item -Path "Env:$($k.Trim())" -Value $v.Trim()
    }
}

Write-Host "=================================================" -ForegroundColor DarkGray
Write-Host "  Tai khoan : $env:ADMIN_USER" -ForegroundColor Yellow
Write-Host "  Mat khau  : $env:ADMIN_PASS" -ForegroundColor Yellow
Write-Host "  (Sua trong deploy\cloudflare\auth.env neu muon)" -ForegroundColor Gray
Write-Host "=================================================" -ForegroundColor DarkGray

# Restart uvicorn on port 8787 with auth env loaded
$Existing = Get-NetTCPConnection -LocalPort 8787 -State Listen -ErrorAction SilentlyContinue
if ($Existing) {
    $Existing | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object {
        Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue
    }
    Start-Sleep -Seconds 1
}

Write-Host "[1/2] Khoi dong Backend co khoa mat khau..." -ForegroundColor Cyan
$BackendProc = Start-Process -FilePath "python" `
    -ArgumentList "-m", "uvicorn", "app:app", "--host", "127.0.0.1", "--port", "8787" `
    -WorkingDirectory $BackendDir `
    -PassThru `
    -NoNewWindow
Start-Sleep -Seconds 2

try {
    Write-Host "[2/2] Dang mo Cloudflare Quick Tunnel..." -ForegroundColor Cyan
    cloudflared tunnel --url http://127.0.0.1:8787
} finally {
    if ($null -ne $BackendProc -and -not $BackendProc.HasExited) {
        Stop-Process -Id $BackendProc.Id -Force -ErrorAction SilentlyContinue
    }
}
