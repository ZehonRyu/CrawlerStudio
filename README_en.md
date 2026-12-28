# Crawler Studio

A multi-platform content collection workspace for learning and research, available as both a visual WebUI and a command-line tool. It supports public data collection from Xiaohongshu, Douyin, Kuaishou, Bilibili, Weibo, Tieba and Zhihu.

[中文](README.md) | **English** | [Español](README_es.md)

- **Browser automation driven**: uses [Playwright](https://playwright.dev/) / CDP against a real browser to obtain signing parameters in the page context — no JS reverse engineering required.
- **Batteries-included WebUI**: three-column configuration (target / sign-in / output & runtime), a live log console, and data browsing with export. Ships with light & dark themes and a Chinese / English interface.

| Light | Dark |
| --- | --- |
| ![Light theme](docs/static/images/ui-light.png) | ![Dark theme](docs/static/images/ui-dark.png) |

## Features

| Platform | Keyword search | Post IDs | Sub-comments | Creator profile | Session cache | IP proxy pool | Comment word cloud |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Xiaohongshu | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Douyin | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Kuaishou | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Bilibili | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Weibo | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Tieba | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Zhihu | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

## Quick start

### 1. Requirements

- **Python** `>= 3.11` (verified on 3.13); [uv](https://docs.astral.sh/uv/) is recommended for environment management
- **Node.js** `>= 18` — required to build the WebUI; Douyin and Zhihu signature calculation also needs Node.js
- **Chrome** browser

### 2. Install Python dependencies

```shell
git clone https://github.com/ZehonRyu/CrawlerStudio.git
cd CrawlerStudio
uv sync
```

> The default CDP mode drives your local Chrome, so no Playwright browser download is needed. If you set `ENABLE_CDP_MODE = False` in `config/base_config.py`, run `uv run playwright install` first.

### 3. Start the WebUI

```shell
# Build the frontend (output goes to api/webui/)
cd webui
npm install
npm run build
cd ..

# Start the API server and serve the built UI on 127.0.0.1:8080
uv run python -m api.main
```

Open `http://127.0.0.1:8080` in your browser.

For frontend development, run the two processes separately:

```shell
# Terminal 1: backend with hot reload
uv run uvicorn api.main:app --port 8080 --reload

# Terminal 2: Vite dev server on 5173, proxying /api to 8080
cd webui && npm install && npm run dev
```

> On first visit you will see the usage notice, followed by an automatic environment check (`/api/env/check`). Once it passes you land in the workspace.

### 4. Command line usage

```shell
# Search posts and comments by keyword (a browser window opens for QR sign-in)
uv run main.py --platform xhs --lt qrcode --type search

# Collect a specific post's detail and comments by ID / URL
uv run main.py --platform xhs --lt qrcode --type detail --specified_id <post URL or ID>

# Cookie sign-in
uv run main.py --platform xhs --lt cookie --cookies "<your cookie string>" --type search

# Show all options
uv run main.py --help
```

Common flags: `--platform`, `--lt` (`qrcode` / `cookie`), `--type` (`search` / `detail` / `creator`), `--keywords`, `--start`, `--get_comment`, `--get_sub_comment`, `--get_media`, `--headless`, `--save_data_option`. See `config/base_config.py` (comments in Chinese) for the full configuration.

### CDP mode

CDP-related settings in `config/base_config.py`:

- `CDP_CONNECT_EXISTING = False` (default): launches a dedicated Chrome instance (separate profile, port 9222 bound to `127.0.0.1` only). The session after QR sign-in is kept in that profile and reused on the next run.
- `CDP_CONNECT_EXISTING = True`: connects to the Chrome you are already using. Enable remote debugging at `chrome://inspect/#remote-debugging` (or start Chrome with `--remote-debugging-port=9222`), then accept the confirmation dialog within 60 seconds after launching a crawl.

See the [CDP guide](docs/CDP模式使用指南.md) (Chinese) for details.

## Media download

Tick "Download media" in the WebUI, or pass `--get_media true` on the command line, to save covers, videos and image-post pictures locally, grouped by post:

```
data/{platform}/media/{post_id}/
├── cover.jpg     # cover
├── video.mp4     # video (DASH muxed output for Bilibili)
├── 001.jpg       # image post picture
└── 001_live.mp4  # live-photo companion video (if any)
```

Supported on Xiaohongshu, Douyin, Kuaishou, Bilibili and Weibo; Tieba and Zhihu have no media fields. Install [ffmpeg](https://ffmpeg.org/) for higher-quality Bilibili DASH streams; without it the downloader falls back to direct mp4 URLs. Media failures are logged and never abort the crawl.

## Data storage

CSV, JSON, JSONL, Excel, SQLite, MySQL and MongoDB are supported — see the [data storage guide](docs/data_storage_guide.md) (Chinese).

More docs: [Excel export](docs/excel_export_guide.md), [word cloud](docs/词云图使用配置.md), [FAQ](docs/常见问题.md) (Chinese).

## Project layout

```
├── api/                 # FastAPI backend: task runner, log WebSocket, data endpoints, WebUI static files
├── webui/               # Frontend source (React + Vite + Tailwind CSS)
├── media_platform/      # Per-platform collectors
├── cmd_arg/             # CLI argument parsing
├── config/              # Configuration (base_config.py, etc.)
├── store/               # Storage backends
├── tools/               # Browser launcher, CDP helpers, word cloud, time utils
├── docs/                # Documentation and images
├── main.py              # CLI entry point
└── pyproject.toml
```

## References & credits

The implementation borrows ideas and code from the following public resources and open-source projects:

- **Xiaohongshu signing**: [Cloxl/xhshow](https://github.com/Cloxl/xhshow)
- **Xiaohongshu client**: [ReaJason/xhs](https://github.com/ReaJason/xhs)
- **Zhihu signing script**: [tiam-bloom/zhihuQuestionAnswer](https://github.com/tiam-bloom/zhihuQuestionAnswer) (`libs/zhihu.js` is adapted from its `zhihuvmp.js`)
- **SMS forwarding**: [pppscn/SmsForwarder](https://github.com/pppscn/SmsForwarder) (phone + verification-code login flow)
- **Tunneling**: [ngrok docs](https://ngrok.com/docs/)
- **Browser automation**: [Playwright](https://playwright.dev/)

## Notice & disclaimer

> [!CAUTION]
> This project is for **personal learning and crawler research only**. Do not use it commercially or for unlawful activities.

1. Using this tool means you have read and accepted every term in [LICENSE](LICENSE).
2. Respect each platform's terms of service and robots policy; only collect publicly visible information and keep request rates reasonable.
3. Do not use collected data in ways that infringe privacy, intellectual property or other lawful rights.
4. You are solely responsible for any legal consequences arising from your use of this project.

## License

Released under the **NON-COMMERCIAL LEARNING LICENSE 1.1** — see [LICENSE](LICENSE).

This project is a derivative of the open-source project MediaCrawler (WebUI, interaction design and local runtime were rebuilt); copyright of the original work belongs to its author. As required by the license, the original copyright notice and license statement are fully retained in `LICENSE`.
