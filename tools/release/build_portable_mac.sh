#!/bin/bash
# Crawler Studio · macOS 免安装 App 打包脚本
#
# 用法（在 macOS 上，仓库根目录）：
#   bash tools/release/build_portable_mac.sh            # 按当前机器架构打包
#   bash tools/release/build_portable_mac.sh arm64      # Apple Silicon
#   bash tools/release/build_portable_mac.sh x86_64     # Intel
#
# 产物：dist_release/CrawlerStudio-macOS-<arch>.zip
# 说明：内含独立 Python 运行时 + 全部依赖 + Node + 已构建前端，使用者双击 .app 即可，无需安装任何环境。

set -euo pipefail

ARCH="${1:-$(uname -m)}"
case "$ARCH" in
  arm64)  PY_ARCH="aarch64" ; NODE_ARCH="arm64"  ;;
  x86_64) PY_ARCH="x86_64"  ; NODE_ARCH="x64"    ;;
  *) echo "不支持的架构：$ARCH"; exit 1 ;;
esac

PY_VERSION="3.12.9"
PY_TAG="20250212"
NODE_VERSION="20.18.1"

REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
CACHE="$REPO_ROOT/.release_cache"
STAGE="$REPO_ROOT/.release_stage/mac"
APP="$STAGE/Crawler Studio.app"
RES="$APP/Contents/Resources"
OUT_DIR="$REPO_ROOT/dist_release"

mkdir -p "$CACHE" "$OUT_DIR"

step() { echo; echo "[$1] $2"; }

# ---------------------------------------------------------------- 1. 前端
step 1 "检查前端产物 api/webui"
if [ ! -f "$REPO_ROOT/api/webui/index.html" ]; then
  echo "  未发现 api/webui，开始构建 ..."
  ( cd "$REPO_ROOT/webui" && { [ -d node_modules ] || npm ci; } && npx vite build )
fi
[ -f "$REPO_ROOT/api/webui/index.html" ] || { echo "前端产物缺失，中止"; exit 1; }

# ---------------------------------------------------------------- 2. Python
step 2 "准备独立 Python $PY_VERSION ($PY_ARCH)"
PY_TGZ="$CACHE/cpython-$PY_VERSION-$PY_ARCH.tar.gz"
if [ ! -f "$PY_TGZ" ]; then
  curl -L --fail -m 600 -o "$PY_TGZ" \
    "https://github.com/astral-sh/python-build-standalone/releases/download/$PY_TAG/cpython-$PY_VERSION+$PY_TAG-$PY_ARCH-apple-darwin-install_only.tar.gz"
fi

# ---------------------------------------------------------------- 3. 组装目录
step 3 "组装 App 结构"
rm -rf "$STAGE"
mkdir -p "$APP/Contents/MacOS" "$RES"
tar xzf "$PY_TGZ" -C "$CACHE"
cp -R "$CACHE/python" "$RES/runtime_py_tmp"
mkdir -p "$RES/runtime"
mv "$RES/runtime_py_tmp" "$RES/runtime/python"

# ---------------------------------------------------------------- 4. 依赖
step 4 "安装 Python 依赖（较慢）"
PIP_PY="$RES/runtime/python/bin/python3"
env -u PYTHONPATH -u PYTHONHOME "$PIP_PY" -m pip install --no-compile --no-input \
  -i https://pypi.tuna.tsinghua.edu.cn/simple -r "$REPO_ROOT/requirements.txt" \
  || env -u PYTHONPATH -u PYTHONHOME "$PIP_PY" -m pip install --no-compile --no-input -r "$REPO_ROOT/requirements.txt"

# ---------------------------------------------------------------- 5. Node
step 5 "内置 Node $NODE_VERSION（抖音 / 知乎签名用）"
NODE_TGZ="$CACHE/node-v$NODE_VERSION-darwin-$NODE_ARCH.tar.gz"
if [ ! -f "$NODE_TGZ" ]; then
  curl -L --fail -m 600 -o "$NODE_TGZ" "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-darwin-$NODE_ARCH.tar.gz"
fi
mkdir -p "$RES/runtime/node"
tar xzf "$NODE_TGZ" -C "$CACHE" "node-v$NODE_VERSION-darwin-$NODE_ARCH/bin/node"
cp "$CACHE/node-v$NODE_VERSION-darwin-$NODE_ARCH/bin/node" "$RES/runtime/node/node"
chmod +x "$RES/runtime/node/node"

# ---------------------------------------------------------------- 6. 代码
step 6 "复制运行时代码"
mkdir -p "$RES/app"
for item in api base cache cmd_arg config constant database libs media_downloader \
            media_platform model proxy store tools var.py main.py LICENSE README.md requirements.txt .env.example; do
  [ -e "$REPO_ROOT/$item" ] && cp -R "$REPO_ROOT/$item" "$RES/app/"
done
find "$RES/app" -name "__pycache__" -type d -exec rm -rf {} + 2>/dev/null || true
find "$RES/app" -name "*.pyc" -delete 2>/dev/null || true
rm -rf "$RES/app/tools/release"
mkdir -p "$RES/app/data" "$RES/app/browser_data"

# ---------------------------------------------------------------- 7. 启动器与图标
step 7 "生成启动器 / Info.plist / 图标"
cat > "$APP/Contents/MacOS/CrawlerStudio" <<'LAUNCHER'
#!/bin/bash
set -u
RES="$(cd "$(dirname "$0")/../Resources" && pwd)"
APP="$RES/app"
PY="$RES/runtime/python/bin/python3"
NODE="$RES/runtime/node"
LOG_DIR="$HOME/Library/Logs/CrawlerStudio"
PIDFILE="$LOG_DIR/server.pid"; PORTFILE="$LOG_DIR/port"; LOG="$LOG_DIR/server.log"
mkdir -p "$LOG_DIR"
unset PYTHONPATH PYTHONHOME PYTHONSTARTUP PYTHONEXECUTABLE
export PYTHONNOUSERSITE=1
export PATH="$NODE:$PATH"
# 浏览器内核：优先用系统 Chrome/Edge（零下载）；只有在界面里点「下载内置浏览器」时
# 才会把 Playwright 的 Chromium 装到这个目录，跟着用户账户走，不受 app 只读影响
BROWSER_DIR="$HOME/Library/Application Support/CrawlerStudio/ms-playwright"
mkdir -p "$BROWSER_DIR"
export PLAYWRIGHT_BROWSERS_PATH="$BROWSER_DIR"
say() { osascript -e "display notification \"$2\" with title \"$1\"" >/dev/null 2>&1; }
alert() { osascript -e "display alert \"$1\" message \"$2\" as critical" >/dev/null 2>&1; }
server_alive() {
  [ -f "$PIDFILE" ] || return 1
  local pid; pid="$(cat "$PIDFILE" 2>/dev/null)"
  [ -n "$pid" ] || return 1
  kill -0 "$pid" 2>/dev/null || return 1
  ps -p "$pid" -o command= 2>/dev/null | grep -q "api.main" || return 1
  return 0
}
if server_alive; then
  port="$(cat "$PORTFILE" 2>/dev/null || echo 8080)"
  choice="$(osascript -e 'display dialog "Crawler Studio 已经在后台运行。" buttons {"停止服务", "打开页面"} default button "打开页面" with title "Crawler Studio" with icon note' -e 'button returned of result' 2>/dev/null)"
  if [ "$choice" = "停止服务" ]; then
    pid="$(cat "$PIDFILE")"
    pkill -P "$pid" 2>/dev/null
    kill "$pid" 2>/dev/null
    for _ in 1 2 3 4 5 6; do kill -0 "$pid" 2>/dev/null || break; sleep 0.5; done
    kill -9 "$pid" 2>/dev/null
    rm -f "$PIDFILE" "$PORTFILE"
    say "Crawler Studio" "已停止服务"
  else
    open "http://127.0.0.1:$port/"
  fi
  exit 0
fi
rm -f "$PIDFILE"
port="$("$PY" -c 'import socket
s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()' 2>/dev/null)"
if [ -z "$port" ]; then
  alert "Crawler Studio 启动失败" "内置的 Python 运行时无法执行，可能是文件不完整。请重新解压后再试。"
  exit 1
fi
echo "$port" > "$PORTFILE"
cd "$APP" || exit 1
echo "===== $(date '+%Y-%m-%d %H:%M:%S') 启动，端口 $port =====" >> "$LOG"
PORT="$port" HOST=127.0.0.1 nohup "$PY" -m api.main >> "$LOG" 2>&1 &
pid=$!
echo "$pid" > "$PIDFILE"
ready=0
for _ in $(seq 1 160); do
  if ! kill -0 "$pid" 2>/dev/null; then break; fi
  code="$(curl -s -o /dev/null -m 2 -w "%{http_code}" "http://127.0.0.1:$port/" 2>/dev/null)"
  if [ "$code" = "200" ]; then ready=1; break; fi
  sleep 0.5
done
if [ "$ready" = "1" ]; then
  open "http://127.0.0.1:$port/"
  say "Crawler Studio 已启动" "浏览器打开 http://127.0.0.1:$port/"
else
  tail_txt="$(tail -n 12 "$LOG" 2>/dev/null)"
  [ -z "$tail_txt" ] && tail_txt="没有任何日志输出。"
  alert "Crawler Studio 启动失败" "日志：$LOG
$tail_txt"
  rm -f "$PIDFILE" "$PORTFILE"
fi
LAUNCHER
chmod +x "$APP/Contents/MacOS/CrawlerStudio"

cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CFBundleName</key><string>Crawler Studio</string>
	<key>CFBundleDisplayName</key><string>Crawler Studio</string>
	<key>CFBundleIdentifier</key><string>vip.gouhuo.crawlerstudio</string>
	<key>CFBundleVersion</key><string>1.0.0</string>
	<key>CFBundleShortVersionString</key><string>1.0.0</string>
	<key>CFBundlePackageType</key><string>APPL</string>
	<key>CFBundleSignature</key><string>????</string>
	<key>CFBundleExecutable</key><string>CrawlerStudio</string>
	<key>CFBundleIconFile</key><string>icon.icns</string>
	<key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
	<key>LSMinimumSystemVersion</key><string>11.0</string>
	<key>NSHighResolutionCapable</key><true/>
	<key>LSUIElement</key><false/>
</dict>
</plist>
PLIST

# 图标：优先用仓库里的 icns，其次用 favicon.svg 现场渲染
if [ -f "$REPO_ROOT/tools/release/icon.icns" ]; then
  cp "$REPO_ROOT/tools/release/icon.icns" "$RES/icon.icns"
elif [ -f "$REPO_ROOT/webui/public/favicon.svg" ]; then
  TMPICO="$(mktemp -d)"
  qlmanage -t -s 1024 -o "$TMPICO" "$REPO_ROOT/webui/public/favicon.svg" >/dev/null 2>&1 || true
  PNG="$(ls "$TMPICO"/*.png 2>/dev/null | head -1)"
  if [ -n "$PNG" ]; then
    ICONSET="$TMPICO/icon.iconset"; mkdir -p "$ICONSET"
    for s in 16 32 128 256 512; do
      sips -z $s $s "$PNG" --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
      d=$((s*2)); sips -z $d $d "$PNG" --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
    done
    iconutil -c icns "$ICONSET" -o "$RES/icon.icns" 2>/dev/null || true
  fi
  rm -rf "$TMPICO"
fi

# ---------------------------------------------------------------- 8. 签名与打包
step 8 "ad-hoc 签名并打包"
codesign --force --deep --sign - "$APP" >/dev/null 2>&1 || codesign --force --sign - "$APP"
ZIP="$OUT_DIR/CrawlerStudio-macOS-$ARCH.zip"
rm -f "$ZIP"
ditto -c -k --sequesterRsrc --keepParent "$APP" "$ZIP"

SIZE_MB=$(du -m "$ZIP" | cut -f1)
echo
echo "完成：$ZIP  (${SIZE_MB} MB)"
echo "把这个 zip 传到 GitHub Release / 对象存储，网站上的下载按钮指向它即可。"
