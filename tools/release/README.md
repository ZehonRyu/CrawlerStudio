# 发布：把源码变成「下载就能跑」的包

访客拿到的通常只是 GitHub 源码，双击跑不起来。原因不是他笨，是三件事没被包进去：

1. **前端产物不在仓库里**：`api/webui/` 被 `.gitignore` 忽略，`python -m api.main` 起来后根路径只返回
   `{"note": "WebUI not found, please build it first..."}`，看上去就是「打开了但一片空白」。
2. **Python 环境和依赖**：pandas / opencv / matplotlib 加起来几百 MB，让访客自己 `pip install` 很容易失败。
3. **Chrome 必须存在**：采集走 CDP 控制本机浏览器，没有 Chrome/Edge 直接报错；抖音 / 知乎的签名还要 Node。

`start_win.bat` / `start_mac.command` 只解决了第 2 步的一部分，前两关还在。

## 这个目录提供什么

| 文件 | 用途 |
|---|---|
| `build_portable_mac.sh` | 在 macOS 上打「双击即用」的 `.app`（独立 Python + 依赖 + Node + 前端 + 图标 + 签名） |
| `build_portable_win.ps1` | 在 Windows 上打「解压即用」的 zip |
| `icon.icns` | macOS 图标（由 `webui/public/favicon.svg` 生成） |
| `../../.github/workflows/release-portable.yml` | 打 tag 时 GitHub Actions 自动出 Windows 包并挂 Release |

产物：

- `dist_release/CrawlerStudio-macOS-arm64.zip`（约 300MB）
- `dist_release/CrawlerStudio-win-x64.zip` / `-lite.zip`

## macOS

```bash
bash tools/release/build_portable_mac.sh          # 按当前机器架构
bash tools/release/build_portable_mac.sh x86_64   # 给 Intel Mac
```

使用者：解压 → 双击 `Crawler Studio.app` → 浏览器自动打开。
再点一次图标会问「打开页面 / 停止服务」。

**注意架构**：arm64 包在 Intel Mac 上跑不了，反之亦然。两个都要覆盖就各打一次。

**Gatekeeper**：App 是 ad-hoc 签名，不是 Apple 开发者签名。首次打开若提示
「无法打开，因为无法验证开发者」→ 右键 → 打开 → 再点「打开」；或到
系统设置 → 隐私与安全性 → 「仍要打开」。

## Windows

```powershell
powershell -ExecutionPolicy Bypass -File tools\release\build_portable_win.ps1
powershell -ExecutionPolicy Bypass -File tools\release\build_portable_win.ps1 -Lite
```

## 发版流程

**成品不进 GitHub**（版本库和 Release 都不放），统一发到自己的服务器 `crawler.gouhuo.vip`：

```bash
bash tools/release/publish_to_server.sh              # 构建 mac 包 + 上传两个 zip
bash tools/release/publish_to_server.sh --skip-build # 复用 dist_release 里已有的产物
```

脚本会 scp 到 `gouhuo-ecs:/home/admin/crawler-site/`，落地页与下载链接就在那个目录里。
Windows 包由 CI 在 `windows-latest` 上构建，产物只作为 workflow artifact（需登录、14 天过期），
要发布就下载下来放进 `dist_release/`，再跑上面的脚本。

**macOS 为什么不走 CI**：本仓库的 GitHub macOS runner 不会被分配执行器，job 提交后直接
`cancelled`，连日志都不生成（Actions 日志接口返回 BlobNotFound）。所以 `.github/workflows/release-portable.yml`
只保留 `build-windows` 一个 job，mac 包在 Apple Silicon 机器上本地构建。

下载地址：

- macOS（Apple Silicon）：`https://crawler.gouhuo.vip/CrawlerStudio-macOS-arm64.zip`
- Windows 64 位：`https://crawler.gouhuo.vip/CrawlerStudio-win-x64.zip`
- 落地页：`https://crawler.gouhuo.vip/`（Caddy 配置在服务器 `/etc/caddy/crawler-studio.conf`，root 指向 `crawler-site`）

## 用户侧数据位置

| 平台 | 登录态 / 数据 | 日志 |
|---|---|---|
| macOS | App 内 `Contents/Resources/app/browser_data`、`data` | `~/Library/Logs/CrawlerStudio/server.log` |
| Windows | 包内 `browser_data\`、`data\` | 包内 `logs\server.log` |

macOS 包必须整体保留在可写位置（下载目录即可，别放 `/Applications` 后手工 chmod）。

## 注意

- 前端产物是构建时注入的，改了 `webui/src` 必须重新打包。
- Windows 包不能放 `C:\Program Files`（只读），启动器会提示。
- 内嵌 Python 是 relocatable 的，路径可以随意搬动，不要单独移动里面的 `runtime`。

## 浏览器内核策略（重要）

包里**不内置** Chromium（省 150MB+），运行期按优先级找浏览器：

1. 系统 Chrome（`channel="chrome"`）
2. 系统 Edge（`channel="msedge"`）
3. 前两者都没有 → 界面上出现黄色横幅，用户点「下载内置浏览器」，
   后端跑 `python -m playwright install chromium`，装到：
   - macOS：`~/Library/Application Support/CrawlerStudio/ms-playwright`
   - Windows：`%LOCALAPPDATA%\CrawlerStudio\ms-playwright`

下载源默认走 npmmirror（`cdn.npmmirror.com/binaries/playwright`），失败自动回退两个备用源。
实现见 `browser_env.py`；探测接口 `GET /api/system/browser`，安装 `POST /api/system/browser/install`。

调试时可强制指定：`CRAWLER_BROWSER_CHANNEL=chrome|msedge|bundled` 启动服务。
