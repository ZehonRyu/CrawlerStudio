#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

echo "=========================================="
echo "  Crawler Studio · 本地版"
echo "=========================================="

if ! python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)' 2>/dev/null; then
  echo "[错误] 需要 Python 3.11 或更高版本"
  exit 1
fi

if ! command -v google-chrome >/dev/null 2>&1 && ! command -v google-chrome-stable >/dev/null 2>&1; then
  echo "[错误] 未检测到 Google Chrome / google-chrome-stable，请先安装"
  exit 1
fi

if [ ! -d ".venv" ]; then
  echo "[1/3] 首次运行：创建虚拟环境..."
  python3 -m venv .venv
fi

if ! .venv/bin/python -c 'import fastapi, uvicorn, playwright, websockets, openpyxl' 2>/dev/null; then
  echo "[2/3] 安装 Python 依赖..."
  .venv/bin/python -m pip install --no-input -i https://pypi.tuna.tsinghua.edu.cn/simple -r requirements.txt
else
  echo "[2/3] 依赖已就绪"
fi

echo "[3/3] 启动本地服务 http://127.0.0.1:8080"
echo "  登录态与采集结果全部保存在本机，按 Ctrl+C 停止。"
if command -v xdg-open >/dev/null 2>&1; then
  (sleep 2 && xdg-open http://127.0.0.1:8080) >/dev/null 2>&1 &
fi
exec .venv/bin/python -m api.main
