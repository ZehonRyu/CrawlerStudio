# Crawler Studio

**中文** | [English](README_en.md) | [Español](README_es.md)

一个用于学习与研究的**多平台内容采集工作台**，提供可视化 WebUI 与命令行两种使用方式，支持小红书、抖音、快手、B 站、微博、贴吧、知乎等平台的公开信息采集。

- **浏览器自动化驱动**：基于 [Playwright](https://playwright.dev/) / CDP 连接真实浏览器，在浏览器上下文中直接获取签名参数，无需逆向 JS 加密算法。
- **开箱即用的 WebUI**：三栏式配置（采集目标 / 登录方式 / 输出与运行）+ 实时日志控制台 + 数据浏览与导出，支持亮 / 暗主题与中英文界面。

| 亮色主题 | 暗色主题 |
| --- | --- |
| ![亮色主题](docs/static/images/ui-light.png) | ![暗色主题](docs/static/images/ui-dark.png) |

## 功能特性

| 平台 | 关键词搜索 | 指定帖子 ID | 二级评论 | 指定创作者主页 | 登录态缓存 | IP 代理池 | 评论词云图 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 小红书 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 抖音 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 快手 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| B 站 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 微博 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 贴吧 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 知乎 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

## 下载安装（不用配环境）

不想折腾 Python / Node？直接下免安装包，解压双击就能用。下载页：**https://crawler.gouhuo.vip/**

| 你的电脑 | 下载哪个文件 |
| --- | --- |
| Mac（Apple Silicon，M1 / M2 / M3 / M4） | [CrawlerStudio-macOS-arm64.zip](https://crawler.gouhuo.vip/CrawlerStudio-macOS-arm64.zip) |
| Mac（Intel 芯片） | 暂未提供，请按下方"快速开始"在本机运行 |
| Windows 10 / 11（64 位） | [CrawlerStudio-win-x64.zip](https://crawler.gouhuo.vip/CrawlerStudio-win-x64.zip) |

- **macOS**：解压后双击 `Crawler Studio.app`。若提示"无法验证开发者"，右键 → 打开 → 再点"打开"。包为 ad-hoc 签名，未做苹果公证。
- **Windows**：解压后双击 `Crawler Studio.exe`。若被 SmartScreen 拦截，点"更多信息"→"仍要运行"。
- 每次启动会自动挑空闲端口并打开浏览器界面，不会和你其他程序抢端口。
- 包内自带 Python 运行时、依赖和已构建前端。抓数据需要浏览器内核，程序优先用你已装的 Chrome / Edge，一个都没有时界面顶部会给一键下载（走国内镜像，约 600MB）。
- 数据目录：macOS `~/Library/Application Support/CrawlerStudio/`，Windows `%LOCALAPPDATA%\CrawlerStudio\`。

## 快速开始（从源码运行）

### 1. 环境要求

- **Python** `>= 3.11`（已在 3.13 下验证），推荐使用 [uv](https://docs.astral.sh/uv/) 管理环境
- **Node.js** `>= 18`：构建 WebUI 所需；抖音、知乎的签名计算也依赖 Node.js
- **Chrome** 浏览器

### 2. 安装 Python 依赖

```shell
git clone https://github.com/ZehonRyu/CrawlerStudio.git
cd CrawlerStudio
uv sync
```

> 默认使用 CDP 模式驱动本机 Chrome，无需额外安装 Playwright 驱动；若在 `config/base_config.py` 中将 `ENABLE_CDP_MODE` 设为 `False`，请再执行 `uv run playwright install`。

### 3. 启动 WebUI

```shell
# 构建前端（产物输出到 api/webui/）
cd webui
npm install
npm run build
cd ..

# 启动后端与静态页面，监听 127.0.0.1:8080
uv run python -m api.main
```

浏览器打开 `http://127.0.0.1:8080` 即可使用。

开发调试时可以前后端分离启动：

```shell
# 终端 1：后端（热重载）
uv run uvicorn api.main:app --port 8080 --reload

# 终端 2：前端（Vite，5173 端口并代理 /api 到 8080）
cd webui && npm install && npm run dev
```

> 首次打开会先展示使用须知，随后自动执行环境检测（调用 `/api/env/check`），检测通过后进入工作台。

### 4. 命令行使用

```shell
# 关键词搜索帖子及评论（会弹出浏览器，用对应 App 扫码登录）
uv run main.py --platform xhs --lt qrcode --type search

# 指定帖子 ID / URL 采集详情及评论
uv run main.py --platform xhs --lt qrcode --type detail --specified_id <帖子URL或ID>

# Cookie 登录
uv run main.py --platform xhs --lt cookie --cookies "<粘贴完整Cookie>" --type search

# 查看全部参数
uv run main.py --help
```

常用参数：`--platform`（平台）、`--lt`（`qrcode` / `cookie`）、`--type`（`search` / `detail` / `creator`）、`--keywords`、`--start`（起始页）、`--get_comment`、`--get_sub_comment`、`--get_media`、`--headless`、`--save_data_option`。更多配置项见 `config/base_config.py`（含中文注释）。

### CDP 模式说明

`config/base_config.py` 中的 `CDP` 相关配置：

- `CDP_CONNECT_EXISTING = False`（默认）：启动一个独立的 Chrome 实例（专用用户目录 + 9222 端口，仅监听 `127.0.0.1`），扫码登录后的登录态会保留在该用户目录中，下次运行可复用。
- `CDP_CONNECT_EXISTING = True`：连接你正在使用的 Chrome。需在 `chrome://inspect/#remote-debugging` 中开启远程调试（或使用 `--remote-debugging-port=9222` 手动启动 Chrome），运行后 60 秒内在弹窗中点击「接受」。

详见 [CDP 模式使用指南](docs/CDP模式使用指南.md)。

## 媒体下载

在 WebUI 中勾选「下载媒体文件」，或命令行使用 `--get_media true`，会在采集的同时把封面、视频、图文图片按帖子聚合下载到本地：

```
data/{platform}/media/{帖子ID}/
├── cover.jpg     # 封面
├── video.mp4     # 视频（B 站为 DASH 合流产物）
├── 001.jpg       # 图文帖图片
└── 001_live.mp4  # 实况照片的随附视频（如有）
```

支持小红书、抖音、快手、B 站、微博；贴吧与知乎的数据结构中没有媒体字段。B 站安装 [ffmpeg](https://ffmpeg.org/) 后可走 DASH 路径获取更高画质，未安装时自动降级为 mp4 直链。下载失败只记录日志，不中断采集。

## 数据保存

支持 CSV、JSON、JSONL、Excel、SQLite、MySQL、MongoDB 等存储方式，详见 [数据存储指南](docs/data_storage_guide.md)。

相关文档：[Excel 导出说明](docs/excel_export_guide.md)、[词云图配置](docs/词云图使用配置.md)、[常见问题](docs/常见问题.md)。

## 目录结构

```
├── api/                 # FastAPI 后端：任务调度、日志 WebSocket、数据接口、WebUI 静态资源
├── webui/               # 前端源码（React + Vite + Tailwind CSS）
├── media_platform/      # 各平台采集实现
├── cmd_arg/             # 命令行参数解析
├── config/              # 全局配置（base_config.py 等）
├── store/               # 数据存储实现
├── tools/               # 浏览器启动、CDP 工具、词云、时间处理等
├── docs/                # 文档与图片资源
├── main.py              # 命令行入口
└── pyproject.toml
```

## 参考与致谢

项目在实现过程中参考、借用了以下公开资料与开源项目，在此致谢：

- **小红书签名**：[Cloxl/xhshow](https://github.com/Cloxl/xhshow)
- **小红书客户端实现**：[ReaJason/xhs](https://github.com/ReaJason/xhs)
- **知乎签名脚本**：[tiam-bloom/zhihuQuestionAnswer](https://github.com/tiam-bloom/zhihuQuestionAnswer)（`libs/zhihu.js` 基于其 `zhihuvmp.js` 修改）
- **短信转发**：[pppscn/SmsForwarder](https://github.com/pppscn/SmsForwarder)（手机号 + 验证码登录方案）
- **内网穿透**：[ngrok 文档](https://ngrok.com/docs/)
- **浏览器自动化**：[Playwright](https://playwright.dev/)

## 使用须知与免责声明

> [!CAUTION]
> 本项目仅供**个人学习与爬虫技术研究**使用，请勿用于任何商业用途或违法活动。

1. 使用本工具即表示你已阅读并同意 [LICENSE](LICENSE) 中的全部条款。
2. 请遵守目标平台的服务条款与 robots 协议，仅采集公开可见的信息，控制请求频率，避免对平台造成干扰。
3. 请勿将采集到的数据用于侵犯他人隐私、知识产权或其他合法权益的场景。
4. 因使用本项目产生的任何法律责任与后果，由使用者自行承担。

## 许可证

本项目遵循 [LICENSE](LICENSE) 中的 **非商业学习使用许可证 1.1（NON-COMMERCIAL LEARNING LICENSE 1.1）**。

本项目基于开源项目 MediaCrawler 改造（重构了 WebUI、界面交互与本地运行方式），原项目版权归其作者所有。按许可证要求，原始版权声明与许可声明完整保留在 `LICENSE` 中。
