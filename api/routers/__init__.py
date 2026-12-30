# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

from .crawler import router as crawler_router
from .data import router as data_router
from .system import router as system_router
from .websocket import router as websocket_router

__all__ = ["crawler_router", "data_router", "system_router", "websocket_router"]
