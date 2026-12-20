$ErrorActionPreference = "Stop"

$RootDir = $PSScriptRoot
$DesktopDir = [Environment]::GetFolderPath("Desktop")
$DateTag = Get-Date -Format "yyyyMMdd"
$ZipName = "Chill_1_Truc_Studio_$DateTag.zip"
$OutputZip = Join-Path $DesktopDir $ZipName
$StageRoot = Join-Path $env:TEMP "Chill_1_Truc_Pack_Stage"
$StageApp = Join-Path $StageRoot "Chill_1_Truc_Platform"

if (Test-Path $StageRoot) { Remove-Item $StageRoot -Recurse -Force }
New-Item -ItemType Directory -Force -Path $StageApp | Out-Null

Write-Host "[1/3] Sao chep source code sach (bo qua file tam/nhac/video cu)..." -ForegroundColor Cyan

# Copy top-level files
$TopFiles = @(
    "start.ps1",
    "Start_Chill_1_Truc.bat",
    "create_desktop_shortcut.ps1",
    "Tao_Icon_Desktop.bat",
    "Cai_Dat_Lan_Dau.bat",
    "HUONG_DAN.txt",
    "README.md"
)
foreach ($f in $TopFiles) {
    $src = Join-Path $RootDir $f
    if (Test-Path $src) {
        Copy-Item -Path $src -Destination (Join-Path $StageApp $f) -Force
    }
}

# Copy frontend completely
Copy-Item -Path (Join-Path $RootDir "frontend") -Destination (Join-Path $StageApp "frontend") -Recurse -Force

# Copy backend without __pycache__ and without old uploaded/rendered media
$StageBackend = Join-Path $StageApp "backend"
New-Item -ItemType Directory -Force -Path $StageBackend | Out-Null
Copy-Item -Path (Join-Path $RootDir "backend\app.py") -Destination (Join-Path $StageBackend "app.py") -Force
Copy-Item -Path (Join-Path $RootDir "backend\requirements.txt") -Destination (Join-Path $StageBackend "requirements.txt") -Force
Copy-Item -Path (Join-Path $RootDir "backend\assets") -Destination (Join-Path $StageBackend "assets") -Recurse -Force
Copy-Item -Path (Join-Path $RootDir "backend\engine") -Destination (Join-Path $StageBackend "engine") -Recurse -Force

# Remove any __pycache__ inside copied folders
Get-ChildItem -Path $StageApp -Directory -Recurse -Filter "__pycache__" | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue

# Create clean empty storage folders
foreach ($sub in @("uploads", "outputs", "jobs")) {
    New-Item -ItemType Directory -Force -Path (Join-Path $StageBackend "storage\$sub") | Out-Null
}

Write-Host "[2/3] Nen thanh file zip ngoai Desktop..." -ForegroundColor Cyan
if (Test-Path $OutputZip) { Remove-Item $OutputZip -Force }
Compress-Archive -Path $StageApp -DestinationPath $OutputZip -CompressionLevel Optimal

Write-Host "[3/3] Don thu muc tam..." -ForegroundColor Cyan
Remove-Item $StageRoot -Recurse -Force -ErrorAction SilentlyContinue

$SizeMB = [math]::Round((Get-Item $OutputZip).Length / 1MB, 2)
Write-Host ""
Write-Host "=================================================" -ForegroundColor Green
Write-Host "  DONG GOI XONG! ($SizeMB MB)" -ForegroundColor Green
Write-Host "  File zip: $OutputZip" -ForegroundColor Yellow
Write-Host "=================================================" -ForegroundColor Green
