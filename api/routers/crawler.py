# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

"""任务控制与报告导出路由。格式细节统一交给 export_service。"""

import json
from typing import Any, Dict, List

from fastapi import APIRouter, HTTPException

from ..schemas import (
    CrawlerStartRequest,
    CrawlerStatusResponse,
    TaskSummary,
    GateRequest,
)
from ..services import crawler_manager, creator_resolver, export_service, task_registry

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


# ------------------------------------------------------------------ 导出
@router.get("/export/tasks")
async def export_tasks(format: str = "csv"):
    """导出当前所有任务的台账：csv / json / xlsx（xlsx 含汇总、事件、风控三张表）。"""
    fmt = format.lower()
    tasks = task_registry.list_summaries()
    stamp = export_service.stamp()

    if fmt == "json":
        return export_service.attachment(
            json.dumps(tasks, ensure_ascii=False, indent=2, default=str),
            f"tasks_{stamp}.json",
            "application/json; charset=utf-8",
        )

    if fmt == "xlsx":
        events_by_task: Dict[str, List[Dict[str, Any]]] = {}
        for summary in tasks:
            task = task_registry.get(str(summary["id"]))
            if task:
                events_by_task[str(summary["id"])] = list(task.events)
        return export_service.attachment(
            export_service.tasks_xlsx(tasks, events_by_task),
            f"tasks_{stamp}.xlsx",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )

    return export_service.attachment(
        export_service.tasks_csv(tasks),
        f"tasks_{stamp}.csv",
        "text/csv; charset=utf-8",
    )


@router.get("/tasks/{task_id}/export")
async def export_task(task_id: str, format: str = "md"):
    """导出单个任务的报告：md / json / xlsx。"""
    task = task_registry.get(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    fmt = format.lower()
    summary = task.summary()
    stem = f"{task_id}_{export_service.safe_name(str(summary.get('keyword') or 'task'))}_{export_service.stamp()}"

    if fmt == "json":
        return export_service.attachment(
            json.dumps({"summary": summary, "events": list(task.events)},
                       ensure_ascii=False, indent=2, default=str),
            f"{stem}.json",
            "application/json; charset=utf-8",
        )

    if fmt == "xlsx":
        return export_service.attachment(
            export_service.task_xlsx(task),
            f"{stem}.xlsx",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )

    return export_service.attachment(
        export_service.task_markdown(task),
        f"{stem}.md",
        "text/markdown; charset=utf-8",
    )


# ------------------------------------------------------------------ 创作者解析
@router.post("/resolve-creator")
async def resolve_creator(payload: Dict[str, Any]):
    """把一段分享文案/链接/短链解析成创作者 ID。

    body: {"platform": "dy", "text": "3.56 复制打开抖音... https://v.douyin.com/xxx/"}
    """
    platform = str(payload.get("platform") or "dy")
    text = str(payload.get("text") or "")
    return await creator_resolver.resolve_many(platform, text)
