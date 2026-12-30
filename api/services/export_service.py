# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

"""报告与表格导出服务。

集中处理三类导出，避免路由层堆砌格式细节：
  1. 任务台账：csv / json / xlsx（多 Sheet：汇总 + 事件时间线 + 风控异常）
  2. 单任务报告：md / json / xlsx（概览 + 事件时间线 + 风控异常）
  3. data/ 目录数据文件：转成规范化 xlsx / csv

仅使用 Python 标准库 + openpyxl，不改任何采集逻辑。
"""

from __future__ import annotations

import csv
import io
import json
import re
import time
from datetime import datetime
from typing import Any, Dict, Iterable, List, Optional, Sequence
from urllib.parse import quote

from fastapi.responses import Response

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

STATE_LABELS = {
    "queued": "排队中",
    "running": "运行中",
    "stopping": "停止中",
    "done": "已完成",
    "failed": "失败",
    "aborted": "已中止",
}

EXCEL_MAX_LEN = 32767
HEADER_FILL = "1E40AF"
HEADER_FONT = "FFFFFF"
STATE_STYLES = {
    "done": ("DCFCE7", "166534"),
    "running": ("DBEAFE", "1D4ED8"),
    "queued": ("F1F5F9", "475569"),
    "stopping": ("FEF3C7", "92400E"),
    "failed": ("FEE2E2", "991B1B"),
    "aborted": ("FFEDD5", "9A3412"),
}


def event_text(event: Dict[str, Any]) -> str:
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


def safe_name(text: str, limit: int = 40) -> str:
    cleaned = re.sub(r'[\\/:*?"<>|\s]+', "_", text).strip("_")
    return cleaned[:limit] or "task"


def stamp() -> str:
    return datetime.now().strftime("%Y%m%d_%H%M")


def attachment(content: str | bytes, filename: str, media_type: str) -> Response:
    return Response(
        content=content.encode("utf-8") if isinstance(content, str) else content,
        media_type=media_type,
        headers={
            "Content-Disposition": (
                f'attachment; filename="{quote(filename)}"; '
                f"filename*=UTF-8''{quote(filename)}"
            )
        },
    )


def _ts(value: Optional[float]) -> str:
    return datetime.fromtimestamp(value).strftime("%Y-%m-%d %H:%M:%S") if value else ""


def _duration(summary: Dict[str, Any]) -> int | str:
    started = summary.get("started_at")
    if not started:
        return ""
    return int((summary.get("ended_at") or time.time()) - started)


TASK_COLUMNS = [
    "任务号", "平台", "模式", "关键词", "状态", "内容", "评论", "失败", "风控",
    "进度(%)", "开始时间", "结束时间", "耗时(秒)", "最后动作", "错误原因",
]


def task_rows(tasks: List[Dict[str, Any]]) -> List[List[Any]]:
    rows = []
    for task in tasks:
        rows.append([
            task.get("id"),
            task.get("platform"),
            task.get("crawler_type"),
            task.get("keyword") or "",
            STATE_LABELS.get(task.get("state", ""), task.get("state", "")),
            task.get("items", 0),
            task.get("comments", 0),
            task.get("failed", 0),
            task.get("risk_hits", 0),
            task.get("progress", 0),
            _ts(task.get("started_at")),
            _ts(task.get("ended_at")),
            _duration(task),
            task.get("last_action") or "",
            task.get("error") or "",
        ])
    return rows


def tasks_csv(tasks: List[Dict[str, Any]]) -> str:
    buffer = io.StringIO()
    buffer.write("\ufeff")  # Excel 打开中文不乱码
    writer = csv.writer(buffer)
    # 兼容旧版 13 列表头（去掉新增的进度/错误列，避免老用户脚本错位）
    writer.writerow([c for c in TASK_COLUMNS if c not in ("进度(%)", "错误原因")])
    for row in task_rows(tasks):
        writer.writerow([row[0], row[1], row[2], row[3], row[4], row[5], row[6],
                         row[7], row[8], row[10], row[11], row[12], row[13]])
    return buffer.getvalue()


def _event_rows(events: Iterable[Dict[str, Any]], with_task: bool = True) -> List[List[Any]]:
    rows = []
    for event in events:
        if event.get("kind") == "frame":
            continue
        ts = datetime.fromtimestamp(event.get("ts", 0)).strftime("%Y-%m-%d %H:%M:%S")
        base = [ts, event.get("task_id", "")] if with_task else [ts]
        rows.append(base + [
            KIND_LABELS.get(event.get("kind", ""), event.get("kind", "")),
            event.get("data", {}).get("marker") or "",
            event_text(event),
        ])
    return rows


def task_markdown(task: Any) -> str:
    summary = task.summary()
    started = _ts(summary.get("started_at")) or "—"
    ended = _ts(summary.get("ended_at")) or "—"
    duration = f"{_duration(summary)} 秒" if summary.get("started_at") else "—"

    lines = [
        f"# 采集任务报告 · {summary['id']}",
        "",
        "| 项目 | 值 |",
        "| --- | --- |",
        f"| 平台 | {summary['platform']} |",
        f"| 模式 | {summary['crawler_type']} |",
        f"| 关键词 / ID | {summary.get('keyword') or '—'} |",
        f"| 状态 | {STATE_LABELS.get(summary['state'], summary['state'])} |",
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
    for row in _event_rows(events, with_task=False):
        lines.append(f"| {row[0]} | {row[1]} | {str(row[2]).replace('|', chr(92) + '|')[:160]} |")

    risks = [e for e in events if e.get("kind") in ("risk", "error")]
    if risks:
        lines += ["", "## 风控与异常", ""]
        for row in _event_rows(risks, with_task=False):
            lines.append(f"- `{row[0]}` {row[1]}：{row[2]}")

    lines += ["", f"> 由 Crawler Studio 生成于 {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}", ""]
    return "\n".join(lines)


# ------------------------------------------------------------------ Excel
def _safe_cell(value: Any) -> Any:
    """避免 Excel 单元格超限或把用户文本当公式执行。"""
    if value is None:
        return ""
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return value
    text = str(value)
    if text and text[0] in "=+-@":
        text = "'" + text
    return text[:EXCEL_MAX_LEN]


def _display_width(value: Any) -> int:
    text = "" if value is None else str(value)
    return sum(2 if ord(ch) > 127 else 1 for ch in text)


def _style_sheet(ws, headers: Sequence[str], rows: List[List[Any]],
                 state_col: Optional[int] = None, max_width: int = 52) -> None:
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    ws.append(list(headers))
    header_fill = PatternFill("solid", fgColor=HEADER_FILL)
    header_font = Font(color=HEADER_FONT, bold=True)
    for cell in ws[1]:
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(vertical="center")

    for row in rows:
        ws.append([_safe_cell(v) for v in row])

    for col_idx, header in enumerate(headers, start=1):
        width = _display_width(header) + 4
        for row in rows:
            if col_idx - 1 < len(row):
                width = max(width, _display_width(row[col_idx - 1]) + 2)
        ws.column_dimensions[get_column_letter(col_idx)].width = min(max(width, 10), max_width)

    if state_col:
        for row_idx, row in enumerate(rows, start=2):
            if state_col - 1 >= len(row):
                continue
            raw = str(row[state_col - 1])
            bg, fg = STATE_STYLES.get(raw, (None, None))
            if bg:
                cell = ws.cell(row=row_idx, column=state_col)
                cell.fill = PatternFill("solid", fgColor=bg)
                cell.font = Font(color=fg, bold=True)

    if rows:
        ws.freeze_panes = "A2"
        ws.auto_filter.ref = ws.dimensions
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            if isinstance(cell.value, str) and len(cell.value) > 60:
                cell.alignment = Alignment(wrap_text=True, vertical="top")


def _workbook_bytes(build) -> bytes:
    from openpyxl import Workbook

    wb = Workbook()
    wb.remove(wb.active)
    build(wb)
    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()


def tasks_xlsx(tasks: List[Dict[str, Any]],
               events_by_task: Optional[Dict[str, List[Dict[str, Any]]]] = None) -> bytes:
    """任务总览台账：汇总 + 事件时间线 + 风控异常。"""
    rows = task_rows(tasks)
    by_task = events_by_task or {}
    all_events = [e for t in tasks for e in by_task.get(str(t.get("id")), [])]

    def build(wb):
        ws = wb.create_sheet("任务汇总")
        _style_sheet(ws, TASK_COLUMNS, rows, state_col=5)
        timeline = _event_rows(all_events)
        if timeline:
            _style_sheet(wb.create_sheet("事件时间线"),
                         ["时间", "任务号", "类型", "标记", "内容"], timeline)
        risks = _event_rows([e for e in all_events if e.get("kind") in ("risk", "error")])
        if risks:
            _style_sheet(wb.create_sheet("风控与异常"),
                         ["时间", "任务号", "类型", "标记", "内容"], risks)

    return _workbook_bytes(build)


def task_xlsx(task: Any) -> bytes:
    """单任务报告：概览 + 事件时间线 + 风控异常。"""
    summary = task.summary()
    events = list(task.events)
    overview = [
        ["任务号", summary["id"]],
        ["平台", summary["platform"]],
        ["模式", summary["crawler_type"]],
        ["关键词 / ID", summary.get("keyword") or "—"],
        ["状态", STATE_LABELS.get(summary["state"], summary["state"])],
        ["开始时间", _ts(summary.get("started_at")) or "—"],
        ["结束时间", _ts(summary.get("ended_at")) or "—"],
        ["耗时(秒)", _duration(summary)],
        ["内容 / 评论", f"{summary['items']} / {summary['comments']}"],
        ["失败 / 风控", f"{summary['failed']} / {summary['risk_hits']}"],
        ["最后动作", summary.get("last_action") or "—"],
        ["CDP 端口", summary.get("cdp_port") or "—"],
        ["错误原因", summary.get("error") or "—"],
        ["导出时间", datetime.now().strftime("%Y-%m-%d %H:%M:%S")],
    ]
    timeline = _event_rows(events, with_task=False)
    risks = _event_rows([e for e in events if e.get("kind") in ("risk", "error")], with_task=False)

    def build(wb):
        _style_sheet(wb.create_sheet("任务概览"), ["项目", "值"], overview, max_width=90)
        if timeline:
            _style_sheet(wb.create_sheet("事件时间线"),
                         ["时间", "类型", "标记", "内容"], timeline)
        if risks:
            _style_sheet(wb.create_sheet("风控与异常"),
                         ["时间", "类型", "标记", "内容"], risks)

    return _workbook_bytes(build)


def records_xlsx(records: List[Dict[str, Any]], columns: Optional[List[str]] = None,
                 sheet_title: str = "采集数据") -> bytes:
    """把任意 dict 列表转成规范化 Excel（统一列、冻结表头、自动列宽）。"""
    cols = list(columns or [])
    for record in records:
        if isinstance(record, dict):
            for key in record:
                if key not in cols:
                    cols.append(key)
    rows = [
        [record.get(col) if isinstance(record, dict) else record for col in cols]
        for record in records
    ]

    def build(wb):
        _style_sheet(wb.create_sheet(sheet_title[:31] or "采集数据"), cols or ["内容"], rows, max_width=70)

    return _workbook_bytes(build)


def records_csv(records: List[Dict[str, Any]], columns: Optional[List[str]] = None) -> str:
    cols = list(columns or [])
    for record in records:
        if isinstance(record, dict):
            for key in record:
                if key not in cols:
                    cols.append(key)
    buffer = io.StringIO()
    buffer.write("\ufeff")
    writer = csv.writer(buffer)
    writer.writerow(cols)
    for record in records:
        writer.writerow([_safe_cell(record.get(col)) if isinstance(record, dict) else _safe_cell(record)
                         for col in cols])
    return buffer.getvalue()
