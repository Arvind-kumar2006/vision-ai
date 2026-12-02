"""Accounts: passwords, access tokens (JWT), refresh tokens and the sign-in check for the API.

Log in / sign up (app/routes/auth.py) returns two tokens:
- access token: a JWT signed with JWT_SECRET, valid ACCESS_TOKEN_MINUTES (15). The app sends it as
  ``Authorization: Bearer <access token>``. It is checked here without asking the database.
- refresh token: random text, valid REFRESH_TOKEN_DAYS (30), stored in MongoDB only as its sha256.
  It gets a new pair of tokens once and is then spent. Using a spent one again logs that user out
  everywhere (the token may have been stolen).

AUTH_REQUIRED=false (default): guests are allowed; a valid token only tells us who the user is.
AUTH_REQUIRED=true: every feature needs a valid access token (401 otherwise). /api/health stays open.
"""
import asyncio
import hashlib
import logging
import secrets
import time
import uuid
from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Deque, Dict, Optional, Tuple

import bcrypt
import jwt
from fastapi import HTTPException, Request

from .config import settings

log = logging.getLogger("backend.auth")

ALGORITHM = "HS256"
ISSUER = "pehchaan"
BCRYPT_ROUNDS = 12

# Failed logins: at most LOGIN_MAX_FAILS per email in LOGIN_WINDOW_S (kept in memory, per server).
LOGIN_MAX_FAILS = 10
LOGIN_WINDOW_S = 15 * 60
_fails: Dict[str, Deque[float]] = defaultdict(deque)

# Compared against when the email is unknown, so a wrong email takes as long as a wrong password.
_DUMMY_HASH = bcrypt.hashpw(b"not-a-real-password", bcrypt.gensalt(BCRYPT_ROUNDS))


@dataclass(frozen=True)
class AuthUser:
    id: str
    email: str = ""


def auth_status() -> str:
    """For /api/health: required | optional | off (not set up)."""
    if not (settings.jwt_secret and settings.mongodb_uri):
        return "required" if settings.auth_required else "off"
    return "required" if settings.auth_required else "optional"


# --- passwords ---
async def hash_password(password: str) -> str:
    raw = await asyncio.to_thread(bcrypt.hashpw, password.encode("utf-8"), bcrypt.gensalt(BCRYPT_ROUNDS))
    return raw.decode("ascii")


async def check_password(password: str, password_hash: Optional[str]) -> bool:
    data = password.encode("utf-8")
    if len(data) > 72:  # bcrypt refuses longer passwords; signup never allows them
        return False
    stored = password_hash.encode("ascii") if password_hash else _DUMMY_HASH
    try:
        ok = await asyncio.to_thread(bcrypt.checkpw, data, stored)
    except ValueError:  # damaged hash
        return False
    return ok and password_hash is not None


# --- failed login limit ---
def _recent_fails(email: str) -> Deque[float]:
    q = _fails[email]
    cutoff = time.monotonic() - LOGIN_WINDOW_S
    while q and q[0] < cutoff:
        q.popleft()
    return q


def login_blocked(email: str) -> bool:
    blocked = len(_recent_fails(email)) >= LOGIN_MAX_FAILS
    if not _fails[email]:
        _fails.pop(email, None)
    return blocked


def note_login_fail(email: str) -> None:
    if len(_fails) > 50_000:  # keep memory bounded
        _fails.clear()
    _recent_fails(email).append(time.monotonic())


def clear_login_fails(email: str) -> None:
    _fails.pop(email, None)


# --- tokens ---
def create_access_token(user_id: str, email: str) -> Tuple[str, int]:
    """(token, seconds until it expires)."""
    if not settings.jwt_secret:
        raise RuntimeError("JWT_SECRET is not set")
    lifetime = max(1, settings.access_token_minutes) * 60
    now = datetime.now(timezone.utc)
    claims = {
        "sub": user_id,
        "email": email,
        "type": "access",
        "iss": ISSUER,
        "iat": now,
        "exp": now + timedelta(seconds=lifetime),
        "jti": uuid.uuid4().hex,
    }
    return jwt.encode(claims, settings.jwt_secret, algorithm=ALGORITHM), lifetime


def decode_access_token(token: str) -> Optional[AuthUser]:
    """The user the token belongs to, or None if it is expired, changed or not ours."""
    if not settings.jwt_secret:
        return None
    try:
        claims = jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[ALGORITHM],
            issuer=ISSUER,
            options={"require": ["sub", "exp", "iat", "iss", "type"]},
            leeway=10,
        )
    except jwt.PyJWTError:
        return None
    if claims.get("type") != "access" or not claims.get("sub"):
        return None
    return AuthUser(id=str(claims["sub"]), email=str(claims.get("email") or ""))


def new_refresh_token() -> Tuple[str, str]:
    """(token for the app, sha256 to store)."""
    token = secrets.token_urlsafe(48)
    return token, hash_refresh_token(token)


def hash_refresh_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def refresh_expiry() -> datetime:
    return datetime.now(timezone.utc) + timedelta(days=max(1, settings.refresh_token_days))


# --- the sign-in check (FastAPI dependencies) ---
def _unauthorized(message: str) -> HTTPException:
    return HTTPException(status_code=401, detail=message, headers={"WWW-Authenticate": "Bearer"})


def _bearer(request: Request) -> str:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    return token.strip() if scheme.lower() == "bearer" else ""


async def current_user(request: Request) -> Optional[AuthUser]:
    """For the feature routes. Sets ``request.state.user`` (None for a guest when that is allowed)."""
    request.state.user = None
    required = settings.auth_required
    token = _bearer(request)

    if not token:
        if required:
            raise _unauthorized("Please log in to use this.")
        return None

    if not settings.jwt_secret:
        if required:
            log.error("AUTH_REQUIRED is on but JWT_SECRET is not set")
            raise HTTPException(status_code=503, detail="Sign in is not set up on the server.")
        return None

    user = decode_access_token(token)
    if user is None:
        if required:
            raise _unauthorized("Your session has ended. Please log in again.")
        return None  # optional mode: an old token never blocks a guest feature

    request.state.user = user
    return user


async def require_user(request: Request) -> AuthUser:
    """For routes that always need a logged-in user (e.g. /api/auth/me), whatever AUTH_REQUIRED says."""
    if not settings.jwt_secret:
        raise HTTPException(status_code=503, detail="Sign in is not set up on the server.")
    token = _bearer(request)
    if not token:
        raise _unauthorized("Please log in to use this.")
    user = decode_access_token(token)
    if user is None:
        raise _unauthorized("Your session has ended. Please log in again.")
    request.state.user = user
    return user
