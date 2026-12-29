# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

"""
任务注册表：把「一个全局爬虫进程」升级成「N 个可独立观测的任务」。

- 每个任务 = 一个 ``python main.py ...`` 子进程 + 一套事件流 + 一张现场画面；
- 并发由 ``gate``（并发闸门）控制，超出的任务进队列，前一个结束后自动接续；
- 每个任务分配独立 CDP 端口与独立 user_data_dir，避免多开时互抢浏览器。
"""

from __future__ import annotations

import asyncio
import json
import os
import signal
import subprocess
import sys
import time
import uuid
from collections import OrderedDict, deque
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Deque, Dict, List, Optional

from ..schemas import CrawlerStartRequest, LogEntry
from .event_parser import EventParser
from .browser_view import frame_grabber

PROJECT_ROOT = Path(__file__).parent.parent.parent
FRAME_INTERVAL = 0.6          # 秒：现场画面节流（约 1.6 fps）
FRAME_MAX_TASKS = 4           # 最多同时截帧的任务数
MAX_EVENT_HISTORY = 800       # 单任务保留事件数（断线补发用）
MAX_LOG_HISTORY = 500


@dataclass
class Task:
    id: str
    config: CrawlerStartRequest
    state: str = "queued"            # queued | running | stopping | done | failed | aborted
    process: Optional[subprocess.Popen] = None
    started_at: Optional[float] = None
    ended_at: Optional[float] = None
    seq: int = 0
    items: int = 0
    comments: int = 0
    ok: int = 0
    failed: int = 0
    risk_hits: int = 0
    page: int = 1
    keyword: str = ""
    last_action: str = ""
    error: Optional[str] = None
    cdp_port: int = 0
    want_frames: bool = False
    frame_ts: float = 0.0
    frame_error: Optional[str] = None
    events: Deque[Dict[str, Any]] = field(default_factory=lambda: deque(maxlen=MAX_EVENT_HISTORY))

    @property
    def platform(self) -> str:
        return self.config.platform.value

    def summary(self) -> Dict[str, Any]:
        total = self.ok + self.failed + self.risk_hits
        return {
            "id": self.id,
            "platform": self.platform,
            "crawler_type": self.config.crawler_type.value,
            "state": self.state,
            "keyword": self.keyword or self.config.keywords,
            "page": self.page,
            "items": self.items,
            "comments": self.comments,
            "ok": self.ok,
            "failed": self.failed,
            "risk_hits": self.risk_hits,
            "progress": 100 if self.state == "done" else _progress(self),
            "started_at": self.started_at,
            "ended_at": self.ended_at,
            "last_action": self.last_action,
            "error": self.error,
            "cdp_port": self.cdp_port,
            "samples": total,
        }


def _progress(task: Task) -> int:
    """粗粒度进度：有页码按页码估，否则按内容数估，都没有就给个位数。"""
    limit = task.config.max_notes_count or 15
    if task.page > 1:
        return min(95, task.page * 12)
    if task.items:
        return min(95, int(task.items / max(limit, 1) * 100))
    return 5 if task.state == "running" else 0


class TaskRegistry:
    def __init__(self) -> None:
        self._tasks: "OrderedDict[str, Task]" = OrderedDict()
        self._lock = asyncio.Lock()
        self._gate = int(os.getenv("CRAWLER_CONCURRENCY", "2"))
        self._event_queue: Optional[asyncio.Queue] = None
        self._log_queue: Optional[asyncio.Queue] = None
        self._logs: List[LogEntry] = []
        self._log_id = 0
        self._frame_loop_task: Optional[asyncio.Task] = None
        self._frame_subscribers = 0
        self._readers: Dict[str, asyncio.Task] = {}

    # ------------------------------------------------------------ 基础访问
    @property
    def gate(self) -> int:
        return self._gate

    def set_gate(self, value: int) -> None:
        self._gate = max(1, min(4, int(value)))
        # 闸门放大后立刻补位
        asyncio.ensure_future(self._pump())

    @property
    def logs(self) -> List[LogEntry]:
        return self._logs

    def get_event_queue(self) -> asyncio.Queue:
        if self._event_queue is None:
            self._event_queue = asyncio.Queue(maxsize=20000)
        return self._event_queue

    def get_log_queue(self) -> asyncio.Queue:
        if self._log_queue is None:
            self._log_queue = asyncio.Queue(maxsize=5000)
        return self._log_queue

    def list_summaries(self) -> List[Dict[str, Any]]:
        return [t.summary() for t in self._tasks.values()]

    def get(self, task_id: str) -> Optional[Task]:
        return self._tasks.get(task_id)

    def events_after(self, task_id: str, after: int = 0, limit: int = 400) -> List[Dict[str, Any]]:
        task = self._tasks.get(task_id)
        if not task:
            return []
        return [e for e in task.events if e.get("seq", 0) > after][-limit:]

    def running_count(self) -> int:
        return sum(1 for t in self._tasks.values() if t.state == "running")

    # ------------------------------------------------------------ 事件
    def _emit(self, task: Task, kind: str, data: Dict[str, Any], scope: str = "") -> None:
        task.seq += 1
        event = {
            "v": 1,
            "type": "event",
            "task_id": task.id,
            "seq": task.seq,
            "ts": round(time.time(), 3),
            "kind": kind,
            "scope": scope,
            "data": data,
        }
        task.events.append(event)
        self._touch_counters(task, kind, data)
        queue = self.get_event_queue()
        try:
            queue.put_nowait(json.dumps(event, ensure_ascii=False))
        except asyncio.QueueFull:
            pass

    def _touch_counters(self, task: Task, kind: str, data: Dict[str, Any]) -> None:
        if kind == "item":
            task.items += 1
            task.ok += 1
            title = data.get("content_id") or data.get("title") or ""
            task.last_action = f"抓到内容 {title}"[:80] if title else "抓到一条内容"
        elif kind == "comment":
            task.comments += 1
            cid = data.get("content_id") or ""
            task.last_action = f"抓到评论 {cid}"[:80]
        elif kind == "risk":
            task.risk_hits += 1
            if data.get("action") == "abort":
                task.state = "aborted"
            task.last_action = f"风控命中：{data.get('marker', '')}"[:80]
        elif kind == "error":
            if data.get("level") == "error":
                task.failed += 1
                task.last_action = str(data.get("message", ""))[:80]
        elif kind == "progress":
            if data.get("page"):
                task.page = int(data["page"])
            if data.get("keyword"):
                task.keyword = str(data["keyword"])[:60]
            if data.get("wait_sec"):
                task.last_action = f"随机间隔 {data['wait_sec']}s"
        elif kind == "login":
            if data.get("status") == "need_qr":
                task.want_frames = True
                task.last_action = "等待扫码登录"
            elif data.get("status") == "ok":
                task.last_action = "登录成功，继续抓取"
        elif kind == "state":
            task.last_action = str(data.get("message", task.last_action))[:80]

    def _push_log(self, task: Task, message: str, level: str) -> None:
        self._log_id += 1
        entry = LogEntry(
            id=self._log_id,
            timestamp=datetime.now().strftime("%H:%M:%S"),
            level=level,  # type: ignore[arg-type]
            message=f"[{task.id}] {message}" if task else message,
        )
        self._logs.append(entry)
        if len(self._logs) > MAX_LOG_HISTORY:
            self._logs = self._logs[-MAX_LOG_HISTORY:]
        try:
            self.get_log_queue().put_nowait(entry)
        except asyncio.QueueFull:
            pass

    # ------------------------------------------------------------ 任务生命周期
    async def create_task(self, config: CrawlerStartRequest) -> Task:
        async with self._lock:
            task = Task(id=f"t-{uuid.uuid4().hex[:4]}", config=config)
            self._tasks[task.id] = task
            self._emit(task, "state", {
                "state": "queued",
                "message": "任务已入队",
                "platform": task.platform,
                "crawler_type": task.config.crawler_type.value,
                "keyword": task.config.keywords,
            })
            await self._schedule(task)
            return task

    def _assign_port(self, task: Task) -> int:
        used = {t.cdp_port for t in self._tasks.values() if t.state in ("running", "stopping")}
        base = int(os.getenv("CRAWLER_CDP_BASE_PORT", "9222"))
        for offset in range(4):
            port = base + offset
            if port not in used:
                return port
        return base

    async def _schedule(self, task: Task) -> None:
        if self.running_count() < self._gate:
            await self._spawn(task)
        else:
            task.state = "queued"
            self._emit(task, "state", {"state": "queued", "message": "等待并发名额"})

    async def _pump(self) -> None:
        """有空位就把队列里最早的任务拉起来。"""
        async with self._lock:
            for task in self._tasks.values():
                if task.state == "queued" and self.running_count() < self._gate:
                    await self._spawn(task)

    async def _spawn(self, task: Task) -> None:
        task.state = "running"
        task.started_at = time.time()
        task.cdp_port = self._assign_port(task)
        cmd = self._build_command(task)
        self._emit(task, "state", {
            "state": "running",
            "message": f"进程已启动 · CDP :{task.cdp_port}",
            "command": " ".join(cmd[1:]),
        })
        self._push_log(task, f"启动：{' '.join(cmd)}", "info")

        try:
            task.process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                encoding="utf-8",
                errors="replace",
                bufsize=1,
                cwd=str(PROJECT_ROOT),
                env={
                    **os.environ,
                    "PYTHONUNBUFFERED": "1",
                    "CRAWLER_TASK_ID": task.id,
                    "CRAWLER_CDP_PORT": str(task.cdp_port),
                },
            )
        except Exception as exc:  # noqa: BLE001
            task.state = "failed"
            task.error = str(exc)
            task.ended_at = time.time()
            self._emit(task, "state", {"state": "failed", "message": f"启动失败：{exc}"})
            return

        self._readers[task.id] = asyncio.create_task(self._read_output(task))
        if self._frame_subscribers > 0:
            task.want_frames = True

    def _build_command(self, task: Task) -> List[str]:
        config = task.config
        cmd = [sys.executable, "main.py"]
        cmd += ["--platform", config.platform.value]
        cmd += ["--lt", config.login_type.value]
        cmd += ["--type", config.crawler_type.value]
        cmd += ["--save_data_option", config.save_option.value]

        if config.crawler_type.value == "search" and config.keywords:
            cmd += ["--keywords", config.keywords]
        elif config.crawler_type.value == "detail" and config.specified_ids:
            cmd += ["--specified_id", config.specified_ids]
        elif config.crawler_type.value == "creator" and config.creator_ids:
            cmd += ["--creator_id", config.creator_ids]

        if config.start_page != 1:
            cmd += ["--start", str(config.start_page)]

        cmd += ["--get_comment", "true" if config.enable_comments else "false"]
        cmd += ["--get_sub_comment", "true" if config.enable_sub_comments else "false"]
        cmd += ["--get_media", "true" if config.enable_media else "false"]
        cmd += ["--headless", "true" if config.headless else "false"]

        if config.max_notes_count is not None:
            cmd += ["--crawler_max_notes_count", str(config.max_notes_count)]
        if config.max_comments_count is not None:
            cmd += ["--max_comments_count_singlenotes", str(config.max_comments_count)]
        if config.cookies:
            cmd += ["--cookies", config.cookies]

        # 并行隔离：独立 CDP 端口 + 独立 user_data_dir
        cmd += ["--cdp_port", str(task.cdp_port)]
        cmd += ["--user_data_dir", f"{task.id}_%s_user_data_dir"]
        return cmd

    async def _read_output(self, task: Task) -> None:
        loop = asyncio.get_event_loop()
        parser = EventParser(task.platform)
        proc = task.process
        if not proc or not proc.stdout:
            return

        try:
            while True:
                line = await loop.run_in_executor(None, proc.stdout.readline)
                if not line:
                    break
                text = line.strip()
                if not text:
                    continue
                level = "info"
                for event in parser.feed(text):
                    if event["kind"] == "log":
                        level = event["data"].get("level", "info")
                    self._emit(task, event["kind"], event["data"], event.get("scope", ""))
                self._push_log(task, text, level)
        except asyncio.CancelledError:
            return
        except Exception as exc:  # noqa: BLE001
            self._emit(task, "error", {"level": "error", "message": f"读取输出失败：{exc}"})

        code = proc.poll()
        if code is None:
            try:
                code = proc.wait(timeout=3)
            except Exception:
                code = -1

        task.ended_at = time.time()
        if task.state in ("stopping", "aborted"):
            state = "aborted" if task.state == "aborted" else "done"
            message = "任务已停止" if state == "done" else "风控中止，已保留已抓数据"
        elif code == 0:
            state, message = "done", "任务完成"
        else:
            state, message = "failed", f"进程异常退出（code {code}）"

        task.state = state
        if state == "failed":
            task.error = message
        self._emit(task, "state", {
            "state": state,
            "message": message,
            "items": task.items,
            "comments": task.comments,
            "failed": task.failed,
            "risk_hits": task.risk_hits,
        })
        self._push_log(task, message, "success" if state == "done" else "warning")
        task.want_frames = False
        await self._pump()

    async def stop_task(self, task_id: str) -> bool:
        task = self._tasks.get(task_id)
        if not task:
            return False

        # 排队中的任务：直接取消，不用等进程
        if task.state == "queued":
            task.state = "done"
            task.ended_at = time.time()
            task.want_frames = False
            self._emit(task, "state", {"state": "done", "message": "已从队列移除"})
            await self._pump()
            return True

        if task.state not in ("running", "stopping") or not task.process:
            return False

        task.state = "stopping"
        self._emit(task, "state", {"state": "stopping", "message": "正在停止…"})
        try:
            # Windows 上 Popen 不支持 SIGTERM，统一走 terminate -> kill
            task.process.terminate()
        except Exception:
            pass
        for _ in range(30):
            if task.process.poll() is not None:
                break
            await asyncio.sleep(0.5)
        if task.process.poll() is None:
            task.process.kill()
            self._emit(task, "state", {"state": "stopping", "message": "超时，已强制结束"})
        return True

    async def stop_all(self) -> int:
        stopped = 0
        for task in list(self._tasks.values()):
            if task.state in ("running", "stopping", "queued"):
                if await self.stop_task(task.id):
                    stopped += 1
        return stopped

    # ------------------------------------------------------------ 现场画面
    def register_viewer(self, on: bool) -> None:
        self._frame_subscribers += 1 if on else -1
        self._frame_subscribers = max(0, self._frame_subscribers)
        if self._frame_subscribers > 0:
            self._ensure_frame_loop()
            # 有观众时才对运行中的任务开帧
            for task in self._tasks.values():
                if task.state == "running":
                    task.want_frames = True

    def _ensure_frame_loop(self) -> None:
        if self._frame_loop_task is None or self._frame_loop_task.done():
            self._frame_loop_task = asyncio.create_task(self._frame_loop())

    async def _frame_loop(self) -> None:
        while self._frame_subscribers > 0:
            targets = [t for t in self._tasks.values() if t.state == "running" and t.want_frames][:FRAME_MAX_TASKS]
            for task in targets:
                if time.time() - task.frame_ts < FRAME_INTERVAL:
                    continue
                task.frame_ts = time.time()
                shot = await frame_grabber.capture(task.cdp_port)
                if shot:
                    task.frame_error = None
                    self._emit(task, "frame", shot)
                else:
                    task.frame_error = frame_grabber.last_error
            await asyncio.sleep(0.25)

    # ------------------------------------------------------------ 兼容层
    def aggregate_status(self) -> Dict[str, Any]:
        running = [t for t in self._tasks.values() if t.state == "running"]
        if running:
            head = running[0]
            return {
                "status": "running",
                "platform": head.platform,
                "crawler_type": head.config.crawler_type.value,
                "started_at": datetime.fromtimestamp(head.started_at).isoformat() if head.started_at else None,
                "error_message": None,
                "running_tasks": len(running),
            }
        if any(t.state == "stopping" for t in self._tasks.values()):
            return {"status": "stopping", "platform": None, "crawler_type": None,
                    "started_at": None, "error_message": None, "running_tasks": 0}
        return {"status": "idle", "platform": None, "crawler_type": None,
                "started_at": None, "error_message": None, "running_tasks": 0}


task_registry = TaskRegistry()
