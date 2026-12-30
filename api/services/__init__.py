# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

from .crawler_manager import CrawlerManager, crawler_manager
from .task_registry import Task, TaskRegistry, task_registry
from .event_parser import EventParser
from .browser_view import FrameGrabber, frame_grabber
from . import creator_resolver

__all__ = [
    "CrawlerManager",
    "crawler_manager",
    "Task",
    "TaskRegistry",
    "task_registry",
    "EventParser",
    "FrameGrabber",
    "frame_grabber",
    "creator_resolver",
]
