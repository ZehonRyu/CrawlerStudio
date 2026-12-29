# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

"""
现场画面：通过 CDP 连到「每个任务自己的浏览器」，把当前视口截成 JPEG。

为什么这么做
------------
- 二维码、滑块、验证页都在浏览器页面上，截视口一张图就同时覆盖了「他在看什么」
  和「二维码在哪」，不需要为 7 个平台分别维护二维码选择器；
- 只读、不点击，不会干扰爬虫本身的动作；
- CDP 端口是按任务分配的（见 TaskRegistry），所以截的是对应任务的那张页面。

拿不到画面时（未开浏览器 / 端口还没起来 / 被 headless 拒绝）只记录原因，
不重试风暴，也不影响抓取本身。
"""

from __future__ import annotations

import asyncio
import base64
import io
import time
from typing import Any, Dict, Optional

MAX_WIDTH = 960
MAX_HEIGHT = 640


class FrameGrabber:
    def __init__(self) -> None:
        self._playwright = None
        self._browsers: Dict[int, Any] = {}
        self.last_error: Optional[str] = None
        self._lock = asyncio.Lock()

    async def _ensure_playwright(self):
        if self._playwright is None:
            from playwright.async_api import async_playwright  # 延迟导入，缺依赖也不影响 API 启动

            self._playwright = await async_playwright().start()
        return self._playwright

    async def _browser(self, port: int):
        browser = self._browsers.get(port)
        if browser is not None and browser.is_connected():
            return browser
        pw = await self._ensure_playwright()
        browser = await pw.chromium.connect_over_cdp(
            f"http://127.0.0.1:{port}", timeout=8000
        )
        self._browsers[port] = browser
        return browser

    async def capture(self, port: int) -> Optional[Dict[str, Any]]:
        """截一张视口图，返回 {jpeg, w, h, ts}；失败返回 None 并写 last_error。"""
        if port <= 0:
            self.last_error = "no cdp port"
            return None
        async with self._lock:
            try:
                browser = await self._browser(port)
                context = browser.contexts[0] if browser.contexts else None
                pages = context.pages if context else []
                page = pages[-1] if pages else None
                if not page:
                    self.last_error = "no page"
                    return None
                size = page.viewport_size or {"width": MAX_WIDTH, "height": MAX_HEIGHT}
                raw = await page.screenshot(
                    type="jpeg",
                    quality=55,
                    timeout=5000,
                )
                w, h = int(size["width"]), int(size["height"])
                return {
                    "jpeg": base64.b64encode(raw).decode("ascii"),
                    "w": w,
                    "h": h,
                    "ts": round(time.time(), 3),
                    "bytes": len(raw),
                }
            except Exception as exc:  # noqa: BLE001
                self.last_error = f"{type(exc).__name__}: {exc}"[:160]
                # 连接失效就丢掉缓存，下一轮重连
                self._browsers.pop(port, None)
                return None

    async def close(self) -> None:
        for browser in list(self._browsers.values()):
            try:
                await browser.close()
            except Exception:
                pass
        self._browsers.clear()
        if self._playwright is not None:
            try:
                await self._playwright.stop()
            except Exception:
                pass
            self._playwright = None


frame_grabber = FrameGrabber()
