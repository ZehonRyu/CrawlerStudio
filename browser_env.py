# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

"""浏览器环境探测与按需安装。

设计目标：
1. 优先使用用户机器上已安装的 Chrome / Edge（Playwright 的 channel 机制），
   这样免安装包里不需要塞 150MB+ 的 Chromium 内核。
2. 只有当系统里没有任何可用的 Chromium 系浏览器时，才引导用户下载内置内核。
3. 探测结果做缓存，爬虫启动时同步取用，不额外增加启动延迟。

环境变量：
- PLAYWRIGHT_BROWSERS_PATH  内置内核的安装位置（打包版由启动器注入）
- PLAYWRIGHT_DOWNLOAD_HOST  内核下载源（默认走国内镜像，失败再回退官方）
- CRAWLER_BROWSER_CHANNEL   强制指定 channel（chrome / msedge / bundled）
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
import threading
from collections import deque
from pathlib import Path
from typing import Deque, Dict, List, Optional, Tuple

# ---------------------------------------------------------------- 常量

CHANNEL_LABELS = {
    "chrome": "Google Chrome",
    "msedge": "Microsoft Edge",
    "bundled": "内置 Chromium",
}

MIRROR_HOSTS = [
    "https://cdn.npmmirror.com/binaries/playwright",
    "https://registry.npmmirror.com/-/binary/playwright",
]

INSTALL_ARGS = ["-m", "playwright", "install", "chromium"]

# ---------------------------------------------------------------- 路径探测

def _windows_candidates() -> List[Tuple[str, Path]]:
    out: List[Tuple[str, Path]] = []
    pf = os.environ.get("ProgramFiles", r"C:\Program Files")
    pf86 = os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")
    local = os.environ.get("LOCALAPPDATA", "")
    for name in ("chrome.exe",):
        out.append(("chrome", Path(pf) / "Google/Chrome/Application" / name))
        if local:
            out.append(("chrome", Path(local) / "Google/Chrome/Application" / name))
    out.append(("msedge", Path(pf86) / "Microsoft/Edge/Application/msedge.exe"))
    out.append(("msedge", Path(pf) / "Microsoft/Edge/Application/msedge.exe"))
    return out


def _mac_candidates() -> List[Tuple[str, Path]]:
    home = Path.home()
    return [
        ("chrome", Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")),
        ("chrome", home / "Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
        ("msedge", Path("/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge")),
        ("msedge", home / "Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"),
    ]


def _linux_candidates() -> List[Tuple[str, Path]]:
    out: List[Tuple[str, Path]] = []
    for exe in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser"):
        p = shutil.which(exe)
        if p:
            out.append(("chrome", Path(p)))
    p = shutil.which("microsoft-edge")
    if p:
        out.append(("msedge", Path(p)))
    return out


def candidate_paths() -> List[Tuple[str, Path]]:
    if sys.platform == "win32":
        return _windows_candidates()
    if sys.platform == "darwin":
        return _mac_candidates()
    return _linux_candidates()


def _bundled_dir() -> Path:
    custom = os.environ.get("PLAYWRIGHT_BROWSERS_PATH")
    if custom:
        return Path(custom)
    if sys.platform == "darwin":
        return Path.home() / "Library/Caches/ms-playwright"
    if sys.platform == "win32":
        local = os.environ.get("LOCALAPPDATA", str(Path.home()))
        return Path(local) / "ms-playwright"
    return Path.home() / ".cache/ms-playwright"


def bundled_installed() -> bool:
    """内置内核是否已下载（只看目录结构，不做真实启动）。"""
    root = _bundled_dir()
    if not root.exists():
        return False
    try:
        for entry in root.iterdir():
            if entry.name.startswith("chromium") and entry.is_dir():
                return True
    except OSError:
        return False
    return False


# ---------------------------------------------------------------- 同步解析（爬虫用）

_channel_cache: Optional[str] = None
_channel_resolved = False


def resolve_launch_channel(refresh: bool = False) -> Optional[str]:
    """返回 Playwright 的 channel 名称，None 表示走内置内核。

    只做文件存在性判断，毫秒级返回，可在每次启动浏览器前调用。
    """
    global _channel_cache, _channel_resolved
    if _channel_resolved and not refresh:
        return _channel_cache

    forced = os.environ.get("CRAWLER_BROWSER_CHANNEL", "").strip().lower()
    if forced in ("chrome", "msedge"):
        _channel_cache, _channel_resolved = forced, True
        return _channel_cache
    if forced == "bundled":
        _channel_cache, _channel_resolved = None, True
        return None

    seen = set()
    for channel, path in candidate_paths():
        if channel in seen:
            continue
        seen.add(channel)
        try:
            if path.exists():
                _channel_cache, _channel_resolved = channel, True
                return channel
        except OSError:
            continue

    _channel_cache, _channel_resolved = None, True
    return None


def launch_kwargs() -> Dict[str, str]:
    """给 chromium.launch / launch_persistent_context 用的 channel 参数。"""
    channel = resolve_launch_channel()
    return {"channel": channel} if channel else {}


# ---------------------------------------------------------------- 异步探活（界面用）

async def launch_browser(chromium, **kwargs):
    """chromium.launch 的包装：优先系统浏览器，失败自动回退内置内核。"""
    kw = launch_kwargs()
    if kw:
        try:
            return await chromium.launch(**kwargs, **kw)
        except Exception:
            pass
    return await chromium.launch(**kwargs)


async def launch_persistent(chromium, **kwargs):
    """chromium.launch_persistent_context 的包装，回退逻辑同上。"""
    kw = launch_kwargs()
    if kw:
        try:
            return await chromium.launch_persistent_context(**kwargs, **kw)
        except Exception:
            pass
    return await chromium.launch_persistent_context(**kwargs)


async def probe(timeout: float = 25.0) -> Dict[str, object]:
    """真实启动一次浏览器，确认哪条路子可用。结果形如：

    {"ok": true, "kind": "chrome", "label": "Google Chrome", "version": "159.0...",
     "bundled_installed": false, "can_install": true, "download_host": "..."}
    """
    import asyncio
    from playwright.async_api import async_playwright

    result: Dict[str, object] = {
        "ok": False,
        "kind": None,
        "label": None,
        "version": None,
        "bundled_installed": bundled_installed(),
        "can_install": True,
        "download_host": os.environ.get("PLAYWRIGHT_DOWNLOAD_HOST") or MIRROR_HOSTS[0],
        "platform": sys.platform,
        "candidates": [],
    }

    detected = []
    seen = set()
    for channel, path in candidate_paths():
        if channel in seen:
            continue
        seen.add(channel)
        detected.append({"channel": channel, "label": CHANNEL_LABELS.get(channel, channel), "path": str(path)})
    result["candidates"] = detected

    forced = os.environ.get("CRAWLER_BROWSER_CHANNEL", "").strip().lower()
    async with async_playwright() as p:
        attempts: List[Tuple[str, Optional[str]]] = []
        if forced == "bundled":
            attempts.append(("bundled", None))
        elif forced in CHANNEL_LABELS:
            attempts.append((forced, forced))
        else:
            for channel, _path in candidate_paths():
                if channel not in [a[0] for a in attempts]:
                    attempts.append((channel, channel))
            attempts.append(("bundled", None))

        for kind, channel in attempts:
            try:
                if channel:
                    browser = await asyncio.wait_for(
                        p.chromium.launch(channel=channel, headless=True), timeout=timeout
                    )
                else:
                    if not bundled_installed():
                        continue
                    browser = await asyncio.wait_for(
                        p.chromium.launch(headless=True), timeout=timeout
                    )
                result.update(
                    ok=True,
                    kind=kind,
                    label=CHANNEL_LABELS.get(kind, kind),
                    version=browser.version,
                )
                await browser.close()
                return result
            except Exception:
                continue

    return result


# ---------------------------------------------------------------- 按需安装

_install_lock = threading.Lock()
_install_state: Dict[str, object] = {
    "state": "idle",  # idle | running | done | error
    "log": deque(maxlen=400),
    "error": None,
    "progress": 0,
}


def install_status() -> Dict[str, object]:
    with _install_lock:
        return {
            "state": _install_state["state"],
            "error": _install_state["error"],
            "progress": _install_state["progress"],
            "log": list(_install_state["log"])[-120:],
            "bundled_installed": bundled_installed(),
            "target": str(_bundled_dir()),
        }


def _run_install(hosts: List[str]) -> None:
    target = _bundled_dir()
    target.mkdir(parents=True, exist_ok=True)

    env = dict(os.environ)
    env["PLAYWRIGHT_BROWSERS_PATH"] = str(target)
    env["PYTHONUNBUFFERED"] = "1"
    env.pop("PYTHONHOME", None)

    last_error = None
    for host in hosts:
        env["PLAYWRIGHT_DOWNLOAD_HOST"] = host
        with _install_lock:
            _install_state["log"].append(f"下载源：{host}")
        try:
            proc = subprocess.Popen(
                [sys.executable, *INSTALL_ARGS],
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                env=env,
                text=True,
                bufsize=1,
            )
            assert proc.stdout is not None
            for line in proc.stdout:
                line = line.rstrip()
                if not line:
                    continue
                with _install_lock:
                    _install_state["log"].append(line)
                    if "%" in line:
                        try:
                            pct = int(line.split("%")[0].strip().split()[-1])
                            _install_state["progress"] = max(0, min(100, pct))
                        except Exception:
                            pass
            proc.wait(timeout=60 * 30)
        except Exception as exc:  # noqa: BLE001
            last_error = f"{type(exc).__name__}: {exc}"
            with _install_lock:
                _install_state["log"].append(f"失败：{last_error}")
            continue

        if proc.returncode == 0 and bundled_installed():
            with _install_lock:
                _install_state.update(state="done", error=None, progress=100)
                _install_state["log"].append("内置内核安装完成")
            return

        last_error = f"退出码 {proc.returncode}"
        with _install_lock:
            _install_state["log"].append(f"该下载源失败（{last_error}），尝试下一个")

    with _install_lock:
        _install_state.update(state="error", error=last_error or "下载失败")


def start_install() -> Dict[str, object]:
    """启动后台下载，立即返回当前状态。重复调用不会重复下载。"""
    with _install_lock:
        if _install_state["state"] == "running":
            return {"started": False, "reason": "already-running"}
        _install_state.update(state="running", error=None, progress=0)
        _install_state["log"].clear()
        _install_state["log"].append("准备下载内置 Chromium 内核 ...")

    override = os.environ.get("PLAYWRIGHT_DOWNLOAD_HOST")
    hosts = [override] if override else list(MIRROR_HOSTS) + ["https://playwright.azureedge.net"]
    threading.Thread(target=_run_install, args=(hosts,), daemon=True).start()
    return {"started": True, "reason": "ok"}
