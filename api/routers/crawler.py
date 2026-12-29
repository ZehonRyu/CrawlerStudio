# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

import json
import re
import time
from datetime import datetime
from typing import Any, Dict, List
from urllib.parse import quote

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from ..schemas import (
    CrawlerStartRequest,
    CrawlerStatusResponse,
    TaskSummary,
    GateRequest,
)
from ..services import crawler_manager, task_registry

router = APIRouter(prefix="/crawler", tags=["crawler"])

# 事件类型 → 报告里的中文标签（和前端事件流保持一致）
KIND_LABELS = {
    "state": "状态",
    "progress": "进度",
    "item": "抓到内容",
    "comment": "抓到评论",
    "risk": "风控",
    "login": "登录",
    "error": "异常",
    "log": "日志",
    "frame": "画面",
}


def _event_text(event: Dict[str, Any]) -> str:
    """把一条事件压成一行可读文本（导出报告用）。"""
    data = event.get("data") or {}
    kind = event.get("kind")
    if kind == "state":
        return str(data.get("message") or data.get("state") or "")
    if kind == "progress":
        bits = []
        if data.get("keyword"):
            bits.append(f"关键词「{data['keyword']}」")
        if data.get("page"):
            bits.append(f"第 {data['page']} 页")
        if data.get("wait_sec"):
            bits.append(f"随机间隔 {data['wait_sec']}s")
        return " · ".join(bits)
    if kind == "item":
        return str(data.get("title") or data.get("content_id") or "抓到一条内容")
    if kind == "comment":
        return f"评论 {data.get('content_id', '')} x{data.get('count', 1)}"
    if kind == "risk":
        return f"{data.get('marker', '命中风控')}（{data.get('action', 'backoff')}）"
    if kind == "login":
        return "等待扫码登录" if data.get("status") == "need_qr" else "登录成功"
    if kind == "error":
        return str(data.get("message") or "")
    return str(data.get("message") or data.get("text") or "")


def _safe_name(text: str, limit: int = 40) -> str:
    cleaned = re.sub(r"[\\/:*?\"<>|\s]+", "_", text).strip("_")
    return cleaned[:limit] or "task"


def _task_markdown(task) -> str:
    summary = task.summary()
    started = datetime.fromtimestamp(summary["started_at"]).strftime("%Y-%m-%d %H:%M:%S") if summary.get("started_at") else "—"
    ended = datetime.fromtimestamp(summary["ended_at"]).strftime("%Y-%m-%d %H:%M:%S") if summary.get("ended_at") else "—"
    duration = "—"
    if summary.get("started_at"):
        end_ts = summary.get("ended_at") or datetime.now().timestamp()
        duration = f"{int(end_ts - summary['started_at'])} 秒"

    lines = [
        f"# 采集任务报告 · {summary['id']}",
        "",
        "| 项目 | 值 |",
        "| --- | --- |",
        f"| 平台 | {summary['platform']} |",
        f"| 模式 | {summary['crawler_type']} |",
        f"| 关键词 / ID | {summary.get('keyword') or '—'} |",
        f"| 状态 | {summary['state']} |",
        f"| 开始 / 结束 | {started} → {ended} |",
        f"| 耗时 | {duration} |",
        f"| 内容 / 评论 | {summary['items']} / {summary['comments']} |",
        f"| 失败 / 风控 | {summary['failed']} / {summary['risk_hits']} |",
        f"| 最后动作 | {summary.get('last_action') or '—'} |",
        f"| CDP 端口 | {summary.get('cdp_port') or '—'} |",
        "",
    ]
    if summary.get("error"):
        lines += ["## 失败原因", "", f"> {summary['error']}", ""]

    events = list(task.events)
    lines += ["## 事件时间线", "", "| 时间 | 类型 | 内容 |", "| --- | --- | --- |"]
    for event in events:
        if event.get("kind") == "frame":
            continue
        ts = datetime.fromtimestamp(event.get("ts", 0)).strftime("%H:%M:%S")
        label = KIND_LABELS.get(event.get("kind", ""), event.get("kind", ""))
        text = _event_text(event).replace("|", "\\|")
        lines.append(f"| {ts} | {label} | {text[:160]} |")

    risks = [e for e in events if e.get("kind") in ("risk", "error")]
    if risks:
        lines += ["", "## 风控与异常", ""]
        for event in risks:
            ts = datetime.fromtimestamp(event.get("ts", 0)).strftime("%H:%M:%S")
            lines.append(f"- `{ts}` {KIND_LABELS.get(event['kind'], event['kind'])}：{_event_text(event)}")

    lines += ["", f"> 由 Crawler Studio 生成于 {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}", ""]
    return "\n".join(lines)


def _attachment(content: str, filename: str, media_type: str) -> Response:
    return Response(
        content=content.encode("utf-8"),
        media_type=media_type,
        headers={
            "Content-Disposition": (
                f"attachment; filename=\"{quote(filename)}\"; "
                f"filename*=UTF-8''{quote(filename)}"
            )
        },
    )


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


@router.get("/export/tasks")
async def export_tasks(format: str = "csv"):
    """导出当前所有任务的汇总（一次批量采集的台账）。"""
    tasks = task_registry.list_summaries()
    if format.lower() == "json":
        return _attachment(
            json.dumps(tasks, ensure_ascii=False, indent=2, default=str),
            f"tasks_{datetime.now().strftime('%Y%m%d_%H%M')}.json",
            "application/json; charset=utf-8",
        )

    import csv
    import io

    buffer = io.StringIO()
    buffer.write("\ufeff")  # Excel 打开中文不乱码
    writer = csv.writer(buffer)
    writer.writerow([
        "任务号", "平台", "模式", "关键词", "状态", "内容", "评论",
        "失败", "风控", "开始时间", "结束时间", "耗时(秒)", "最后动作",
    ])
    for task in tasks:
        started = task.get("started_at")
        ended = task.get("ended_at")
        duration = int((ended or time.time()) - started) if started else ""
        writer.writerow([
            task.get("id"),
            task.get("platform"),
            task.get("crawler_type"),
            task.get("keyword") or "",
            task.get("state"),
            task.get("items", 0),
            task.get("comments", 0),
            task.get("failed", 0),
            task.get("risk_hits", 0),
            datetime.fromtimestamp(started).strftime("%Y-%m-%d %H:%M:%S") if started else "",
            datetime.fromtimestamp(ended).strftime("%Y-%m-%d %H:%M:%S") if ended else "",
            duration,
            task.get("last_action") or "",
        ])

    return _attachment(
        buffer.getvalue(),
        f"tasks_{datetime.now().strftime('%Y%m%d_%H%M')}.csv",
        "text/csv; charset=utf-8",
    )


@router.get("/tasks/{task_id}/events")
async def get_task_events(task_id: str, after: int = 0, limit: int = 400):
    """断线重连时按 seq 补事件。"""
    task = task_registry.get(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return {"events": task_registry.events_after(task_id, after, limit)}


@router.get("/tasks/{task_id}/export")
async def export_task(task_id: str, format: str = "md"):
    """导出单个任务的报告。

    - ``format=md``：人看的报告（参数、计数、事件时间线、风控与异常）
    - ``format=json``：机器用（summary + 全量事件）
    """
    task = task_registry.get(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    summary = task.summary()
    stamp = datetime.now().strftime("%Y%m%d_%H%M")
    stem = f"{task_id}_{_safe_name(str(summary.get('keyword') or 'task'))}_{stamp}"

    if format.lower() == "json":
        payload = {"summary": summary, "events": list(task.events)}
        return _attachment(
            json.dumps(payload, ensure_ascii=False, indent=2, default=str),
            f"{stem}.json",
            "application/json; charset=utf-8",
        )

    return _attachment(_task_markdown(task), f"{stem}.md", "text/markdown; charset=utf-8")


@router.get("/gate")
async def get_gate():
    return {"gate": task_registry.gate, "running": task_registry.running_count()}


@router.post("/gate")
async def set_gate(payload: GateRequest):
    task_registry.set_gate(payload.gate)
    return {"gate": task_registry.gate}
