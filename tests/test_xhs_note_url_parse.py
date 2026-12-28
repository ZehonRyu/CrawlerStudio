# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。

"""小红书笔记链接解析的回归测试。

``parse_note_info_from_note_url`` 过去用 ``url.split("/")[-1].split("?")[0]``
取笔记 ID：链接在 ID 后面多一个斜杠（``/explore/<id>/?xsec_token=...``）时
取到的是空字符串，带 ``#`` 锚点时 ID 会带上锚点内容。

这里只测纯函数，不发网络请求。
"""

from __future__ import annotations

import pytest

from media_platform.xhs.help import parse_note_info_from_note_url

NOTE_ID = "66fad51c000000001b0224b8"
TOKEN = "AB3rO-QopW5sgrJ41GwN01WCXh6yWPxjSoFI9D5JIMgKw="


@pytest.mark.parametrize(
    "url",
    [
        f"https://www.xiaohongshu.com/explore/{NOTE_ID}?xsec_token={TOKEN}&xsec_source=pc_search",
        f"https://www.xiaohongshu.com/explore/{NOTE_ID}/?xsec_token={TOKEN}&xsec_source=pc_search",
        f"https://www.xiaohongshu.com/explore/{NOTE_ID}/",
        f"https://www.xiaohongshu.com/explore/{NOTE_ID}",
        f"https://www.xiaohongshu.com/discovery/item/{NOTE_ID}?xsec_token={TOKEN}&xsec_source=pc_search#comments",
        f"https://www.xiaohongshu.com/discovery/item/{NOTE_ID}#comments",
    ],
)
def test_note_id_is_parsed(url):
    assert parse_note_info_from_note_url(url).note_id == NOTE_ID


def test_query_params_still_parsed_with_trailing_slash():
    info = parse_note_info_from_note_url(
        f"https://www.xiaohongshu.com/explore/{NOTE_ID}/?xsec_token={TOKEN}&xsec_source=pc_search"
    )

    assert info.xsec_token == TOKEN
    assert info.xsec_source == "pc_search"
