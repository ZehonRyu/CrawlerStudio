# -*- coding: utf-8 -*-
"""把 diagrams/*.mmd 渲染成 images/*.png（供 docs/爬虫解读/*.md 直接引用）。

用法（用项目自带 venv，里面已有 playwright 与 Pillow）：
    .venv\\Scripts\\python.exe docs\\爬虫解读\\_assets\\render_diagrams.py
    .venv\\Scripts\\python.exe docs\\爬虫解读\\_assets\\render_diagrams.py 02-请求决策

原理：用 Playwright 打开一个内联了 mermaid.min.js 的空白页，把 .mmd 源码塞进
`<pre class="mermaid">`，等 SVG 出来之后对 SVG 元素本身截图（自动按内容裁边，
不会出现"窗口太小把图切掉"的问题），再按 2 倍像素密度输出，保证 Retina 屏清晰。
"""

from __future__ import annotations

import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
DOC_DIR = HERE.parent
DIAGRAM_DIR = DOC_DIR / "diagrams"
IMAGE_DIR = DOC_DIR / "images"
MERMAID_JS = HERE / "mermaid.min.js"

# 与文档正文观感一致的配色：浅蓝块 + 深蓝描边 + 灰色连线
MERMAID_CONFIG = """
{
  "startOnLoad": false,
  "theme": "base",
  "fontFamily": "Microsoft YaHei, PingFang SC, Noto Sans SC, Segoe UI, sans-serif",
  "themeVariables": {
    "fontSize": "15px",
    "primaryColor": "#EAF2FF",
    "primaryBorderColor": "#4A7EBB",
    "primaryTextColor": "#14304F",
    "secondaryColor": "#F3F7EF",
    "secondaryBorderColor": "#6E9C5A",
    "tertiaryColor": "#FFF6E8",
    "tertiaryBorderColor": "#C9922F",
    "lineColor": "#5A6B7B",
    "noteBkgColor": "#FFF6E8",
    "noteBorderColor": "#C9922F",
    "actorBkg": "#EAF2FF",
    "actorBorder": "#4A7EBB",
    "actorTextColor": "#14304F",
    "signalColor": "#5A6B7B",
    "labelBoxBkgColor": "#FFF6E8",
    "clusterBkg": "#F7F9FC",
    "clusterBorder": "#B9C6D6"
  },
  "flowchart": {"curve": "basis", "nodeSpacing": 34, "rankSpacing": 46, "padding": 12},
  "sequence": {"actorMargin": 56, "messageMargin": 34, "diagramMarginX": 24, "diagramMarginY": 18}
}
"""

HTML_TEMPLATE = """<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<style>
  html, body {{ margin: 0; padding: 0; background: #FFFFFF; }}
  #stage {{ display: inline-block; padding: 20px 24px; background: #FFFFFF; }}
  .mermaid {{ font-family: "Microsoft YaHei", "PingFang SC", sans-serif; }}
  .mermaid .edgeLabel {{ background: #FFFFFF; }}
</style>
<script>{mermaid_js}</script>
</head><body><div id="stage"><pre class="mermaid">{code}</pre></div></body></html>
"""


def render_one(page, mmd_path: Path) -> Path:
    code = mmd_path.read_text(encoding="utf-8")
    html = HTML_TEMPLATE.format(mermaid_js=MERMAID_JS.read_text(encoding="utf-8"), code=code)
    page.set_content(html, wait_until="load")
    page.evaluate(
        """config => { window.mermaid.initialize(config);
            return window.mermaid.run({querySelector: '.mermaid'}); }""",
        __import__("json").loads(MERMAID_CONFIG),
    )
    page.wait_for_selector("#stage svg", timeout=20_000)
    # mermaid 默认把 svg 宽度设成 100%，放在 inline-block 容器里会被压到很窄，
    # 这里按 viewBox 的自然尺寸把容器和 svg 一起"撑开"，保证按原始比例出图。
    page.evaluate(
        """() => {
            const stage = document.getElementById('stage');
            const svg = stage.querySelector('svg');
            const vb = svg.viewBox.baseVal;
            const w = Math.ceil(vb.width), h = Math.ceil(vb.height);
            svg.setAttribute('width', w);
            svg.setAttribute('height', h);
            svg.style.maxWidth = w + 'px';
            svg.style.width = w + 'px';
            stage.style.width = (w + 48) + 'px';
        }"""
    )
    # 等字体与布局稳定
    page.wait_for_timeout(300)
    out = IMAGE_DIR / f"{mmd_path.stem}.png"
    page.locator("#stage").screenshot(path=str(out), scale="device")
    return out


def _launch(p):
    """优先用 Playwright 自带 Chromium；缺失时退回系统 Chrome，避免为了画图再装浏览器。"""
    try:
        return p.chromium.launch(headless=True)
    except Exception as first_err:  # noqa: BLE001
        for kwargs in ({"channel": "chrome"}, {"channel": "msedge"}):
            try:
                return p.chromium.launch(headless=True, **kwargs)
            except Exception:  # noqa: BLE001
                continue
        raise first_err


def main(filters: list[str]) -> int:
    if not MERMAID_JS.exists():
        print(f"缺少 {MERMAID_JS}，请先下载 mermaid.min.js")
        return 1
    IMAGE_DIR.mkdir(parents=True, exist_ok=True)
    files = sorted(DIAGRAM_DIR.glob("*.mmd"))
    if filters:
        files = [f for f in files if any(k in f.stem for k in filters)]
    if not files:
        print("没有找到可渲染的 .mmd")
        return 1

    with sync_playwright() as p:
        browser = _launch(p)
        page = browser.new_page(viewport={"width": 1600, "height": 1200}, device_scale_factor=2)
        for mmd in files:
            out = render_one(page, mmd)
            print(f"[ok] {mmd.name} -> {out.relative_to(DOC_DIR)}  ({out.stat().st_size // 1024} KB)")
        browser.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
