@echo off
chcp 65001 >nul
cd /d %~dp0
echo Starting Crawler Studio on http://127.0.0.1:8080 ...
".venv\Scripts\python.exe" -m api.main
pause
