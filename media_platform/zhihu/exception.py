# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。


from httpx import RequestError


class DataFetchError(RequestError):
    """something error when fetch"""


class IPBlockError(RequestError):
    """fetch so fast that the server block us ip"""

class ForbiddenError(RequestError):
    """Forbidden"""
