@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==========================================
echo   Crawler Studio · 本地版 (Windows)
echo ==========================================

py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)" >nul 2>nul
if errorlevel 1 (
  echo [错误] 需要 Python 3.11 或更高版本：https://www.python.org/downloads/windows/
  echo 安装时请勾选 Add python.exe to PATH，然后重新双击本文件。
  pause
  exit /b 1
)

if not exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  if not exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
    echo [错误] 未检测到 Google Chrome：https://www.google.com/chrome/
    echo 爬虫通过系统 Chrome 运行，安装后重新双击本文件即可。
    pause
    exit /b 1
  )
)

if not exist ".venv" (
  echo [1/3] 首次运行：创建虚拟环境...
  py -3 -m venv .venv || (pause & exit /b 1)
)

".venv\Scripts\python.exe" -c "import fastapi, uvicorn, playwright, websockets, openpyxl" >nul 2>nul
if errorlevel 1 (
  echo [2/3] 安装 Python 依赖（首次约需 1~3 分钟）...
  ".venv\Scripts\python.exe" -m pip install --no-input -i https://pypi.tuna.tsinghua.edu.cn/simple -r requirements.txt || (pause & exit /b 1)
) else (
  echo [2/3] 依赖已就绪
)

echo [3/3] 启动本地服务 http://127.0.0.1:8080
echo   登录态保存在本机 browser_data\，采集结果保存在本机 data\，不会上传到任何服务器。
echo   停止服务请按 Ctrl+C。
start "" http://127.0.0.1:8080
".venv\Scripts\python.exe" -m api.main
pause
