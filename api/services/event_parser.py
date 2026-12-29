# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

"""
事件解析：把爬虫子进程的 stdout 行翻译成结构化事件。

设计原则
--------
1. 零侵入：不改各平台业务代码，靠日志前缀 ``[Class.method]`` 加关键词归类。
2. 可精确：任何平台只要打印 ``@@EVENT {json}``，就直接按结构化事件处理
   （后续给 7 个平台各加 1~2 行埋点即可拿到精确的 item/comment 计数）。
3. 可降级：识别不出来就是 ``log`` 事件，不会因为日志格式变化而崩。

事件形如::

    {"kind": "item", "scope": "XiaoHongShuCrawler.search", "data": {...}}
"""

from __future__ import annotations

import json
import re
import time
from typing import Any, Dict, List, Optional

# ---------------------------------------------------------------- 平台线索表

# 每个平台用来识别「一条内容」的 ID 字段（顺序即优先级）
CONTENT_ID_PATTERNS: Dict[str, List[str]] = {
    "xhs": [r"note_id[\"'：:= ]+([0-9a-zA-Z]{6,})", r"noteId[\"'：:= ]+([0-9a-zA-Z]{6,})"],
    "dy": [r"aweme_id[\"'：:= ]+([0-9]{6,})", r"awemeId[\"'：:= ]+([0-9]{6,})"],
    "ks": [r"photo_id[\"'：:= ]+([0-9a-zA-Z_-]{6,})", r"photoId[\"'：:= ]+([0-9a-zA-Z_-]{6,})"],
    "bili": [r"bvid[\"'：:= ]+([0-9a-zA-Z]{6,})", r"aid[\"'：:= ]+([0-9]{5,})"],
    "wb": [r"mblogid[\"'：:= ]+([0-9a-zA-Z]{6,})", r"\"id\"[\"'：:= ]+([0-9]{10,})"],
    "tieba": [r"tid[\"'：:= ]+([0-9]{5,})", r"pid[\"'：:= ]+([0-9]{5,})"],
    "zhihu": [r"answer_id[\"'：:= ]+([0-9]{5,})", r"question_id[\"'：:= ]+([0-9]{5,})"],
}

# 风控线索（命中即 risk 事件，UI 转黄/红并把任务标成 aborted）
RISK_MARKERS: List[str] = [
    "RiskControlError",
    "IPBlockError",
    "PlatformAccessError",
    "访问频繁",
    "操作过于频繁",
    "验证码",
    "滑块",
    "captcha",
    "风控",
    "432",
    "461",
    "471",
    "-352",
    "-412",
    "40362",
]

ABORT_MARKERS = ["中止", "终止", "放弃", "退出本轮", "abort"]
ERROR_MARKERS = ["error", "Error", "ERROR", "Traceback", "Exception", "异常", "失败"]
WARN_MARKERS = ["warning", "Warning", "WARNING", "警告", "跳过", "skip", "Skip"]
LOGIN_QR_MARKERS = ["二维码", "扫码登录", "请扫码", "qrcode", "QR code"]
LOGIN_OK_MARKERS = ["登录成功", "login success", "Login success", "已登录"]

PAGE_PATTERNS = [
    re.compile(r"keyword[:：]\s*(?P<kw>[^,，]+)[,，]\s*page[:：]\s*(?P<page>\d+)"),
    re.compile(r"page[:：]\s*(?P<page>\d+)", re.IGNORECASE),
]
KEYWORD_PATTERNS = [
    re.compile(r"Current search keyword[:：]\s*(?P<kw>.+)$"),
    re.compile(r"search keyword[:：]\s*(?P<kw>[^,，]+)", re.IGNORECASE),
]

SCOPE_RE = re.compile(r"^\[(?P<scope>[A-Za-z0-9_.\-]+)\]\s*(?P<msg>.*)$")
SLEEP_RE = re.compile(r"[Ss]leeping for\s+(?P<sec>[\d.]+)\s*seconds")

COMMENT_HINTS = ["comment", "Comment", "评论"]
GENERIC_ID_RE = re.compile(r"\b([0-9a-zA-Z_]{10,})\b")


class EventParser:
    """逐行解析器：每条任务一个实例，内部维护去重集合。"""

    def __init__(self, platform: str):
        self.platform = platform
        self._seen_ids: set[str] = set()
        self._pattern_cache = [
            re.compile(p) for p in CONTENT_ID_PATTERNS.get(platform, [])
        ]
        self._keyword: Optional[str] = None
        self._page: int = 0
        self._login_status: Optional[str] = None

    # ------------------------------------------------------------ public
    def feed(self, line: str) -> List[Dict[str, Any]]:
        """输入一行原始输出，返回 0~N 个事件（不含 task_id/seq，由注册表补）。"""
        line = (line or "").strip()
        if not line:
            return []

        # 1) 结构化埋点优先
        if line.startswith("@@EVENT"):
            ev = self._parse_structured(line)
            return [ev] if ev else []

        scope, msg = self._split_scope(line)

        # 2) 风控
        risk_hit = next((m for m in RISK_MARKERS if m in msg), None)
        if risk_hit:
            abort = any(a in msg for a in ABORT_MARKERS)
            return [{
                "kind": "risk",
                "scope": scope,
                "data": {
                    "marker": risk_hit,
                    "message": msg[:300],
                    "action": "abort" if abort else "backoff",
                },
            }]

        # 3) 登录二维码（同一状态只发一次，避免刷屏 + 弹层反复弹）
        login_status = None
        if any(m in msg for m in LOGIN_OK_MARKERS):
            login_status = "ok"
        elif any(m in msg for m in LOGIN_QR_MARKERS):
            login_status = "need_qr"
        if login_status:
            if login_status == self._login_status:
                return []
            self._login_status = login_status
            return [{"kind": "login", "scope": scope, "data": {"status": login_status, "message": msg[:200]}}]

        # 4) 错误 / 警告
        if any(m in msg for m in ERROR_MARKERS):
            return [{
                "kind": "error",
                "scope": scope,
                "data": {"level": "error", "message": msg[:300]},
            }]
        if any(m in msg for m in WARN_MARKERS):
            return [{
                "kind": "error",
                "scope": scope,
                "data": {"level": "warning", "message": msg[:300]},
            }]

        # 5) 内容计数（按平台 ID 去重；评论单独算，同一内容可多条）
        if any(h in msg for h in COMMENT_HINTS):
            cid = self._extract_content_id(msg)[0] or self._extract_generic_id(msg)
            if cid:
                return [{
                    "kind": "comment",
                    "scope": scope,
                    "data": {"content_id": cid, "message": msg[:200]},
                }]

        cid, is_new = self._extract_content_id(msg)
        if cid and is_new:
            return [{
                "kind": "item",
                "scope": scope,
                "data": {"content_id": cid, "message": msg[:200]},
            }]

        # 6) 进度（关键词 / 页码 / 睡眠间隔）
        events: List[Dict[str, Any]] = []
        kw = self._extract_keyword(msg)
        page = self._extract_page(msg)
        if kw or page:
            if kw:
                self._keyword = kw
            if page:
                self._page = page
            events.append({
                "kind": "progress",
                "scope": scope,
                "data": {"keyword": self._keyword, "page": self._page, "phase": "search"},
            })
        sleep = SLEEP_RE.search(msg)
        if sleep:
            events.append({
                "kind": "progress",
                "scope": scope,
                "data": {"wait_sec": float(sleep.group("sec"))},
            })

        if events:
            return events

        # 7) 兜底日志
        return [{
            "kind": "log",
            "scope": scope,
            "data": {"level": self._level_of(msg), "message": msg[:400]},
        }]

    # ------------------------------------------------------------ private
    def _parse_structured(self, line: str) -> Optional[Dict[str, Any]]:
        raw = line[len("@@EVENT"):].strip()
        try:
            payload = json.loads(raw)
        except Exception:
            return None
        if not isinstance(payload, dict) or "kind" not in payload:
            return None
        return {
            "kind": payload["kind"],
            "scope": payload.get("scope", ""),
            "data": payload.get("data", {}),
        }

    @staticmethod
    def _split_scope(line: str) -> tuple[str, str]:
        m = SCOPE_RE.match(line)
        if m:
            return m.group("scope"), m.group("msg")
        # 没有前缀时，去掉日志级别尾巴便于归类
        return "", line

    def _extract_content_id(self, msg: str) -> tuple[Optional[str], bool]:
        """返回 (内容 ID, 是否首次出现)。"""
        for pattern in self._pattern_cache:
            m = pattern.search(msg)
            if m:
                cid = m.group(1)
                if cid in self._seen_ids:
                    return cid, False
                self._seen_ids.add(cid)
                return cid, True
        return None, False

    @staticmethod
    def _extract_generic_id(msg: str) -> Optional[str]:
        """兜底提取 ID（用于评论等不带 note_id: 前缀的日志行）。"""
        m = GENERIC_ID_RE.search(msg)
        return m.group(1) if m else None

    @staticmethod
    def _extract_keyword(msg: str) -> Optional[str]:
        for pattern in KEYWORD_PATTERNS:
            m = pattern.search(msg)
            if m:
                return m.group("kw").strip()[:60]
        return None

    @staticmethod
    def _extract_page(msg: str) -> Optional[int]:
        for pattern in PAGE_PATTERNS:
            m = pattern.search(msg)
            if m:
                try:
                    return int(m.group("page"))
                except Exception:
                    continue
        return None

    @staticmethod
    def _level_of(msg: str) -> str:
        upper = msg.upper()
        if "DEBUG" in upper:
            return "debug"
        if "SUCCESS" in upper or "成功" in msg:
            return "success"
        return "info"


def now() -> float:
    return time.time()
