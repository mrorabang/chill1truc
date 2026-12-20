$ErrorActionPreference = "Stop"

$RootDir = $PSScriptRoot
$StartScript = Join-Path $RootDir "start.ps1"
$IconPath = Join-Path $RootDir "frontend\favicon.ico"
$DesktopDir = [Environment]::GetFolderPath("Desktop")
$ShortcutPath = Join-Path $DesktopDir "Chill 1 Trúc Studio.lnk"

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = "powershell.exe"
$Shortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Minimized -File `"$StartScript`""
$Shortcut.WorkingDirectory = $RootDir
$Shortcut.Description = "Mo Chill 1 Truc Studio (Local)"
if (Test-Path $IconPath) {
    $Shortcut.IconLocation = "$IconPath,0"
}
$Shortcut.Save()

Write-Host "[OK] Da tao shortcut ngoai Desktop: $ShortcutPath" -ForegroundColor Green
