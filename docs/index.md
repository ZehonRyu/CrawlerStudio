# Crawler Studio 文档

Crawler Studio 是一个用于学习与研究的**多平台内容采集工作台**，支持小红书、抖音、快手、B 站、微博、贴吧、知乎等平台的公开信息采集，提供可视化 WebUI 与命令行两种使用方式。

## 文档导航

| 文档 | 说明 |
| --- | --- |
| [本地环境管理](原生环境管理文档.md) | uv / venv 环境安装与运行命令 |
| [CDP 模式使用指南](CDP模式使用指南.md) | CDP 模式原理、Chrome 远程调试配置与常见问题 |
| [IP 代理使用](代理使用.md) | 代理池开关、支持的服务商与静态代理配置 |
| [手机号登录说明](手机号登录说明.md) | 通过短信转发完成手机号 + 验证码登录（较复杂，不推荐） |
| [常见问题](常见问题.md) | 运行报错、滑块验证、账号切换、词云等问题排查 |
| [数据存储指南](data_storage_guide.md) | CSV、JSON、JSONL、Excel、SQLite、MySQL、MongoDB 等存储方式 |
| [Excel 导出说明](excel_export_guide.md) | Excel 导出格式与字段说明 |
| [词云图使用配置](词云图使用配置.md) | 评论词云生成、禁用词与自定义词组 |
| [项目架构文档](项目架构文档.md) | 系统架构、模块设计与数据流向（含 Mermaid 图表） |
| [项目代码结构](项目代码结构.md) | 目录与模块说明 |

## 快速开始

### 1. 环境要求

- Python `>= 3.11`（已在 3.13 下验证），推荐使用 [uv](https://docs.astral.sh/uv/) 管理环境
- Node.js `>= 18`（构建 WebUI 所需；抖音、知乎的签名计算也依赖 Node.js）
- Chrome 浏览器

### 2. 安装依赖

```shell
git clone https://github.com/ZehonRyu/CrawlerStudio.git
cd CrawlerStudio
uv sync
```

> 默认使用 CDP 模式驱动本机 Chrome，无需安装 Playwright 驱动；若在 `config/base_config.py` 中关闭 `ENABLE_CDP_MODE`，请先执行 `uv run playwright install`。

### 3. 启动 WebUI

```shell
cd webui
npm install
npm run build
cd ..

# 启动后端并托管前端静态资源，监听 127.0.0.1:8080
uv run python -m api.main
```

浏览器打开 `http://127.0.0.1:8080`。更多说明见仓库根目录的 [README](../README.md)。

### 4. 命令行运行

```shell
# 关键词搜索帖子及评论（打开浏览器扫码登录）
uv run main.py --platform xhs --lt qrcode --type search

# 按指定帖子 ID / URL 采集详情及评论
uv run main.py --platform xhs --lt qrcode --type detail --specified_id <帖子URL或ID>

# 查看全部参数
uv run main.py --help
```

> 项目默认未开启评论采集，如需评论请在 `config/base_config.py` 中调整 `ENABLE_GET_COMMENTS`；更多开关见该文件中的中文注释。
