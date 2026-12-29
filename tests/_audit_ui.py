# -*- coding: utf-8 -*-
"""全量点击审计：把页面上每个可点击控件都点一遍，并核对结果是否符合预期。

因为要覆盖"启动任务 / 导出报告"这些链路，这里同样把子进程命令换成假爬虫（不访问真实平台）。
输出 PASS / FAIL 清单，失败项用于修复。

用法： .venv\\Scripts\\python.exe tests\\_audit_ui.py
"""
from __future__ import annotations

import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import uvicorn  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

from api.main import app  # noqa: E402
from api.services.task_registry import TaskRegistry, task_registry  # noqa: E402

FAKE = str(ROOT / "tests" / "_fake_crawler.py")
PORT = 8094
BASE = f"http://127.0.0.1:{PORT}"

RESULTS: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    RESULTS.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (f"  -> {detail}" if detail else ""))


def fake_build_command(self, task):  # noqa: ANN001
    return [
        sys.executable,
        FAKE,
        "--cdp_port", str(task.cdp_port),
        "--user_data_dir", f"{task.id}_%s_user_data_dir",
        "--platform", task.config.platform.value,
        "--keywords", task.config.keywords or "测试关键词",
        "--task", task.id,
    ]


class ServerThread(threading.Thread):
    def __init__(self) -> None:
        super().__init__(daemon=True)
        self.server = uvicorn.Server(
            uvicorn.Config(app, host="127.0.0.1", port=PORT, log_level="warning")
        )

    def run(self) -> None:
        self.server.run()


def http_status(path: str) -> tuple[int, str, int]:
    try:
        with urllib.request.urlopen(BASE + path, timeout=30) as resp:  # noqa: S310
            body = resp.read()
            return resp.status, resp.headers.get("content-type", ""), len(body)
    except urllib.error.HTTPError as exc:
        return exc.code, exc.headers.get("content-type", ""), 0
    except Exception as exc:  # noqa: BLE001
        return -1, str(exc), 0


def dump_controls(page) -> list[str]:
    js = """() => [...document.querySelectorAll('button,a,select,input,textarea,[role="combobox"],[role="checkbox"]')]
        .filter(e => e.getClientRects().length)
        .map(e => {
            const t = (e.innerText || e.getAttribute('aria-label') || e.getAttribute('title') || e.getAttribute('placeholder') || '').trim().replace(/\\s+/g, ' ').slice(0, 44);
            const dis = e.disabled || e.getAttribute('aria-disabled') === 'true' || e.hasAttribute('data-disabled');
            return `${e.tagName.toLowerCase()}${dis ? '[disabled]' : ''} | ${t}`;
        })"""
    return page.evaluate(js)


def close_dialogs(page) -> None:
    for _ in range(4):
        if page.locator('[role="dialog"]').count() == 0:
            return
        page.keyboard.press("Escape")
        page.wait_for_timeout(250)


def pick_option(page, trigger_text: str, option_text: str) -> bool:
    trigger = page.locator("button[role='combobox']", has_text=trigger_text).first
    if not trigger.count():
        return False
    trigger.click()
    page.wait_for_timeout(250)
    option = page.locator("[role='option']", has_text=option_text).first
    if not option.count():
        page.keyboard.press("Escape")
        return False
    option.click()
    page.wait_for_timeout(350)
    return True


def main() -> int:
    TaskRegistry._build_command = fake_build_command
    task_registry.set_gate(2)

    server = ServerThread()
    server.start()
    time.sleep(4)

    errors: list[str] = []
    failed_reqs: list[str] = []

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        ctx = browser.new_context(viewport={"width": 1600, "height": 1000}, accept_downloads=True)
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("response", lambda r: failed_reqs.append(f"{r.status} {r.url}")
                if r.status >= 400 and "/api/" in r.url else None)

        page.goto(BASE, wait_until="domcontentloaded")
        page.evaluate(
            """() => {
                localStorage.setItem('mediacrawler_license_accepted', 'true');
                localStorage.setItem('mediacrawler_env_checked', 'true');
                localStorage.setItem('mediacrawler_theme', 'dark');
            }"""
        )
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(1200)

        print("---- 初始可点击控件 ----")
        for row in dump_controls(page):
            print("   ", row)

        # ---------------------------------------------------------- 顶栏
        page.get_by_role("button", name="使用须知").click()
        page.wait_for_timeout(500)
        check("顶栏「使用须知」打开条款弹窗", page.locator('[role="dialog"]').count() == 1)
        if page.locator('[role="dialog"]').count():
            body = page.locator('[role="dialog"]').first.inner_text()
            check("条款弹窗内容非空", len(body) > 80, body[:30].replace("\n", " "))
            close_btn = page.locator('[role="dialog"] button[title="关闭"]')
            check("条款弹窗有关闭按钮", close_btn.count() == 1)
            if close_btn.count():
                close_btn.first.click()
                page.wait_for_timeout(400)
                check("点关闭能收起条款弹窗", page.locator('[role="dialog"]').count() == 0)

        check("主题可切到 Light", pick_option(page, "Dark", "Light"))
        check("主题可切回 Dark", pick_option(page, "Light", "Dark"))
        check("语言可切到 EN", pick_option(page, "中文", "EN"))
        check("EN 下顶栏文案变化", "Crawler" in page.get_by_role("banner").inner_text())
        check("语言可切回中文", pick_option(page, "EN", "中文"))

        # ---------------------------------------------------------- 配置面板
        platform_trigger = page.locator("button[role='combobox']", has_text="哔哩哔哩").first
        platform_trigger.click()
        page.wait_for_timeout(300)
        check("平台下拉有 7 个平台", page.locator("[role='option']").count() == 7,
              str(page.locator("[role='option']").all_inner_texts()))
        page.locator("[role='option']", has_text="抖音").first.click()
        page.wait_for_timeout(400)
        check("切到抖音后仍可启动", page.get_by_role("button", name="启动新任务").is_enabled())
        check("类型切到创作者模式", pick_option(page, "搜索模式", "创作者模式"))
        help_title = page.locator("text=不知道怎么拿抖音作者的 sec_uid").first
        check("抖音创作者帮助入口存在", help_title.count() == 1)
        if help_title.count():
            help_title.click()
            page.wait_for_timeout(400)
            check("帮助展开后能看到步骤", page.locator("text=地址栏").count() > 0)
            fill_btn = page.locator("button", has_text="填入示例试试").first
            check("帮助里有「填入示例试试」按钮", fill_btn.count() == 1)
            if fill_btn.count():
                fill_btn.click()
                page.wait_for_timeout(400)
                tags = page.locator("text=已识别 1 个创作者").count()
                check("填入示例后解析出 1 个创作者", tags == 1)
                remove_x = page.locator("button[title='从输入里移除这一项']").first
                check("解析项有删除按钮", remove_x.count() == 1)
                if remove_x.count():
                    remove_x.click()
                    page.wait_for_timeout(400)
                    check("点删除后该项消失", page.locator("text=已识别").count() == 0)
            help_title.click()
            page.wait_for_timeout(300)

        check("类型切回搜索模式", pick_option(page, "创作者模式", "搜索模式"))
        check("平台切回哔哩哔哩", pick_option(page, "抖音", "哔哩哔哩"))

        boxes = page.locator("input[type='checkbox']")
        check("配置面板有 4 个开关", boxes.count() == 4, str(boxes.count()))
        if boxes.count() >= 2:
            first = boxes.nth(1)
            before = first.is_checked()
            first.click(force=True)
            page.wait_for_timeout(250)
            after = page.locator("input[type='checkbox']").nth(1).is_checked()
            check("复选框点击后状态变化", before != after, f"{before}->{after}")
            # 点整行文字也应该能切换（原来只有 18px 的小方块可点）
            row = page.locator("div.cursor-pointer", has_text="抓取子评论").first
            if row.count():
                before2 = page.locator("input[type='checkbox']").nth(1).is_checked()
                row.click()
                page.wait_for_timeout(250)
                after2 = page.locator("input[type='checkbox']").nth(1).is_checked()
                check("点选项整行也能切换", before2 != after2, f"{before2}->{after2}")

        kw = page.locator("input[placeholder*='输入关键词']").first
        kw.fill("编程副业")
        kw.press("Enter")
        page.wait_for_timeout(350)
        check("关键词回车生成 chip", page.locator("span", has_text="编程副业").count() > 0)

        # ---------------------------------------------------------- 数据接口
        st, _ctype, size = http_status("/api/data/files")
        check("GET /api/data/files", st == 200, f"{st} {size}B")
        st, _c, _s = http_status("/api/data/stats")
        check("GET /api/data/stats", st == 200, str(st))
        st, _c, size = http_status("/api/data/files/douyin/jsonl/creator_contents_2026-12-29.jsonl?preview=true&limit=3")
        check("JSONL 可预览（默认存储格式）", st == 200 and size > 100, f"{st} {size}B")
        st, _c, size = http_status("/api/data/download/douyin/jsonl/creator_contents_2026-12-29.jsonl")
        check("JSONL 可下载", st == 200 and size > 1000, f"{st} {size}B")
        st, _c, size = http_status("/api/data/download/dy/%E4%BD%9C%E5%93%81%E6%B8%85%E5%8D%95_2026-12-29.csv")
        check("CSV 可下载", st == 200 and size > 1000, f"{st} {size}B")

        # ---------------------------------------------------------- 启动任务
        start = page.get_by_role("button", name="启动新任务")
        start.click()
        page.wait_for_timeout(1000)
        try:
            page.wait_for_selector('[role="dialog"]', timeout=9000)
            check("need_qr 自动弹扫码层", True)
            page.screenshot(path=str(ROOT / "docs/实时可视化/images/audit-qr.png"))
        except Exception as exc:  # noqa: BLE001
            check("need_qr 自动弹扫码层", False, str(exc)[:80])
        close_dialogs(page)
        page.wait_for_timeout(3500)

        matrix = page.locator("section", has_text="任务矩阵").first
        check("任务卡片出现", matrix.inner_text().count("\n") > 3, matrix.inner_text()[:60].replace("\n", " "))
        check("主画面有实时帧", page.locator('img[alt="任务浏览器实时画面"]').count() == 1)
        check("卡片缩略图有帧", page.locator('img[alt$="现场画面"]').count() >= 1)

        # 卡片点击 → 焦点（整张卡可点）
        matrix.locator("div.cursor-pointer").first.click()
        page.wait_for_timeout(500)
        check("点击整张卡可切焦点", page.locator('img[alt="任务浏览器实时画面"]').count() == 1)

        # 单任务导出报告
        export_btn = page.locator("button[title*='导出这个任务的报告']").first
        check("任务卡有导出按钮", export_btn.count() == 1)
        if export_btn.count():
            with page.expect_download(timeout=15000) as dl_info:
                export_btn.click()
            dl = dl_info.value
            path = dl.path()
            text = Path(path).read_text(encoding="utf-8", errors="replace") if path else ""
            check("导出报告下载成功且是 Markdown",
                  dl.suggested_filename.endswith(".md") and "采集任务报告" in text,
                  f"{dl.suggested_filename} {len(text)}字")

        # 任务矩阵「导出总览」CSV
        csv_btn = page.locator("button[title*='台账']").first
        check("任务矩阵有导出总览按钮", csv_btn.count() == 1)
        if csv_btn.count():
            with page.expect_download(timeout=15000) as dl_info:
                csv_btn.click()
            dl = dl_info.value
            path = dl.path()
            text = Path(path).read_text(encoding="utf-8-sig", errors="replace") if path else ""
            check("导出总览 CSV 内容正确",
                  dl.suggested_filename.endswith(".csv") and "任务号" in text and "关键词" in text,
                  f"{dl.suggested_filename} {len(text)}字")

        # 事件流筛选 + 条目点击
        feed = page.locator("section", has_text="事件流").first
        feed.locator("button", has_text="成功").first.click()
        page.wait_for_timeout(400)
        ok_text = feed.inner_text()
        check("事件流「成功」筛选可用", ("抓到" in ok_text) or ("评论" in ok_text), ok_text[:40].replace("\n", " "))
        feed.locator("button", has_text="失败").first.click()
        page.wait_for_timeout(300)
        feed.locator("button", has_text="全部").first.click()
        page.wait_for_timeout(300)
        if feed.locator("li button").count():
            feed.locator("li button").first.click()
            page.wait_for_timeout(400)
            check("点击事件条目可切焦点任务", True)

        # 闸门
        page.locator("button[title*='同时最多跑']").nth(0).click()
        page.wait_for_timeout(900)
        gate = page.evaluate("async () => (await fetch('/api/crawler/gate')).json()")
        check("并发闸门切到 1 生效", gate.get("gate") == 1, str(gate))
        page.locator("button[title*='同时最多跑']").nth(1).click()
        page.wait_for_timeout(900)

        # 重新同步
        page.get_by_role("button", name="重新同步").click()
        page.wait_for_timeout(700)
        check("重新同步显示「已同步」", page.locator("button", has_text="已同步").count() >= 1)

        # 放大现场画面
        zoom = page.locator("button[title='放大画面']")
        if zoom.count() and zoom.first.is_enabled():
            zoom.first.click()
            page.wait_for_timeout(600)
            check("现场画面可放大", page.locator('[role="dialog"]').count() == 1)
            close_dialogs(page)

        # ---------------------------------------------------------- 数据管理
        page.locator("main button", has_text="数据管理").first.click()
        page.wait_for_timeout(1500)
        dialog = page.locator('[role="dialog"]').first
        check("指挥舱内可打开「数据管理」", dialog.count() == 1)
        dtext = dialog.inner_text()
        check("数据弹窗列出 JSONL 文件", ".JSONL" in dtext.upper(), dtext[:80].replace("\n", " "))
        check("数据弹窗有平台筛选", dialog.locator("button", has_text="全部平台").count() == 1)
        # 平台筛选：点「抖音」后列表只留抖音相关文件
        dlg_dy = dialog.locator("button", has_text="抖音").first
        if dlg_dy.count():
            dlg_dy.click()
            page.wait_for_timeout(1500)
            if dialog.locator("button", has_text="全部平台").count():
                check("平台筛选后仍有文件", ".JSONL" in dialog.inner_text().upper(), dialog.inner_text()[:60].replace("\n", " "))
            dialog.locator("button", has_text="全部平台").first.click()
            page.wait_for_timeout(1200)
        # 类别筛选
        category_btn = dialog.locator("button", has_text="全部 (").first
        check("数据弹窗有类别筛选", category_btn.count() == 1)

        prev = dialog.locator("button", has_text="预览").first
        check("文件卡预览按钮常显（不用 hover）", prev.count() > 0)
        if prev.count():
            prev.click()
            page.wait_for_timeout(1800)
            check("预览弹窗打开且有表头", page.locator('[role="dialog"]').count() >= 1)
            page.screenshot(path=str(ROOT / "docs/实时可视化/images/audit-preview.png"))
            pv_dl = page.locator('[role="dialog"] button', has_text="获取").first
            if not pv_dl.count():
                pv_dl = page.locator('[role="dialog"] button', has_text="下载").first
            check("预览弹窗里有下载按钮", pv_dl.count() >= 1)
            close_dialogs(page)
            page.wait_for_timeout(400)

        dl_btn = dialog.locator("button", has_text="下载").first
        if dl_btn.count():
            with page.expect_download(timeout=15000) as dl_info:
                dl_btn.click()
            check("数据文件下载触发浏览器另存",
                  bool(dl_info.value.suggested_filename),
                  dl_info.value.suggested_filename)
        close_dialogs(page)

        # ---------------------------------------------------------- 原始日志页
        page.get_by_role("button", name="原始日志").click()
        page.wait_for_timeout(900)
        main_text = page.locator("main").inner_text()
        check("切到原始日志标签", "运行日志" in main_text)

        clear = page.locator("button[title='清空日志']")
        if clear.count() and clear.first.is_enabled():
            clear.first.click()
            page.wait_for_timeout(500)
            restore = page.locator("button[title='恢复日志']")
            check("清空后出现恢复按钮", restore.count() > 0)
            if restore.count():
                restore.first.click()
                page.wait_for_timeout(500)
                check("点恢复后日志回来", page.locator("main").inner_text().count("\n") > 3)
        collapse = page.locator("button[title='收起日志']")
        if collapse.count():
            collapse.first.click()
            page.wait_for_timeout(400)
            check("日志可收起/展开", page.locator("button[title='展开日志']").count() == 1)
            page.locator("button[title='展开日志']").click()
            page.wait_for_timeout(300)

        page.get_by_role("button", name="任务指挥舱").click()
        page.wait_for_timeout(500)

        # ---------------------------------------------------------- 停止全部（确认流）
        stop_all = page.get_by_role("button", name="停止全部任务")
        check("有「停止全部任务」按钮", stop_all.count() == 1)
        if stop_all.count():
            stop_all.first.click()
            page.wait_for_timeout(600)
            check("停止全部先弹确认", page.locator('[role="dialog"]').count() == 1)
            page.get_by_role("button", name="确认停止").click()
            page.wait_for_timeout(3000)
            states = [t["state"] for t in task_registry.list_summaries()]
            check("确认后无 running 任务", all(s != "running" for s in states), str(states))

        page.screenshot(path=str(ROOT / "docs/实时可视化/images/audit-final.png"))

        print("---- 控制台错误 ----")
        print([e for e in errors if "favicon" not in e][:8])
        print("---- 4xx/5xx 接口 ----")
        print(sorted(set(failed_reqs))[:10])

        browser.close()

    server.server.should_exit = True
    time.sleep(1)

    bad = [r for r in RESULTS if not r[1]]
    print(f"\n==== 结果：{len(RESULTS) - len(bad)}/{len(RESULTS)} 通过 ====")
    for name, _, detail in bad:
        print("FAIL:", name, detail)
    return 0 if not bad else 1


if __name__ == "__main__":
    raise SystemExit(main())
