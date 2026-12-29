# -*- coding: utf-8 -*-
"""事件解析自测：喂真实日志串，确认能识别 进度 / 内容 / 评论 / 风控 / 错误。

用法： .venv\\Scripts\\python.exe tests\\test_event_parser_smoke.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from api.services.event_parser import EventParser  # noqa: E402

SAMPLES = [
    "[XiaoHongShuCrawler.search] Begin search Xiaohongshu keywords",
    "[XiaoHongShuCrawler.search] Current search keyword: 编程副业",
    "[XiaoHongShuCrawler.search] search Xiaohongshu keyword: 编程副业, page: 2",
    "[get_note_detail_async_task] Begin get note detail, note_id: 65f3c8a2aa",
    "[get_note_detail_async_task] Begin get note detail, note_id: 65f3c8a2aa",   # 重复，不应再计数
    "[XiaoHongShuCrawler.get_comments] Begin get note id comments 65f3c8a2aa",
    "[get_note_detail_async_task] Sleeping for 3.2 seconds after fetching note 65f3c8a2aa",
    "[skip] Failed to get note detail, Id: 123, 跳过继续",
    "[DouYinCrawler] RiskControlError: 访问频繁，本轮中止",
    "@@EVENT {\"kind\":\"item\",\"scope\":\"x\",\"data\":{\"content_id\":\"abc\"}}",
]

parser = EventParser("xhs")
kinds = []
for line in SAMPLES:
    events = parser.feed(line)
    kinds.extend(e["kind"] for e in events)
    print(f"{line[:60]:<62} -> {[e['kind'] for e in events]}  {json.dumps(events[0]['data'], ensure_ascii=False)[:80]}")

expected = {"progress", "item", "comment", "risk", "error"}
missing = expected - set(kinds)
print("\n命中类型:", sorted(set(kinds)))
print("缺失类型:", sorted(missing) or "无")
assert not missing, f"解析器漏了以下类型: {missing}"
print("OK")
