#!/usr/bin/env bash
# 把打好的成品送到自己的服务器（GitHub 只放代码，不放安装包）
#
# 用法：
#   bash tools/release/publish_to_server.sh            # 构建 mac 包 + 上传 mac/win 两个 zip
#   bash tools/release/publish_to_server.sh --skip-build   # 复用 dist_release 里已有的产物
#
# 目标：gouhuo-ecs:/home/admin/crawler-site/  （对外 https://crawler.gouhuo.vip/）
# 前置：本机 ~/.ssh/config 里已有 gouhuo-ecs 别名，且 dist_release 里有对应 zip
#
# 为什么 mac 包要本地构建：本仓库的 GitHub macOS runner 不会被分配执行器，
# 提交上去的 job 会直接 cancelled 且没有日志，只能本地出包再上传。

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
REMOTE="gouhuo-ecs"
REMOTE_DIR="/home/admin/crawler-site"
OUT_DIR="$REPO_ROOT/dist_release"
SKIP_BUILD="${1:-}"

MAC_ZIP="$OUT_DIR/CrawlerStudio-macOS-arm64.zip"
WIN_ZIP="$OUT_DIR/CrawlerStudio-win-x64.zip"

step() { printf '\n\033[1;36m==> %s\033[0m\n' "$1"; }

step "0/4 检查服务器连通"
ssh -o ConnectTimeout=10 -o BatchMode=yes "$REMOTE" "test -d $REMOTE_DIR" \
  || { echo "连不上 $REMOTE 或目录不存在：$REMOTE_DIR"; exit 1; }

step "1/4 构建 macOS 包"
if [ "$SKIP_BUILD" = "--skip-build" ] && [ -f "$MAC_ZIP" ]; then
  echo "跳过构建，复用 $MAC_ZIP"
else
  bash "$REPO_ROOT/tools/release/build_portable_mac.sh" arm64
fi
[ -f "$MAC_ZIP" ] || { echo "没找到 $MAC_ZIP"; exit 1; }

step "2/4 检查 Windows 包"
if [ -f "$WIN_ZIP" ]; then
  echo "本地已有 $WIN_ZIP"
else
  echo "⚠️  $OUT_DIR 里没有 win 包："
  echo "   - 手动构建：windows 机器上跑 tools/release/build_portable_win.ps1"
  echo "   - 或从 CI 的 artifact 下载（Actions → 打包 Windows 免安装版 → 产物）"
  echo "   本次只上传 mac 包。"
fi

step "3/4 上传到 $REMOTE:$REMOTE_DIR"
for f in "$MAC_ZIP" "$WIN_ZIP"; do
  [ -f "$f" ] || continue
  echo "上传 $(basename "$f") ($(du -h "$f" | cut -f1))"
  # 服务器上没有 rsync，用 scp；大文件慢，耐心等
  scp -q "$f" "$REMOTE:$REMOTE_DIR/"
done

step "4/4 校验"
ssh "$REMOTE" "cd $REMOTE_DIR && ls -l *.zip"
echo
echo "下载地址："
echo "  Mac（Apple Silicon）: https://crawler.gouhuo.vip/CrawlerStudio-macOS-arm64.zip"
echo "  Windows 64 位      : https://crawler.gouhuo.vip/CrawlerStudio-win-x64.zip"
