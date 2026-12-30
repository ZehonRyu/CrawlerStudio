#!/bin/bash
set -e
cd "$(dirname "$0")"

echo "=========================================="
echo "  Crawler Studio · 本地版 (macOS)"
echo "=========================================="

if ! python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)' 2>/dev/null; then
  echo "[错误] 需要 Python 3.11 或更高版本：https://www.python.org/downloads/macos/"
  echo "安装后重新双击本脚本即可。"
  read -r -p "按回车退出..." _
  exit 1
fi

if [ ! -d "/Applications/Google Chrome.app" ]; then
  echo "[错误] 未检测到 Google Chrome：https://www.google.com/chrome/"
  echo "爬虫通过系统 Chrome 运行，安装后重新双击本脚本即可。"
  read -r -p "按回车退出..." _
  exit 1
fi

if [ ! -d ".venv" ]; then
  echo "[1/3] 首次运行：创建虚拟环境..."
  python3 -m venv .venv
fi

if ! .venv/bin/python -c 'import fastapi, uvicorn, playwright, websockets, openpyxl' 2>/dev/null; then
  echo "[2/3] 安装 Python 依赖（首次约需 1~3 分钟）..."
  .venv/bin/python -m pip install --no-input -i https://pypi.tuna.tsinghua.edu.cn/simple -r requirements.txt
else
  echo "[2/3] 依赖已就绪"
fi

echo "[3/3] 启动本地服务 http://127.0.0.1:8080"
echo "  登录态保存在本机 browser_data/，采集结果保存在本机 data/，不会上传到任何服务器。"
echo "  停止服务请按 Ctrl+C。"
(sleep 2 && open http://127.0.0.1:8080) >/dev/null 2>&1 &
exec .venv/bin/python -m api.main
