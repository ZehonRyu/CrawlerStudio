# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

"""
CrawlerManager —— 兼容门面（Facade）。

历史上它自己持有唯一的 ``self.process``，因此只能跑一个任务。现在真正的调度在
:mod:`api.services.task_registry` 里（多任务 + 并发闸门 + 事件流），本类只保留旧接口，
让 ``/api/crawler/start|stop|status|logs`` 与老的 WebSocket 继续可用。
"""

from __future__ import annotations

import asyncio
from datetime import datetime
from typing import Any, Dict, List, Optional

from ..schemas import CrawlerStartRequest, LogEntry
from .task_registry import Task, task_registry


class CrawlerManager:
    """Thin facade over the task registry (kept for backwards compatibility)."""

    def __init__(self) -> None:
        self._lock = asyncio.Lock()

    # ---------------------------------------------------------- 旧接口
    @property
    def logs(self) -> List[LogEntry]:
        return task_registry.logs

    @property
    def process(self):
        """兼容旧代码：返回第一个运行中的子进程（没有则 None）。"""
        for task in task_registry._tasks.values():  # noqa: SLF001
            if task.state == "running" and task.process is not None:
                return task.process
        return None

    @property
    def status(self) -> str:
        return task_registry.aggregate_status()["status"]

    @property
    def started_at(self) -> Optional[datetime]:
        for task in task_registry._tasks.values():  # noqa: SLF001
            if task.state == "running" and task.started_at:
                return datetime.fromtimestamp(task.started_at)
        return None

    @property
    def current_config(self) -> Optional[CrawlerStartRequest]:
        for task in task_registry._tasks.values():  # noqa: SLF001
            if task.state == "running":
                return task.config
        return None

    def get_log_queue(self) -> asyncio.Queue:
        return task_registry.get_log_queue()

    def get_event_queue(self) -> asyncio.Queue:
        return task_registry.get_event_queue()

    async def start(self, config: CrawlerStartRequest) -> bool:
        """旧接口：建一个任务；成功返回 True。"""
        try:
            await task_registry.create_task(config)
            return True
        except Exception:
            return False

    async def start_task(self, config: CrawlerStartRequest) -> Task:
        return await task_registry.create_task(config)

    async def stop(self) -> bool:
        """旧接口：停掉所有运行中的任务。"""
        return await task_registry.stop_all() > 0

    async def stop_task(self, task_id: str) -> bool:
        return await task_registry.stop_task(task_id)

    def get_status(self) -> Dict[str, Any]:
        return task_registry.aggregate_status()

    def get_tasks(self) -> List[Dict[str, Any]]:
        return task_registry.list_summaries()


crawler_manager = CrawlerManager()
