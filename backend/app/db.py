"""MongoDB storage for accounts: the ``users`` and ``refresh_tokens`` collections.

Both collections get a ``$jsonSchema`` validator (MongoDB rejects documents that do not match it)
and their indexes the first time the store is used. If MongoDB is down at startup the API still
starts; the account routes answer 503 until it is reachable again.

users           {_id, name, email (unique, lower case), password_hash (bcrypt), created_at}
refresh_tokens  {_id, token_hash (sha256, unique), user_id, created_at, expires_at (TTL), revoked_at}
Refresh tokens themselves are never stored, only their sha256.
"""
import asyncio
import logging
from datetime import datetime, timezone
from typing import Optional, Tuple

from bson import ObjectId
from bson.errors import InvalidId
from pymongo import ASCENDING, AsyncMongoClient, ReturnDocument
from pymongo.errors import DuplicateKeyError, OperationFailure, PyMongoError

from .config import settings

log = logging.getLogger("backend.db")

NAME_MAX = 80
EMAIL_MAX = 254

USER_SCHEMA = {
    "bsonType": "object",
    "required": ["name", "email", "password_hash", "created_at"],
    "additionalProperties": False,
    "properties": {
        "_id": {"bsonType": "objectId"},
        "name": {"bsonType": "string", "minLength": 1, "maxLength": NAME_MAX},
        "email": {"bsonType": "string", "minLength": 3, "maxLength": EMAIL_MAX, "pattern": r"^[^\s@A-Z]+@[^\s@A-Z]+\.[^\s@A-Z]+$"},
        "password_hash": {"bsonType": "string", "minLength": 50},
        "created_at": {"bsonType": "date"},
    },
}

REFRESH_TOKEN_SCHEMA = {
    "bsonType": "object",
    "required": ["token_hash", "user_id", "created_at", "expires_at", "revoked_at"],
    "additionalProperties": False,
    "properties": {
        "_id": {"bsonType": "objectId"},
        "token_hash": {"bsonType": "string", "minLength": 64, "maxLength": 64},
        "user_id": {"bsonType": "objectId"},
        "created_at": {"bsonType": "date"},
        "expires_at": {"bsonType": "date"},
        "revoked_at": {"bsonType": ["date", "null"]},
    },
}


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _oid(value: str) -> Optional[ObjectId]:
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        return None


def _user(doc: Optional[dict]) -> Optional[dict]:
    if not doc:
        return None
    return {
        "id": str(doc["_id"]),
        "name": doc["name"],
        "email": doc["email"],
        "password_hash": doc["password_hash"],
        "created_at": doc["created_at"],
    }


class MongoStore:
    """Users and refresh tokens. Every method may raise ``PyMongoError`` when MongoDB is unreachable."""

    def __init__(self, uri: str, db_name: str):
        self.client = AsyncMongoClient(uri, serverSelectionTimeoutMS=5000, tz_aware=True, appname="pehchaan-backend")
        self.db = self.client[db_name]
        self.users = self.db["users"]
        self.tokens = self.db["refresh_tokens"]
        self._ready = False
        self._lock = asyncio.Lock()

    async def ensure(self) -> None:
        """Create the collections with their schema validators and indexes (once)."""
        if self._ready:
            return
        async with self._lock:
            if self._ready:
                return
            existing = set(await self.db.list_collection_names())
            for name, schema in (("users", USER_SCHEMA), ("refresh_tokens", REFRESH_TOKEN_SCHEMA)):
                validator = {"$jsonSchema": schema}
                if name not in existing:
                    await self.db.create_collection(name, validator=validator, validationLevel="strict")
                else:
                    try:
                        await self.db.command("collMod", name, validator=validator, validationLevel="strict")
                    except OperationFailure as exc:  # the database user may not be allowed to change it
                        log.warning("Could not update the %s schema validator: %s", name, exc)
            await self.users.create_index([("email", ASCENDING)], unique=True, name="email_unique")
            await self.tokens.create_index([("token_hash", ASCENDING)], unique=True, name="token_hash_unique")
            await self.tokens.create_index([("user_id", ASCENDING)], name="user_id")
            # MongoDB deletes each refresh token once it has expired.
            await self.tokens.create_index([("expires_at", ASCENDING)], expireAfterSeconds=0, name="expires_ttl")
            self._ready = True
            log.info("MongoDB ready (database %s)", self.db.name)

    async def close(self) -> None:
        await self.client.close()

    # --- users ---
    async def create_user(self, name: str, email: str, password_hash: str) -> Optional[dict]:
        """The new user, or None when the email is already taken."""
        await self.ensure()
        doc = {"name": name, "email": email, "password_hash": password_hash, "created_at": now_utc()}
        try:
            res = await self.users.insert_one(doc)
        except DuplicateKeyError:
            return None
        doc["_id"] = res.inserted_id
        return _user(doc)

    async def user_by_email(self, email: str) -> Optional[dict]:
        await self.ensure()
        return _user(await self.users.find_one({"email": email}))

    async def user_by_id(self, user_id: str) -> Optional[dict]:
        oid = _oid(user_id)
        if oid is None:
            return None
        await self.ensure()
        return _user(await self.users.find_one({"_id": oid}))

    # --- refresh tokens ---
    async def add_refresh(self, token_hash: str, user_id: str, expires_at: datetime) -> None:
        await self.ensure()
        await self.tokens.insert_one({
            "token_hash": token_hash, "user_id": ObjectId(user_id), "created_at": now_utc(),
            "expires_at": expires_at, "revoked_at": None,
        })

    async def use_refresh(self, token_hash: str) -> Tuple[str, Optional[str]]:
        """Spend a refresh token (each one works once).

        ("ok", user_id): valid, now revoked. ("reused", user_id): it was already spent, so it may
        have been stolen. ("invalid", None): unknown or expired.
        """
        await self.ensure()
        now = now_utc()
        doc = await self.tokens.find_one_and_update(
            {"token_hash": token_hash, "revoked_at": None, "expires_at": {"$gt": now}},
            {"$set": {"revoked_at": now}},
            return_document=ReturnDocument.BEFORE,
        )
        if doc:
            return "ok", str(doc["user_id"])
        doc = await self.tokens.find_one({"token_hash": token_hash})
        if doc and doc.get("revoked_at") is not None and doc["expires_at"] > now:
            return "reused", str(doc["user_id"])
        return "invalid", None

    async def revoke_refresh(self, token_hash: str) -> None:
        await self.ensure()
        await self.tokens.update_one({"token_hash": token_hash, "revoked_at": None}, {"$set": {"revoked_at": now_utc()}})

    async def revoke_all(self, user_id: str) -> None:
        oid = _oid(user_id)
        if oid is None:
            return
        await self.ensure()
        await self.tokens.update_many({"user_id": oid, "revoked_at": None}, {"$set": {"revoked_at": now_utc()}})


async def open_store() -> Optional[MongoStore]:
    """Called at startup. None when MONGODB_URI is not set; never raises."""
    if not settings.mongodb_uri:
        log.warning("MONGODB_URI is not set: log in and sign up are off")
        return None
    try:
        store = MongoStore(settings.mongodb_uri, settings.mongodb_db)
    except (PyMongoError, ValueError) as exc:  # bad connection string
        log.error("MONGODB_URI is not valid: %s", type(exc).__name__)
        return None
    try:
        await store.ensure()
    except PyMongoError as exc:
        log.error("MongoDB not reachable at startup (will retry on first use): %s", type(exc).__name__)
    return store
