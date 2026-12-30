# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

"""创作者主页解析。

用户复制过来的往往是手机分享的一整段文案，里面混着短链、表情和中文。
这里把它拆开，落到真正的创作者 ID：

1. 已经是 ID（抖音 sec_uid / 小红书 user_id / B站 mid ...）→ 直接返回
2. 是主页长链 → 正则取出 ID
3. 是短链（v.douyin.com / xhslink.com / b23.tv）→ 跟随 302 跳转，从落地 URL 取 ID
"""

from __future__ import annotations

import re
from typing import Dict, List, Optional, Tuple

import httpx

UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36"
)

MAX_REDIRECTS = 4
TIMEOUT = 12.0

# 各平台的「主页链接」与「裸 ID」形态
PROFILE_PATTERNS: Dict[str, List[re.Pattern]] = {
    "dy": [
        re.compile(r"douyin\.com/user/([A-Za-z0-9_-]{10,})"),
        re.compile(r"iesdouyin\.com/share/user/([A-Za-z0-9_-]{10,})"),
    ],
    "xhs": [
        re.compile(r"xiaohongshu\.com/user/profile/([0-9a-fA-F]{10,})"),
    ],
    "bili": [
        re.compile(r"space\.bilibili\.com/(\d+)"),
        re.compile(r"bilibili\.com/space/(\d+)"),
    ],
    "wb": [
        re.compile(r"weibo\.(?:com|cn)/u/(\d+)"),
        re.compile(r"weibo\.(?:com|cn)/(\d{8,})"),
    ],
    "ks": [
        re.compile(r"kuaishou\.com/profile/([A-Za-z0-9_-]{6,})"),
        re.compile(r"v\.kuaishou\.com/([A-Za-z0-9_-]+)"),
    ],
    "tieba": [
        re.compile(r"tieba\.baidu\.com/home/main\?id=([A-Za-z0-9_%]+)"),
    ],
    "zhihu": [
        re.compile(r"zhihu\.com/people/([A-Za-z0-9_%-]+)"),
    ],
}

# 裸 ID 形态（没有链接时按平台校验）
BARE_ID_PATTERNS: Dict[str, re.Pattern] = {
    "dy": re.compile(r"^MS4wLjABAAAA[\w-]{10,}$"),
    "xhs": re.compile(r"^[0-9a-f]{24}$"),
    "bili": re.compile(r"^\d{3,}$"),
    "wb": re.compile(r"^\d{6,}$"),
    "ks": re.compile(r"^[A-Za-z0-9_-]{6,}$"),
    "zhihu": re.compile(r"^[A-Za-z0-9_%-]{3,}$"),
    "tieba": re.compile(r"^[A-Za-z0-9_%]{3,}$"),
}

SHORT_HOSTS = ("v.douyin.com", "xhslink.com", "b23.tv", "v.kuaishou.com", "t.cn")

URL_RE = re.compile(r"https?://[^\s，。、；;）)\]】\"']+")

# 抖音分享链接常把 sec_uid 放在 query 里（如 iesdouyin.com/share/user/1018...?sec_uid=MS4w...）
SEC_UID_QUERY = re.compile(r"[?&]sec_uid=([\w-]{10,})")


def _extract_urls(text: str) -> List[str]:
    return URL_RE.findall(text or "")


def _match_profile(platform: str, text: str) -> Optional[str]:
    # sec_uid 优先：同一条链接里数字 uid 和 sec_uid 可能并存，爬虫要的是后者
    m = SEC_UID_QUERY.search(text)
    if m and platform == "dy":
        return m.group(1)
    for pat in PROFILE_PATTERNS.get(platform, []):
        m = pat.search(text)
        if m:
            return m.group(1)
    return None


async def follow_redirects(url: str) -> str:
    """跟随短链跳转，返回落地 URL（失败则原样返回）。"""
    current = url
    async with httpx.AsyncClient(
        headers={"User-Agent": UA, "Accept-Language": "zh-CN,zh;q=0.9"},
        timeout=TIMEOUT,
    ) as client:
        for _ in range(MAX_REDIRECTS):
            try:
                resp = await client.get(current, follow_redirects=False)
            except Exception:
                return current
            if resp.status_code in (301, 302, 303, 307, 308):
                nxt = resp.headers.get("Location") or ""
                if not nxt:
                    return current
                if nxt.startswith("/"):
                    base = httpx.URL(str(resp.url))
                    nxt = str(base.copy_with(path=nxt))
                current = nxt
                continue
            return str(resp.url)
    return current


async def resolve(platform: str, text: str) -> Dict[str, object]:
    """把一段分享文案解析成创作者 ID。

    返回：
      {"ok": true, "id": "MS4w...", "source": "profile-link|short-link|bare-id"}
      {"ok": false, "reason": "...", "needs_manual": true}
    """
    raw = (text or "").strip()
    result: Dict[str, object] = {"ok": False, "platform": platform, "input": raw}

    if not raw:
        result.update(reason="没有内容可解析", needs_manual=True)
        return result

    # 1) 文本里已经是主页长链
    direct = _match_profile(platform, raw)
    if direct:
        result.update(ok=True, id=direct, source="profile-link")
        return result

    # 2) 裸 ID
    bare = BARE_ID_PATTERNS.get(platform)
    if bare and bare.match(raw):
        result["ok"] = True
        result["id"] = raw
        result["source"] = "bare-id"
        return result

    # 3) 短链：跟随后再匹配一次
    for url in _extract_urls(raw):
        if not any(host in url for host in SHORT_HOSTS):
            # 长链但平台不匹配时也尝试跟随一次（有的分享链会二次跳转）
            continue
        final = await follow_redirects(url)
        result["resolved_url"] = final
        got = _match_profile(platform, final)
        if got:
            result.update(ok=True, id=got, source="short-link")
            return result
        # 落地页可能还是另一个短链，再匹配一次全平台
        for other in PROFILE_PATTERNS.values():
            for pat in other:
                m = pat.search(final)
                if m:
                    result.update(
                        ok=True,
                        id=m.group(1),
                        source="short-link",
                        platform_mismatch=True,
                    )
                    return result

    result.update(
        reason="没能从这段内容里认出创作者 ID",
        needs_manual=True,
    )
    return result


async def resolve_many(platform: str, text: str) -> Dict[str, object]:
    """多行输入逐行解析，返回命中的 ID 列表（去重保序）。"""
    lines = [ln for ln in (text or "").splitlines() if ln.strip()]
    ids: List[str] = []
    details: List[Dict[str, object]] = []
    for ln in lines:
        one = await resolve(platform, ln)
        if one.get("ok") and one.get("id"):
            cid = str(one["id"])
            if cid not in ids:
                ids.append(cid)
            details.append({"input": ln.strip()[:120], "id": cid, "source": one.get("source")})
        else:
            details.append({"input": ln.strip()[:120], "id": None, "source": None})
    return {"ok": bool(ids), "platform": platform, "ids": ids, "details": details}
