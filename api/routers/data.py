# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

"""数据目录浏览 / 预览 / 下载。

抓取产物默认是 **jsonl**（`SAVE_DATA_OPTION="jsonl"`），所以这里必须原生支持
`.jsonl`：列表里能看到、能统计行数、能预览前 N 条、能原样下载。
"""

import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

router = APIRouter(prefix="/data", tags=["data"])

DATA_DIR = Path(__file__).parent.parent.parent / "data"

# 可浏览的文件类型：jsonl 是默认存储格式，必须在内
SUPPORTED_EXTENSIONS = {".json", ".jsonl", ".csv", ".xlsx", ".xls", ".md", ".txt"}

# 平台目录别名（data/ 下既有 dy 也有 douyin 这类目录，统一归一到短名）
PLATFORM_ALIASES = {
    "xhs": "xhs",
    "xiaohongshu": "xhs",
    "redbook": "xhs",
    "dy": "dy",
    "douyin": "dy",
    "ks": "ks",
    "kuaishou": "ks",
    "bili": "bili",
    "bilibili": "bili",
    "wb": "wb",
    "weibo": "wb",
    "tieba": "tieba",
    "baidutieba": "tieba",
    "zhihu": "zhihu",
}


def normalize_platform(name: str) -> Optional[str]:
    """把路径里出现的目录名归一成短平台名。"""
    key = name.strip().lower().replace("-", "").replace("_", "")
    return PLATFORM_ALIASES.get(key)


def detect_platform(rel_path: str) -> Optional[str]:
    """从相对路径里猜平台：取第一个能识别的目录/文件名片段。"""
    for part in Path(rel_path).parts:
        found = normalize_platform(part)
        if found:
            return found
    lowered = rel_path.lower()
    for token, short in PLATFORM_ALIASES.items():
        if token in lowered:
            return short
    return None


def _count_lines(path: Path) -> Optional[int]:
    """jsonl / csv / txt 的行数（csv 去掉表头）。"""
    try:
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            total = sum(1 for line in f if line.strip())
        return max(0, total - 1) if path.suffix.lower() == ".csv" else total
    except Exception:  # noqa: BLE001
        return None


def get_file_info(file_path: Path) -> Dict[str, Any]:
    """文件元信息：大小、修改时间、条数、平台、类型。"""
    stat = file_path.stat()
    rel = str(file_path.relative_to(DATA_DIR)).replace("\\", "/")
    record_count: Optional[int] = None
    suffix = file_path.suffix.lower()

    try:
        if suffix == ".json":
            with open(file_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, list):
                record_count = len(data)
            else:
                record_count = 1
        elif suffix in (".jsonl", ".csv"):
            record_count = _count_lines(file_path)
        elif suffix in (".xlsx", ".xls"):
            import pandas as pd  # 局部导入：没装 pandas 也不影响 JSON/JSONL 浏览

            record_count = len(pd.read_excel(file_path, usecols=[0]))
    except Exception:  # noqa: BLE001
        record_count = None

    return {
        "name": file_path.name,
        "path": rel,
        "size": stat.st_size,
        "modified_at": stat.st_mtime,
        "record_count": record_count,
        "type": suffix[1:] if suffix else "unknown",
        "platform": detect_platform(rel),
    }


@router.get("/files")
async def list_data_files(platform: Optional[str] = None, file_type: Optional[str] = None):
    """数据文件列表（可按平台 / 类型过滤，平台支持 dy/douyin 这类别名）。"""
    if not DATA_DIR.exists():
        return {"files": []}

    wanted_platform = normalize_platform(platform) if platform else None
    files: List[Dict[str, Any]] = []

    for root, _dirs, filenames in os.walk(DATA_DIR):
        root_path = Path(root)
        for filename in filenames:
            file_path = root_path / filename
            if file_path.suffix.lower() not in SUPPORTED_EXTENSIONS:
                continue
            try:
                info = get_file_info(file_path)
            except Exception:  # noqa: BLE001
                continue
            if wanted_platform and info["platform"] != wanted_platform:
                continue
            if file_type and info["type"] != file_type.lower().lstrip("."):
                continue
            files.append(info)

    files.sort(key=lambda x: x["modified_at"], reverse=True)
    return {"files": files}


def _resolve(file_path: str) -> Path:
    full_path = DATA_DIR / file_path
    if not full_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    if not full_path.is_file():
        raise HTTPException(status_code=400, detail="Not a file")
    try:
        full_path.resolve().relative_to(DATA_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=403, detail="Access denied")
    return full_path


@router.get("/files/{file_path:path}")
async def get_file_content(file_path: str, preview: bool = True, limit: int = 100):
    """预览前 N 条（preview=true）或直接下载原文件。"""
    full_path = _resolve(file_path)
    suffix = full_path.suffix.lower()

    if not preview:
        return FileResponse(path=full_path, filename=full_path.name,
                            media_type="application/octet-stream")

    try:
        if suffix == ".json":
            with open(full_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, list):
                return {"data": data[:limit], "total": len(data)}
            return {"data": data, "total": 1}

        if suffix == ".jsonl":
            rows: List[Any] = []
            total = 0
            with open(full_path, "r", encoding="utf-8", errors="replace") as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    total += 1
                    if len(rows) < limit:
                        try:
                            rows.append(json.loads(line))
                        except json.JSONDecodeError:
                            rows.append({"_raw": line[:500]})
            columns: List[str] = []
            for row in rows:
                if isinstance(row, dict):
                    for key in row:
                        if key not in columns:
                            columns.append(key)
            return {"data": rows, "total": total, "columns": columns or None}

        if suffix == ".csv":
            import csv

            with open(full_path, "r", encoding="utf-8", errors="replace") as f:
                reader = csv.DictReader(f)
                rows = []
                total = 0
                for row in reader:
                    total += 1
                    if len(rows) < limit:
                        rows.append(row)
            return {"data": rows, "total": total}

        if suffix in (".xlsx", ".xls"):
            import pandas as pd

            df = pd.read_excel(full_path, nrows=limit)
            total = len(pd.read_excel(full_path, usecols=[0]))
            rows = df.where(pd.notnull(df), None).to_dict(orient="records")
            return {"data": rows, "total": total, "columns": list(df.columns)}

        if suffix in (".md", ".txt"):
            with open(full_path, "r", encoding="utf-8", errors="replace") as f:
                lines = [line.rstrip("\n") for line in f]
            return {"data": [{"line": i + 1, "text": t} for i, t in enumerate(lines[:limit])],
                    "total": len(lines), "columns": ["line", "text"]}

        raise HTTPException(status_code=400, detail="Unsupported file type for preview")
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid JSON file")
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=str(exc))


@router.get("/download/{file_path:path}")
async def download_file(file_path: str):
    """原样下载（浏览器另存为）。"""
    full_path = _resolve(file_path)
    return FileResponse(path=full_path, filename=full_path.name,
                        media_type="application/octet-stream")


def _read_records(full_path: Path, limit: int) -> tuple[List[Dict[str, Any]], List[str]]:
    """把 data/ 下的 jsonl / json / csv / xlsx 统一读成记录列表，供规范化导出复用。"""
    import csv
    import json

    suffix = full_path.suffix.lower()
    rows: List[Dict[str, Any]] = []
    columns: List[str] = []

    if suffix == ".jsonl":
        with open(full_path, "r", encoding="utf-8", errors="replace") as f:
            for line in f:
                if limit > 0 and len(rows) >= limit:
                    break
                line = line.strip()
                if not line:
                    continue
                try:
                    item = json.loads(line)
                except json.JSONDecodeError:
                    item = {"_raw": line[:500]}
                rows.append(item if isinstance(item, dict) else {"value": item})
        for row in rows:
            for key in row:
                if key not in columns:
                    columns.append(key)
    elif suffix == ".json":
        with open(full_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        items = data if isinstance(data, list) else [data]
        for item in items[:limit] if limit > 0 else items:
            rows.append(item if isinstance(item, dict) else {"value": item})
        for row in rows:
            for key in row:
                if key not in columns:
                    columns.append(key)
    elif suffix == ".csv":
        with open(full_path, "r", encoding="utf-8-sig", errors="replace") as f:
            reader = csv.DictReader(f)
            columns = list(reader.fieldnames or [])
            for row in reader:
                if limit > 0 and len(rows) >= limit:
                    break
                rows.append(dict(row))
    elif suffix in (".xlsx", ".xls"):
        import pandas as pd

        df = pd.read_excel(full_path, nrows=limit if limit > 0 else None)
        columns = [str(c) for c in df.columns]
        rows = [
            {str(k): v for k, v in rec.items()}
            for rec in df.where(pd.notnull(df), None).to_dict(orient="records")
        ]
    else:
        raise HTTPException(status_code=400, detail="Unsupported file type for export")

    return rows, columns


@router.get("/export/{file_path:path}")
async def export_data_file(file_path: str, format: str = "xlsx", limit: int = 20000):
    """把采集结果转成规范化 Excel / CSV 下载（带表头样式、冻结首行、筛选）。"""
    from ..services import export_service

    full_path = _resolve(file_path)
    fmt = format.lower()
    rows, columns = _read_records(full_path, max(0, limit))
    stem = f"{full_path.stem}_{export_service.stamp()}"
    safe_stem = export_service.safe_name(stem, 80)

    if fmt == "csv":
        return export_service.attachment(
            export_service.records_csv(rows, columns),
            f"{safe_stem}.csv",
            "text/csv; charset=utf-8",
        )

    return export_service.attachment(
        export_service.records_xlsx(rows, columns, sheet_title=full_path.stem),
        f"{safe_stem}.xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


@router.get("/stats")
async def get_data_stats():
    """数据概览：文件数 / 总大小 / 按平台 / 按类型 / 最新更新时间。"""
    if not DATA_DIR.exists():
        return {"total_files": 0, "total_size": 0, "by_platform": {},
                "by_type": {}, "latest_at": None}

    stats: Dict[str, Any] = {
        "total_files": 0,
        "total_size": 0,
        "by_platform": {},
        "by_type": {},
        "latest_at": None,
    }

    for root, _dirs, filenames in os.walk(DATA_DIR):
        root_path = Path(root)
        for filename in filenames:
            file_path = root_path / filename
            if file_path.suffix.lower() not in SUPPORTED_EXTENSIONS:
                continue
            try:
                stat = file_path.stat()
            except Exception:  # noqa: BLE001
                continue
            stats["total_files"] += 1
            stats["total_size"] += stat.st_size
            stats["latest_at"] = max(stats["latest_at"] or 0, stat.st_mtime)

            file_type = file_path.suffix[1:].lower()
            stats["by_type"][file_type] = stats["by_type"].get(file_type, 0) + 1

            platform = detect_platform(str(file_path.relative_to(DATA_DIR)).replace("\\", "/"))
            if platform:
                stats["by_platform"][platform] = stats["by_platform"].get(platform, 0) + 1

    return stats
