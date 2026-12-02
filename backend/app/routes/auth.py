"""/api/auth: sign up, log in, refresh, log out and "who am I". See app/auth.py for how the tokens work."""
import logging

from fastapi import APIRouter, Depends, HTTPException, Request
from pymongo.errors import PyMongoError

from .. import auth
from ..auth import AuthUser
from ..config import settings
from ..schemas.auth import LoginRequest, OkResponse, RefreshRequest, SignupRequest, TokenResponse, UserOut

log = logging.getLogger("backend.routes.auth")

router = APIRouter(prefix="/api/auth", tags=["auth"])

DB_DOWN = "Could not reach the account database. Please try again."
NOT_SET_UP = "Sign in is not set up on the server."
WRONG_LOGIN = "Wrong email or password."
SESSION_ENDED = "Your session has ended. Please log in again."


def _store(request: Request):
    store = getattr(request.app.state, "auth_store", None)
    if store is None or not settings.jwt_secret:
        raise HTTPException(status_code=503, detail=NOT_SET_UP)
    return store


def _user_out(user: dict) -> UserOut:
    return UserOut(id=user["id"], name=user["name"], email=user["email"], created_at=user["created_at"])


async def _tokens(store, user: dict) -> TokenResponse:
    access, expires_in = auth.create_access_token(user["id"], user["email"])
    refresh, refresh_hash = auth.new_refresh_token()
    await store.add_refresh(refresh_hash, user["id"], auth.refresh_expiry())
    return TokenResponse(access_token=access, refresh_token=refresh, expires_in=expires_in, user=_user_out(user))


@router.post("/signup", response_model=TokenResponse, status_code=201)
async def signup(body: SignupRequest, request: Request) -> TokenResponse:
    store = _store(request)
    try:
        password_hash = await auth.hash_password(body.password)
        user = await store.create_user(body.name, body.email, password_hash)
        if user is None:
            raise HTTPException(status_code=409, detail="An account with this email already exists. Please log in.")
        return await _tokens(store, user)
    except PyMongoError as exc:
        log.error("signup: database error %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail=DB_DOWN)


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest, request: Request) -> TokenResponse:
    store = _store(request)
    if auth.login_blocked(body.email):
        raise HTTPException(status_code=429, detail="Too many tries. Please wait a few minutes.")
    try:
        user = await store.user_by_email(body.email)
        ok = await auth.check_password(body.password, user["password_hash"] if user else None)
        if not ok:
            auth.note_login_fail(body.email)
            raise HTTPException(status_code=401, detail=WRONG_LOGIN)
        auth.clear_login_fails(body.email)
        return await _tokens(store, user)
    except PyMongoError as exc:
        log.error("login: database error %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail=DB_DOWN)


@router.post("/refresh", response_model=TokenResponse)
async def refresh(body: RefreshRequest, request: Request) -> TokenResponse:
    """Swap a refresh token for a new access token and a new refresh token (the old one is spent)."""
    store = _store(request)
    try:
        result, user_id = await store.use_refresh(auth.hash_refresh_token(body.refresh_token))
        if result == "reused":
            log.warning("A spent refresh token was used again: logging that user out everywhere")
            await store.revoke_all(user_id)
            raise HTTPException(status_code=401, detail=SESSION_ENDED)
        user = await store.user_by_id(user_id) if result == "ok" else None
        if user is None:
            raise HTTPException(status_code=401, detail=SESSION_ENDED)
        return await _tokens(store, user)
    except PyMongoError as exc:
        log.error("refresh: database error %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail=DB_DOWN)


@router.post("/logout", response_model=OkResponse)
async def logout(body: RefreshRequest, request: Request) -> OkResponse:
    """Spend the refresh token so it cannot be used again. Always answers ok."""
    store = _store(request)
    try:
        await store.revoke_refresh(auth.hash_refresh_token(body.refresh_token))
    except PyMongoError as exc:
        log.warning("logout: database error %s", type(exc).__name__)
    return OkResponse()


@router.get("/me", response_model=UserOut)
async def me(request: Request, user: AuthUser = Depends(auth.require_user)) -> UserOut:
    """The logged-in user. Needs a valid access token."""
    store = _store(request)
    try:
        found = await store.user_by_id(user.id)
    except PyMongoError as exc:
        log.error("me: database error %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail=DB_DOWN)
    if found is None:  # account was deleted
        raise HTTPException(status_code=401, detail=SESSION_ENDED, headers={"WWW-Authenticate": "Bearer"})
    return _user_out(found)
