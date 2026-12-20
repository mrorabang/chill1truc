@echo off
pushd "%~dp0"

echo ==============================================
echo   CAI DAT LAN DAU - CHILL 1 TRUC STUDIO
echo ==============================================
echo.

echo [1/3] Cai dat thu vien Python (FastAPI, Pillow, yt-dlp)...
python -m pip install --upgrade pip
python -m pip install -r "backend\requirements.txt"
python -m pip install --upgrade yt-dlp
echo.

echo [2/3] Kiem tra FFmpeg...
where ffmpeg >nul 2>nul
if errorlevel 1 (
    echo [!] Chua co FFmpeg. Dang thu cai bang winget...
    winget install --id Gyan.FFmpeg -e --accept-package-agreements --accept-source-agreements
    echo.
    echo [Luu y] Neu vua cai FFmpeg xong, hay dong cua so nay va mo lai icon ngoai Desktop.
) else (
    echo [OK] FFmpeg da san sang!
)
echo.

echo [3/3] Tao icon Chill 1 Truc Studio ngoai Desktop...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "create_desktop_shortcut.ps1"

echo.
echo ==============================================
echo   HOAN TAT! Nhay dup icon ngoai Desktop de dung.
echo ==============================================
pause
popd
