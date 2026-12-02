"""Account tests: sign up, log in, refresh tokens, log out, /me and the protected-route check.

No MongoDB needed: MemoryStore below has the same methods as app.db.MongoStore.
Run from backend/:  venv/bin/python -m unittest tests.test_auth -v
"""
import dataclasses
import sys
import time
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

import jwt  # noqa: E402
from fastapi import Depends, FastAPI, Request  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import auth  # noqa: E402
from app.config import settings  # noqa: E402
from app.routes import auth as auth_routes  # noqa: E402

SECRET = "test-secret-" + "x" * 40


class MemoryStore:
    """Same interface as app.db.MongoStore, kept in memory."""

    def __init__(self):
        self.users = {}
        self.tokens = {}
        self._n = 0

    async def create_user(self, name, email, password_hash):
        if any(u["email"] == email for u in self.users.values()):
            return None
        self._n += 1
        uid = f"{self._n:024x}"
        self.users[uid] = {"id": uid, "name": name, "email": email, "password_hash": password_hash,
                           "created_at": datetime.now(timezone.utc)}
        return dict(self.users[uid])

    async def user_by_email(self, email):
        return next((dict(u) for u in self.users.values() if u["email"] == email), None)

    async def user_by_id(self, user_id):
        u = self.users.get(user_id)
        return dict(u) if u else None

    async def add_refresh(self, token_hash, user_id, expires_at):
        self.tokens[token_hash] = {"user_id": user_id, "expires_at": expires_at, "revoked_at": None}

    async def use_refresh(self, token_hash):
        now = datetime.now(timezone.utc)
        t = self.tokens.get(token_hash)
        if not t or t["expires_at"] <= now:
            return "invalid", None
        if t["revoked_at"] is not None:
            return "reused", t["user_id"]
        t["revoked_at"] = now
        return "ok", t["user_id"]

    async def revoke_refresh(self, token_hash):
        t = self.tokens.get(token_hash)
        if t and t["revoked_at"] is None:
            t["revoked_at"] = datetime.now(timezone.utc)

    async def revoke_all(self, user_id):
        for t in self.tokens.values():
            if t["user_id"] == user_id and t["revoked_at"] is None:
                t["revoked_at"] = datetime.now(timezone.utc)


def make_client(store):
    app = FastAPI()
    app.state.auth_store = store
    app.include_router(auth_routes.router)

    @app.get("/feature", dependencies=[Depends(auth.current_user)])
    def feature(request: Request):
        user = request.state.user
        return {"user": user.id if user else None}

    return TestClient(app)


class AuthTests(unittest.TestCase):
    def setUp(self):
        auth._fails.clear()
        self.store = MemoryStore()
        self.client = make_client(self.store)
        self.use()

    def use(self, **changes):
        base = dict(jwt_secret=SECRET, mongodb_uri="mongodb://test", auth_required=False,
                    access_token_minutes=15, refresh_token_days=30)
        base.update(changes)
        patched = dataclasses.replace(settings, **base)
        for module in (auth, auth_routes):
            p = mock.patch.object(module, "settings", patched)
            p.start()
            self.addCleanup(p.stop)

    # --- helpers ---
    def signup(self, email="Asha@Example.com", password="secret123", name="  Asha  "):
        return self.client.post("/api/auth/signup", json={"name": name, "email": email, "password": password})

    def login(self, email="asha@example.com", password="secret123"):
        return self.client.post("/api/auth/login", json={"email": email, "password": password})

    def refresh(self, token):
        return self.client.post("/api/auth/refresh", json={"refresh_token": token})

    def feature(self, token=None):
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        return self.client.get("/feature", headers=headers)

    def me(self, token):
        return self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})

    # --- sign up / log in ---
    def test_signup_returns_tokens_and_clean_user(self):
        r = self.signup()
        self.assertEqual(r.status_code, 201, r.text)
        data = r.json()
        self.assertEqual(data["token_type"], "bearer")
        self.assertEqual(data["expires_in"], 15 * 60)
        self.assertEqual(data["user"]["email"], "asha@example.com")
        self.assertEqual(data["user"]["name"], "Asha")
        self.assertNotIn("password_hash", data["user"])
        stored = next(iter(self.store.users.values()))
        self.assertTrue(stored["password_hash"].startswith("$2"))  # bcrypt, never the password
        self.assertNotIn("secret123", stored["password_hash"])

    def test_signup_same_email_409(self):
        self.signup()
        r = self.signup(email="ASHA@example.com")
        self.assertEqual(r.status_code, 409)

    def test_signup_validation(self):
        self.assertEqual(self.signup(password="short").status_code, 422)
        self.assertEqual(self.signup(password="x" * 73).status_code, 422)
        self.assertEqual(self.signup(email="not-an-email").status_code, 422)
        self.assertEqual(self.signup(name="   ").status_code, 422)

    def test_login_ok_and_wrong_password(self):
        self.signup()
        self.assertEqual(self.login().status_code, 200)
        self.assertEqual(self.login(email="  ASHA@example.com ").status_code, 200)
        r = self.login(password="wrong-pass")
        self.assertEqual(r.status_code, 401)
        self.assertEqual(r.json()["detail"], "Wrong email or password.")
        self.assertEqual(self.login(email="nobody@example.com").status_code, 401)

    def test_too_many_failed_logins_429(self):
        self.signup()
        for _ in range(auth.LOGIN_MAX_FAILS):
            self.assertEqual(self.login(password="wrong-pass").status_code, 401)
        self.assertEqual(self.login().status_code, 429)

    # --- refresh tokens ---
    def test_refresh_rotates(self):
        first = self.signup().json()
        r = self.refresh(first["refresh_token"])
        self.assertEqual(r.status_code, 200, r.text)
        second = r.json()
        self.assertNotEqual(second["refresh_token"], first["refresh_token"])
        self.assertEqual(self.feature(second["access_token"]).json()["user"], first["user"]["id"])

    def test_reused_refresh_token_logs_out_everywhere(self):
        first = self.signup().json()
        second = self.refresh(first["refresh_token"]).json()
        self.assertEqual(self.refresh(first["refresh_token"]).status_code, 401)  # spent token used again
        self.assertEqual(self.refresh(second["refresh_token"]).status_code, 401)  # so the newer one is gone too

    def test_unknown_or_expired_refresh_401(self):
        self.assertEqual(self.refresh("x" * 64).status_code, 401)
        data = self.signup().json()
        for t in self.store.tokens.values():
            t["expires_at"] = datetime.now(timezone.utc) - timedelta(seconds=1)
        self.assertEqual(self.refresh(data["refresh_token"]).status_code, 401)

    def test_logout_spends_refresh_token(self):
        data = self.signup().json()
        r = self.client.post("/api/auth/logout", json={"refresh_token": data["refresh_token"]})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.refresh(data["refresh_token"]).status_code, 401)

    # --- /me ---
    def test_me(self):
        data = self.signup().json()
        r = self.me(data["access_token"])
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["email"], "asha@example.com")
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)  # needs a token even when guests are allowed

    # --- protected routes ---
    def test_optional_guest_allowed(self):
        r = self.feature()
        self.assertEqual(r.status_code, 200)
        self.assertIsNone(r.json()["user"])

    def test_optional_bad_token_is_guest(self):
        self.assertIsNone(self.feature("garbage").json()["user"])

    def test_required_no_token_401(self):
        self.use(auth_required=True)
        r = self.feature()
        self.assertEqual(r.status_code, 401)
        self.assertEqual(r.headers.get("www-authenticate"), "Bearer")

    def test_required_valid_token_ok(self):
        self.use(auth_required=True)
        data = self.signup().json()
        self.assertEqual(self.feature(data["access_token"]).json()["user"], data["user"]["id"])

    def test_required_expired_token_401(self):
        self.use(auth_required=True)
        now = int(time.time())
        token = jwt.encode({"sub": "u1", "type": "access", "iss": auth.ISSUER, "iat": now - 3600, "exp": now - 60},
                           SECRET, algorithm="HS256")
        self.assertEqual(self.feature(token).status_code, 401)

    def test_required_tampered_or_foreign_token_401(self):
        self.use(auth_required=True)
        token = self.signup().json()["access_token"]
        self.assertEqual(self.feature(token[:-2] + ("aa" if not token.endswith("aa") else "bb")).status_code, 401)
        other = jwt.encode({"sub": "u1", "type": "access", "iss": auth.ISSUER, "iat": int(time.time()),
                            "exp": int(time.time()) + 600}, "another-secret-" + "y" * 40, algorithm="HS256")
        self.assertEqual(self.feature(other).status_code, 401)

    def test_refresh_token_is_not_an_access_token(self):
        self.use(auth_required=True)
        data = self.signup().json()
        self.assertEqual(self.feature(data["refresh_token"]).status_code, 401)

    def test_required_but_no_secret_503(self):
        self.use(auth_required=True, jwt_secret="")
        self.assertEqual(self.feature("a.b.c").status_code, 503)

    def test_routes_503_when_store_missing(self):
        self.client.app.state.auth_store = None
        self.assertEqual(self.signup().status_code, 503)

    def test_status(self):
        self.assertEqual(auth.auth_status(), "optional")
        self.use(auth_required=True)
        self.assertEqual(auth.auth_status(), "required")
        self.use(jwt_secret="")
        self.assertEqual(auth.auth_status(), "off")


if __name__ == "__main__":
    unittest.main()
