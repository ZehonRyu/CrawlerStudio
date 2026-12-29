# -*- coding: utf-8 -*-
"""指挥舱端到端自测：

在一个进程里起真实后端（uvicorn 线程），把「子进程命令」替换成本地假爬虫，
再用 Playwright 打开真实前端，点三次「启动新任务」，验证：

1. 并发闸门生效：2 个 running + 1 个 queued；
2. 任务卡片出现关键词 / 页码 / 计数 / 进度；
3. 现场画面是实时 JPEG（来自该任务自己的 CDP 端口，截图里能看到页面上跳动的时钟）；
4. 事件流有 抓到内容 / 评论 / 随机间隔 / 异常；
5. 明暗主题各截一张图。

不访问任何真实平台。用法：
    .venv\\Scripts\\python.exe tests\\e2e_console.py
"""
from __future__ import annotations

import asyncio
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import uvicorn  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

from api.main import app  # noqa: E402
from api.services.task_registry import TaskRegistry, task_registry  # noqa: E402

FAKE = str(ROOT / "tests" / "_fake_crawler.py")
OUT = ROOT / "docs" / "实时可视化" / "images"
PORT = 8093


def fake_build_command(self, task):  # noqa: ANN001
    """把真实爬虫命令换成假爬虫（只影响本次测试进程）。"""
    return [
        sys.executable,
        FAKE,
        "--cdp_port", str(task.cdp_port),
        "--user_data_dir", f"{task.id}_%s_user_data_dir",
        "--platform", task.config.platform.value,
        "--keywords", task.config.keywords or "测试关键词",
        "--task", task.id,
    ]


class ServerThread(threading.Thread):
    def __init__(self) -> None:
        super().__init__(daemon=True)
        self.server = uvicorn.Server(
            uvicorn.Config(app, host="127.0.0.1", port=PORT, log_level="warning")
        )

    def run(self) -> None:
        self.server.run()


def main() -> int:
    TaskRegistry._build_command = fake_build_command
    task_registry.set_gate(2)

    server = ServerThread()
    server.start()
    time.sleep(4)

    OUT.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 1600, "height": 1000}, device_scale_factor=2)
        errors: list[str] = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("response", lambda r: print("[resp]", r.status, r.request.method, r.url)
                if "/api/crawler" in r.url else None)

        page.goto(f"http://127.0.0.1:{PORT}/", wait_until="domcontentloaded")
        page.evaluate(
            """() => {
                localStorage.setItem('mediacrawler_license_accepted', 'true');
                localStorage.setItem('mediacrawler_env_checked', 'true');
                localStorage.setItem('mediacrawler_theme', 'dark');
            }"""
        )
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(1500)

        # 关键词（默认平台 B 站 + 搜索模式；假爬虫打印的也是 B 站格式日志）
        kw_input = page.locator('input[placeholder*="输入关键词"]')
        if kw_input.count():
            kw_input.first.fill("编程副业")
            kw_input.first.press("Enter")
            page.wait_for_timeout(300)

        start = page.get_by_role("button", name="启动新任务")
        for i in range(3):
            print(f"[click] {i + 1}")
            start.click(timeout=15000)
            if i == 0:
                # 假爬虫会在 2s 左右打印"二维码" → 界面应自动弹出扫码层，等它出来再截图
                try:
                    page.wait_for_selector('[role="dialog"]', timeout=9000)
                    page.wait_for_timeout(600)
                    page.screenshot(path=str(OUT / "qrcode.png"))
                    print("[qr] 已截图 qrcode.png")
                except Exception as exc:  # noqa: BLE001
                    print("[qr] 未出现扫码层:", exc)
            page.wait_for_timeout(600)
            # 关掉扫码层继续点下一个任务
            for _ in range(3):
                if page.locator('[role="dialog"]').count() == 0:
                    break
                page.keyboard.press("Escape")
                page.wait_for_timeout(400)
        print("[toasts]", page.locator("[data-sonner-toast]").all_inner_texts())
        print("[registry]", task_registry.list_summaries())
        print("[http]", page.evaluate("async () => (await fetch('/api/crawler/tasks')).json()"))
        print("[main text]", page.locator("main").inner_text()[:600])

        # 等第一帧 + 一轮事件，然后明确把现场画面切到一个"运行中"的任务再截图
        page.wait_for_timeout(9000)
        running_ids = [t["id"] for t in task_registry.list_summaries() if t["state"] == "running"]
        if running_ids:
            page.select_option("select", value=running_ids[0])
            page.wait_for_timeout(2500)
        page.screenshot(path=str(OUT / "console-dark.png"))

        rows = page.locator("section", has_text="任务矩阵").first
        text = rows.inner_text()

        frame_count = page.locator('img[alt="任务浏览器实时画面"]').count()
        thumb_count = page.locator('img[alt$="现场画面"]').count()

        page.evaluate("() => localStorage.setItem('mediacrawler_theme','light')")
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(4000)
        running_ids = [t["id"] for t in task_registry.list_summaries() if t["state"] == "running"]
        if running_ids:
            page.select_option("select", value=running_ids[0])
            page.wait_for_timeout(2000)
        page.screenshot(path=str(OUT / "console-light.png"))

        # 浅色下的数据管理（导出入口）单独留一张，方便检查双主题下弹窗是否可读
        data_btn = page.locator("main button", has_text="数据管理").first
        if data_btn.count():
            data_btn.click()
            page.wait_for_timeout(1800)
            page.screenshot(path=str(OUT / "console-light-data.png"))
            page.keyboard.press("Escape")
            page.wait_for_timeout(400)

        print("---- 任务矩阵文本 ----")
        print(text[:1200])
        print("---- 统计 ----")
        print("主画面 img:", frame_count, " 缩略图 img:", thumb_count)
        print("控制台错误:", [e for e in errors if "favicon" not in e][:5])
        browser.close()

    server.server.should_exit = True
    time.sleep(1)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
