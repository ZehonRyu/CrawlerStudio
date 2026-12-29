# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

from typing import List

from fastapi import APIRouter, HTTPException

from ..schemas import (
    CrawlerStartRequest,
    CrawlerStatusResponse,
    TaskSummary,
    GateRequest,
)
from ..services import crawler_manager, task_registry

router = APIRouter(prefix="/crawler", tags=["crawler"])


# ------------------------------------------------------------------ 旧接口
@router.post("/start")
async def start_crawler(request: CrawlerStartRequest):
    """启动一个爬取任务（返回 task_id，供新前端做单任务控制）。"""
    task = await crawler_manager.start_task(request)
    return {
        "status": "ok",
        "message": "Task created",
        "task_id": task.id,
        "state": task.state,
    }


@router.post("/stop")
async def stop_crawler():
    """停止所有运行中的任务（旧接口语义）。"""
    stopped = await task_registry.stop_all()
    if stopped == 0:
        raise HTTPException(status_code=400, detail="No crawler is running")
    return {"status": "ok", "message": f"Stopped {stopped} task(s)"}


@router.get("/status", response_model=CrawlerStatusResponse)
async def get_crawler_status():
    """聚合状态（只要还有任务在跑就是 running）。"""
    return crawler_manager.get_status()


@router.get("/logs")
async def get_logs(limit: int = 100):
    logs = crawler_manager.logs[-limit:] if limit > 0 else crawler_manager.logs
    return {"logs": [log.model_dump() for log in logs]}


# ------------------------------------------------------------------ 任务级接口
@router.post("/tasks", response_model=TaskSummary)
async def create_task(request: CrawlerStartRequest):
    """新建任务：超过并发闸门时返回 queued。"""
    task = await task_registry.create_task(request)
    return task.summary()


@router.get("/tasks", response_model=List[TaskSummary])
async def list_tasks():
    return task_registry.list_summaries()


@router.get("/tasks/{task_id}", response_model=TaskSummary)
async def get_task(task_id: str):
    task = task_registry.get(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return task.summary()


@router.post("/tasks/{task_id}/stop")
async def stop_task(task_id: str):
    task = task_registry.get(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    ok = await task_registry.stop_task(task_id)
    if not ok:
        raise HTTPException(status_code=400, detail="Task is not running")
    return {"status": "ok", "message": f"Task {task_id} stopping"}


@router.get("/tasks/{task_id}/events")
async def get_task_events(task_id: str, after: int = 0, limit: int = 400):
    """断线重连时按 seq 补事件。"""
    task = task_registry.get(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return {"events": task_registry.events_after(task_id, after, limit)}


@router.get("/gate")
async def get_gate():
    return {"gate": task_registry.gate, "running": task_registry.running_count()}


@router.post("/gate")
async def set_gate(payload: GateRequest):
    task_registry.set_gate(payload.gate)
    return {"gate": task_registry.gate}
