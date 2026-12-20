$ErrorActionPreference = "Stop"

$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$BackendDir = Join-Path $RootDir "backend"
$CfConfig = Join-Path $env:USERPROFILE ".cloudflared\config.yml"

if (-not (Test-Path $CfConfig)) {
    Write-Host "[!] Chua co $CfConfig." -ForegroundColor Red
    Write-Host "Hay chay truoc: & `"$PSScriptRoot\setup_named_tunnel.ps1`"" -ForegroundColor Yellow
    exit 1
}

# Start FastAPI backend if port 8787 is not already listening
$PortBusy = Get-NetTCPConnection -LocalPort 8787 -State Listen -ErrorAction SilentlyContinue
$BackendProc = $null

if ($null -eq $PortBusy) {
    Write-Host "[1/2] Khoi dong Chill 1 Truc Backend (http://127.0.0.1:8787)..." -ForegroundColor Cyan
    $BackendProc = Start-Process -FilePath "python" `
        -ArgumentList "-m", "uvicorn", "app:app", "--host", "127.0.0.1", "--port", "8787" `
        -WorkingDirectory $BackendDir `
        -PassThru `
        -NoNewWindow
    Start-Sleep -Seconds 2
} else {
    Write-Host "[1/2] Backend da dang chay san tren port 8787." -ForegroundColor Green
}

try {
    Write-Host "[2/2] Khoi dong Cloudflare Named Tunnel 'chill-1-truc'..." -ForegroundColor Cyan
    cloudflared tunnel --config $CfConfig run chill-1-truc
} finally {
    if ($null -ne $BackendProc -and -not $BackendProc.HasExited) {
        Write-Host "Dang tat Backend..." -ForegroundColor Gray
        Stop-Process -Id $BackendProc.Id -Force -ErrorAction SilentlyContinue
    }
}
