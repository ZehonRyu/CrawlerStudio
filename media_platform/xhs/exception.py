# -*- coding: utf-8 -*-
# Crawler Studio · 仅供学习与研究使用，详细条款见项目根目录 LICENSE。


from httpx import RequestError


class DataFetchError(RequestError):
    """something error when fetch"""


class IPBlockError(RequestError):
    """fetch so fast that the server block us ip"""


class PlatformAccessError(RequestError):
    """authentication, rate-limit, or account-security restriction"""


class NoteNotFoundError(RequestError):
    """Note does not exist or is abnormal"""
