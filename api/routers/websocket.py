# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

import asyncio
import json
from typing import Dict, Optional, Set

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from ..services import crawler_manager, task_registry

router = APIRouter(tags=["websocket"])


class ConnectionManager:
    """WebSocket 连接管理（按连接维护帧订阅集合）。"""

    def __init__(self):
        self.active_connections: Set[WebSocket] = set()
        self.frame_subscriptions: Dict[WebSocket, Set[str]] = {}

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.add(websocket)
        self.frame_subscriptions.setdefault(websocket, set())

    def disconnect(self, websocket: WebSocket):
        self.active_connections.discard(websocket)
        self.frame_subscriptions.pop(websocket, None)

    async def broadcast(self, message: dict):
        if not self.active_connections:
            return
        is_frame = message.get("kind") == "frame"
        task_id = message.get("task_id")
        disconnected = []
        for connection in list(self.active_connections):
            if is_frame:
                subs = self.frame_subscriptions.get(connection, set())
                if "*" not in subs and task_id not in subs:
                    continue
            try:
                await connection.send_json(message)
            except Exception:
                disconnected.append(connection)
        for conn in disconnected:
            self.disconnect(conn)


manager = ConnectionManager()


async def log_broadcaster():
    """把子进程原始日志行广播出去（终端抽屉用）。"""
    queue = crawler_manager.get_log_queue()
    while True:
        try:
            entry = await queue.get()
            await manager.broadcast(entry.model_dump())
        except asyncio.CancelledError:
            break
        except Exception as e:  # noqa: BLE001
            print(f"Log broadcaster error: {e}")
            await asyncio.sleep(0.1)


async def event_broadcaster():
    """把结构化事件（含现场画面帧）广播出去。"""
    queue = task_registry.get_event_queue()
    while True:
        try:
            raw = await queue.get()
            await manager.broadcast(json.loads(raw))
        except asyncio.CancelledError:
            break
        except Exception as e:  # noqa: BLE001
            print(f"Event broadcaster error: {e}")
            await asyncio.sleep(0.1)


_broadcaster_tasks: Dict[str, Optional[asyncio.Task]] = {"logs": None, "events": None}


def start_broadcasters():
    if _broadcaster_tasks["logs"] is None or _broadcaster_tasks["logs"].done():
        _broadcaster_tasks["logs"] = asyncio.create_task(log_broadcaster())
    if _broadcaster_tasks["events"] is None or _broadcaster_tasks["events"].done():
        _broadcaster_tasks["events"] = asyncio.create_task(event_broadcaster())


# 兼容旧名字
def start_broadcaster():
    start_broadcasters()


@router.websocket("/ws/logs")
async def websocket_logs(websocket: WebSocket):
    """原始日志流（保留，用于「原始日志」抽屉）。"""
    try:
        start_broadcasters()
        await manager.connect(websocket)
        for log in crawler_manager.logs:
            try:
                await websocket.send_json(log.model_dump())
            except Exception:
                break

        while True:
            try:
                data = await asyncio.wait_for(websocket.receive_text(), timeout=30.0)
                if data == "ping":
                    await websocket.send_text("pong")
            except asyncio.TimeoutError:
                try:
                    await websocket.send_text("ping")
                except Exception:
                    break
    except WebSocketDisconnect:
        pass
    except Exception as e:  # noqa: BLE001
        print(f"[WS/logs] Error: {type(e).__name__}: {e}")
    finally:
        manager.disconnect(websocket)


@router.websocket("/ws/tasks")
async def websocket_tasks(websocket: WebSocket):
    """
    任务事件流。

    服务端 → 客户端:
      - {"type":"snapshot","tasks":[...],"gate":n} 连接时全量任务快照
      - 事件对象 {"type":"event","task_id":...,"kind":...,"seq":...,"data":...}
      - 现场画面事件 kind="frame"，仅推给订阅了该任务（或 "*"）的连接

    客户端 → 服务端:
      - "ping" / "pong"          保活
      - {"subscribe":"t-xxxx"}   订阅某任务的现场画面
      - {"unsubscribe":"t-xxxx"} 取消订阅
    """
    start_broadcasters()
    await manager.connect(websocket)
    task_registry.register_viewer(True)

    try:
        await websocket.send_json({
            "type": "snapshot",
            "tasks": task_registry.list_summaries(),
            "gate": task_registry.gate,
        })

        while True:
            try:
                raw = await asyncio.wait_for(websocket.receive_text(), timeout=30.0)
            except asyncio.TimeoutError:
                await websocket.send_text("ping")
                continue

            if raw == "ping":
                await websocket.send_text("pong")
                continue
            if raw == "pong":
                continue
            try:
                payload = json.loads(raw)
            except Exception:
                continue

            subs = manager.frame_subscriptions.setdefault(websocket, set())
            if payload.get("subscribe"):
                subs.add(payload["subscribe"])
            if payload.get("unsubscribe"):
                subs.discard(payload["unsubscribe"])
            if payload.get("subscribe_all"):
                subs.add("*")
            if payload.get("unsubscribe_all"):
                subs.clear()
    except WebSocketDisconnect:
        pass
    except Exception as e:  # noqa: BLE001
        print(f"[WS/tasks] Error: {type(e).__name__}: {e}")
    finally:
        manager.disconnect(websocket)
        task_registry.register_viewer(False)


@router.websocket("/ws/status")
async def websocket_status(websocket: WebSocket):
    """聚合状态（保留，旧前端仍可用）。"""
    await websocket.accept()
    try:
        while True:
            await websocket.send_json(crawler_manager.get_status())
            await asyncio.sleep(1)
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
