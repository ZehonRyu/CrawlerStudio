#!/usr/bin/env bash
# 发布一个版本：本地构建 macOS 包，补齐 Windows 包，把说明和资产一起挂到 GitHub Release
#
# 用法：
#   bash tools/release/publish_release.sh v1.0.0
#   bash tools/release/publish_release.sh v1.0.0 --skip-build     # 复用已有 dist_release 产物
#
# 前置：
#   - gh 已登录（gh auth login，需要 repo + workflow 权限）
#   - 目标 tag 已推送到 origin（CI 会在 windows-latest 上构建 win 包并创建 Release）
#
# 为什么 mac 包要本地构建：本仓库的 GitHub macOS runner 不会被分配执行器，
# 提交上去的 job 会直接 cancelled 且没有日志，只能本地出包再上传。

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TAG="${1:-}"
SKIP_BUILD="${2:-}"

if [ -z "$TAG" ]; then
  echo "用法：bash tools/release/publish_release.sh <tag> [--skip-build]"
  exit 1
fi

OUT_DIR="$REPO_ROOT/dist_release"
MAC_ZIP="$OUT_DIR/CrawlerStudio-macOS-arm64.zip"
WIN_ZIP="$OUT_DIR/CrawlerStudio-win-x64.zip"

step() { printf '\n\033[1;36m==> %s\033[0m\n' "$1"; }

step "0/4 检查 gh 登录"
gh auth status >/dev/null 2>&1 || { echo "请先 gh auth login"; exit 1; }

step "1/4 构建 macOS 包"
if [ "$SKIP_BUILD" = "--skip-build" ] && [ -f "$MAC_ZIP" ]; then
  echo "跳过构建，复用 $MAC_ZIP"
else
  bash "$REPO_ROOT/tools/release/build_portable_mac.sh" arm64
fi
[ -f "$MAC_ZIP" ] || { echo "没找到 $MAC_ZIP"; exit 1; }

step "2/4 等 Windows 包（CI 产出）"
if [ -f "$WIN_ZIP" ]; then
  echo "本地已有 $WIN_ZIP"
else
  echo "本地没有 win 包，从当前 Release 拉取（CI 跑完才有）"
  gh release download "$TAG" -p "CrawlerStudio-win-x64.zip" -D "$OUT_DIR" || {
    echo "⚠️  没拿到 win 包，先只发 mac 包；CI 完成后重跑本脚本即可补齐"
  }
fi

step "3/4 上传资产到 Release $TAG"
# gh 会给已存在的同名资产报错，先删掉再传，保证可重复执行
for f in "$MAC_ZIP" "$WIN_ZIP"; do
  [ -f "$f" ] || continue
  name="$(basename "$f")"
  gh release delete-asset "$TAG" "$name" -y >/dev/null 2>&1 || true
  echo "上传 $name ($(du -h "$f" | cut -f1))"
  gh release upload "$TAG" "$f" --clobber
done

step "4/4 完成"
gh release view "$TAG" --json assets,url \
  --template '{{.url}}{{"\n"}}{{range .assets}}  - {{.name}} ({{.size}} bytes){{"\n"}}{{end}}'
