# -*- coding: utf-8 -*-
"""E2E 测试用的假爬虫进程：不访问任何真实平台，只负责
1) 用分配到的 CDP 端口起一个 headless Chrome，打开本地假页面（页面里有时钟在跳，能证明画面是实时的）；
2) 按真实日志格式往 stdout 打印，让 EventParser / 任务卡片 / 事件流都跑起来。

仅测试用，不会被 api 或业务代码引用。
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

CHROME = r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"

FAKE_PAGE = """<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>模拟登录页</title>
<style>
  body{margin:0;font-family:system-ui,'PingFang SC','Microsoft YaHei',sans-serif;background:#f6f7fb;color:#0f172a}
  .bar{display:flex;align-items:center;gap:10px;padding:10px 16px;background:#fff;border-bottom:1px solid #e5e8f0;font-size:13px}
  .dot{width:8px;height:8px;border-radius:99px;background:#e11d48}
  .wrap{max-width:760px;margin:28px auto;background:#fff;border:1px solid #e5e8f0;border-radius:14px;padding:24px}
  h1{font-size:18px;margin:0 0 6px}
  p{font-size:13px;color:#475569;margin:0 0 18px}
  .grid{display:flex;gap:28px;align-items:center}
  canvas{border:1px solid #e5e8f0;border-radius:10px;background:#fff}
  .meta{font-size:12px;color:#64748b;line-height:1.9}
  .live{font-family:ui-monospace,Menlo,monospace;font-size:26px;color:#4f46e5;font-weight:600}
</style></head>
<body>
<div class="bar"><span class="dot"></span><span>模拟平台 · 登录页（仅本地测试，非真实站点）</span></div>
<div class="wrap">
  <h1>扫码登录</h1>
  <p>这是 E2E 测试用的假页面：下面的方块每秒重绘一次，用来验证「界面里的现场画面确实是实时的」。</p>
  <div class="grid">
    <canvas id="qr" width="180" height="180"></canvas>
    <div class="meta">
      <div>TASK<span id="task">-</span></div>
      <div>页面时钟 <span class="live" id="clock">--:--:--</span></div>
      <div>帧计数 <span id="frm">0</span></div>
    </div>
  </div>
</div>
<script>
  const c = document.getElementById('qr'), ctx = c.getContext('2d');
  let n = 0;
  function draw(){
    n++;
    ctx.fillStyle = '#fff'; ctx.fillRect(0,0,180,180);
    ctx.fillStyle = '#0f172a';
    const cell = 9;
    for (let y=0;y<20;y++) for (let x=0;x<20;x++){
      if (Math.random() > 0.55) ctx.fillRect(x*cell, y*cell, cell-1, cell-1);
    }
    // 三个定位角，看起来像二维码
    [[0,0],[13,0],[0,13]].forEach(([x,y])=>{
      ctx.fillStyle='#0f172a'; ctx.fillRect(x*cell,y*cell,7*cell,7*cell);
      ctx.fillStyle='#fff'; ctx.fillRect((x+1)*cell,(y+1)*cell,5*cell,5*cell);
      ctx.fillStyle='#0f172a'; ctx.fillRect((x+2)*cell,(y+2)*cell,3*cell,3*cell);
    });
    document.getElementById('clock').textContent = new Date().toLocaleTimeString('zh-CN',{hour12:false});
    document.getElementById('frm').textContent = n;
  }
  draw(); setInterval(draw, 1000);
  const q = new URLSearchParams(location.search);
  document.getElementById('task').textContent = q.get('task') || '-';
</script>
</body></html>
"""


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cdp_port", type=int, default=0)
    ap.add_argument("--user_data_dir", default="")
    ap.add_argument("--platform", default="xhs")
    ap.add_argument("--keywords", default="测试关键词")
    ap.add_argument("--task", default="t-test")
    args = ap.parse_args()

    tmp = Path(tempfile.mkdtemp(prefix="fakecrawl_"))
    page = tmp / "page.html"
    page.write_text(FAKE_PAGE, encoding="utf-8")

    chrome_proc = None
    if args.cdp_port and Path(CHROME).exists():
        profile = tmp / "profile"
        chrome_proc = subprocess.Popen(
            [
                CHROME,
                "--headless=new",
                f"--remote-debugging-port={args.cdp_port}",
                f"--user-data-dir={profile}",
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-gpu",
                "--window-size=1280,800",
                f"file:///{page.as_posix().lstrip('/')}?task={args.task}",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    time.sleep(2.0)

    kw = args.keywords.split(",")[0] if args.keywords else "测试关键词"
    print("[BilibiliCrawler.search] Begin search Bilibili keywords", flush=True)
    print(f"[BilibiliCrawler.search] Current search keyword: {kw}", flush=True)
    print("[BilibiliCrawler.search] 检测到登录态缺失，弹出登录二维码", flush=True)
    time.sleep(4.0)
    print("[BilibiliCrawler.search] 登录成功，继续抓取", flush=True)

    for page_no in range(1, 7):
        print(f"[BilibiliCrawler.search] search Bilibili keyword: {kw}, page: {page_no}", flush=True)
        for i in range(3):
            bvid = f"BV1{page_no}{i}xx{page_no}{i}yy{page_no}{i}"
            print(f"[get_video_detail_async_task] Begin get video detail, bvid: {bvid}", flush=True)
            print(f"[get_video_comments_async_task] Begin get video comments {bvid}", flush=True)
            print(f"[get_video_detail_async_task] Sleeping for 2.4 seconds after fetching video {bvid}", flush=True)
            time.sleep(0.9)
        if page_no == 2:
            print("[skip] Failed to get video detail, Id: 999888, 跳过继续", flush=True)

    print("[BilibiliCrawler.search] 抓取完成", flush=True)
    time.sleep(3.0)  # 留几秒让界面继续截到"已完成但页面仍在"的画面
    if chrome_proc:
        chrome_proc.terminate()
    return 0


if __name__ == "__main__":
    sys.exit(main())
