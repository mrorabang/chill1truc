$ErrorActionPreference = "Stop"
$BackendDir = Join-Path $PSScriptRoot "backend"

Write-Host "Starting Chill 1 Truc Studio at http://127.0.0.1:8787 ..." -ForegroundColor Green
Start-Process "http://127.0.0.1:8787"
Set-Location -Path $BackendDir
python -m uvicorn app:app --host 127.0.0.1 --port 8787
