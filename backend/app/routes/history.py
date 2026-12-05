"""/api/history/sync: the app's scan history, kept in MongoDB so it shows on every phone the user logs in on.

One call does both directions:
1. push: the phone sends the scans it changed (new, updated or deleted). The newest updated_at wins.
2. pull: the server sends back what changed since the phone's cursor, up to PULL_MAX at a time.
The phone calls again while ``more`` is true. Photos are not synced.
"""
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional, Tuple

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Request
from pymongo.errors import PyMongoError

from .. import auth
from ..auth import AuthUser
from ..config import settings
from ..schemas.history import ScanItem, SyncRequest, SyncResponse

log = logging.getLogger("backend.routes.history")

router = APIRouter(prefix="/api/history", tags=["history"])

DB_DOWN = "Could not reach the history database. Please try again."
NOT_SET_UP = "Sign in is not set up on the server."

KEEP = 200  # same limit as the app
PULL_MAX = 100
# A write that started before "now" may commit a little later with an older server_at. When the
# pull is complete, the cursor stays this far behind now so the next sync still sees such writes.
SETTLE = timedelta(seconds=10)

EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)
ZERO_ID = "0" * 24


def _store(request: Request):
    store = getattr(request.app.state, "auth_store", None)
    if store is None or not settings.jwt_secret:
        raise HTTPException(status_code=503, detail=NOT_SET_UP)
    return store


def to_dt(ms: int) -> datetime:
    return EPOCH + timedelta(milliseconds=ms)


def to_ms(dt: datetime) -> int:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return (dt - EPOCH) // timedelta(milliseconds=1)


def parse_cursor(cursor: Optional[str]) -> Optional[Tuple[datetime, str]]:
    """"<ms>:<24 hex>" -> (server_at, id). A bad cursor starts over from the beginning."""
    if not cursor:
        return None
    ms, _, oid = cursor.partition(":")
    if not ms.isdigit() or len(oid) != 24:
        return None
    try:
        int(oid, 16)
        return to_dt(int(ms)), oid
    except (ValueError, OverflowError):
        return None


def make_cursor(at: datetime, oid: str) -> str:
    return f"{to_ms(at)}:{oid}"


def _item(doc: dict) -> ScanItem:
    return ScanItem(
        client_id=doc["client_id"], feature=doc["feature"], title=doc["title"], subtitle=doc["subtitle"],
        search_text=doc["search_text"], result_json=doc["result_json"], version=doc["version"],
        created_at=to_ms(doc["created_at"]), updated_at=to_ms(doc["updated_at"]), deleted=doc["deleted"],
    )


@router.post("/sync", response_model=SyncResponse)
async def sync(body: SyncRequest, request: Request, user: AuthUser = Depends(auth.require_user)) -> SyncResponse:
    store = _store(request)
    if not ObjectId.is_valid(user.id):  # a token from before accounts lived in MongoDB
        raise HTTPException(status_code=401, detail="Your session has ended. Please log in again.",
                            headers={"WWW-Authenticate": "Bearer"})
    pushed = {(c.client_id, c.updated_at) for c in body.changes}
    changes = [
        {**c.model_dump(), "created_at": to_dt(c.created_at), "updated_at": to_dt(c.updated_at)}
        for c in body.changes
    ]
    after = parse_cursor(body.cursor)
    try:
        if changes:
            await store.put_scans(user.id, changes)
            await store.cap_scans(user.id, KEEP)
        docs = await store.scans_after(user.id, after, PULL_MAX + 1)
    except PyMongoError as exc:
        log.error("history sync: database error %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail=DB_DOWN)

    more = len(docs) > PULL_MAX
    docs = docs[:PULL_MAX]
    settled = datetime.now(timezone.utc) - SETTLE
    if docs and (more or docs[-1]["server_at"] <= settled):
        cursor = make_cursor(docs[-1]["server_at"], docs[-1]["id"])
    elif after and after[0] >= settled:
        cursor = make_cursor(*after)
    else:
        # Recent writes are sent again next time (the phone skips what it already has).
        cursor = make_cursor(settled, ZERO_ID)
    items = [_item(d) for d in docs]
    # The phone already has what it just pushed.
    items = [i for i in items if (i.client_id, i.updated_at) not in pushed]
    return SyncResponse(items=items, cursor=cursor, more=more)
