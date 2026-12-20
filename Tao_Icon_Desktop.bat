@echo off
pushd "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "create_desktop_shortcut.ps1"
echo.
pause
popd
