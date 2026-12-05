"""Bodies for POST /api/history/sync. Times are milliseconds since 1970 (UTC), as the phone keeps them."""
from typing import List, Optional

from pydantic import BaseModel, Field

from ..db import SCAN_RESULT_MAX, SCAN_SEARCH_MAX, SCAN_SUBTITLE_MAX, SCAN_TITLE_MAX

MS_MAX = 4_102_444_800_000  # 2100-01-01
PUSH_MAX = 50


class ScanItem(BaseModel):
    client_id: str = Field(min_length=1, max_length=64)
    feature: str = Field(min_length=1, max_length=32)
    title: str = Field(default="", max_length=SCAN_TITLE_MAX)
    subtitle: Optional[str] = Field(default=None, max_length=SCAN_SUBTITLE_MAX)
    search_text: str = Field(default="", max_length=SCAN_SEARCH_MAX)
    result_json: Optional[str] = Field(default=None, max_length=SCAN_RESULT_MAX)
    version: int = Field(default=1, ge=0, le=1_000_000)
    created_at: int = Field(ge=0, le=MS_MAX)
    updated_at: int = Field(ge=0, le=MS_MAX)
    deleted: bool = False


class SyncRequest(BaseModel):
    cursor: Optional[str] = Field(default=None, max_length=64)
    changes: List[ScanItem] = Field(default_factory=list, max_length=PUSH_MAX)


class SyncResponse(BaseModel):
    items: List[ScanItem]
    cursor: str
    more: bool
