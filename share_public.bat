@echo off
title SEATRON Public Web Share
cd /d "%~dp0"
where cloudflared >nul 2>nul
if errorlevel 1 (
  echo Cloudflare Tunnel ^(cloudflared^) is not installed yet.
  echo Installing via winget...
  winget install --id Cloudflare.cloudflared -e --accept-package-agreements --accept-source-agreements
)
echo Starting SEATRON server in background...
start "SEATRON Server" /min py -u server.py
timeout /t 2 /nobreak >nul
echo Creating your public HTTPS link usable from ANY computer...
cloudflared tunnel --url http://127.0.0.1:8765
pause
