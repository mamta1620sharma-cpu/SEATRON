@echo off
title SEATRON Independent AI Voice Assistant
cd /d "%~dp0"
echo Starting SEATRON server at http://127.0.0.1:8765 ...
start "SEATRON Server" /min py -u server.py
timeout /t 2 /nobreak >nul
start "" msedge --app="http://127.0.0.1:8765" 2>nul || start "" "http://127.0.0.1:8765"
