# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

"""浏览器环境路由：探测可用浏览器，必要时按需下载内置内核。"""

from fastapi import APIRouter

import browser_env

router = APIRouter(prefix="/system", tags=["system"])


@router.get("/browser")
async def browser_status():
    """探测系统里可用的 Chromium 系浏览器（真实启动一次验证）。"""
    return await browser_env.probe()


@router.post("/browser/install")
async def install_browser():
    """后台下载 Playwright 内置 Chromium 内核，立即返回。"""
    return browser_env.start_install()


@router.get("/browser/install")
async def install_progress():
    """查询下载进度与日志。"""
    return browser_env.install_status()
