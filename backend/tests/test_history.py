"""History sync tests: POST /api/history/sync against a real MongoDB (a throwaway database).

Uses MONGODB_TEST_URI, or mongodb://localhost:27017. Skipped when no MongoDB answers.
Run from backend/:  venv/bin/python -m unittest tests.test_history -v
"""
import dataclasses
import os
import sys
import unittest
import uuid
from datetime import timedelta
from pathlib import Path
from unittest import mock

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from bson import ObjectId  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from pymongo import MongoClient  # noqa: E402

from app import auth  # noqa: E402
from app.config import settings  # noqa: E402
from app.db import MongoStore  # noqa: E402
from app.routes import history  # noqa: E402

SECRET = "test-secret-" + "x" * 40
URI = os.environ.get("MONGODB_TEST_URI", "mongodb://localhost:27017")


def mongo_up() -> bool:
    try:
        with MongoClient(URI, serverSelectionTimeoutMS=1000) as c:
            c.admin.command("ping")
        return True
    except Exception:
        return False


def scan(cid, updated=1000, created=1000, **extra):
    item = {"client_id": cid, "feature": "caption", "title": f"Scan {cid}", "subtitle": None,
            "search_text": f"scan {cid}", "result_json": '{"caption":"a cat"}', "version": 1,
            "created_at": created, "updated_at": updated, "deleted": False}
    item.update(extra)
    return item


@unittest.skipUnless(mongo_up(), "MongoDB is not running")
class HistorySyncTests(unittest.TestCase):
    def setUp(self):
        self.db_name = f"pehchaan_test_{uuid.uuid4().hex[:10]}"
        patched = dataclasses.replace(settings, jwt_secret=SECRET, access_token_minutes=15)
        for module in (auth, history):
            p = mock.patch.object(module, "settings", patched)
            p.start()
            self.addCleanup(p.stop)
        app = FastAPI()
        app.include_router(history.router)

        @app.on_event("startup")
        async def _open():
            app.state.auth_store = MongoStore(URI, self.db_name)

        @app.on_event("shutdown")
        async def _close():
            await app.state.auth_store.close()

        self.client = TestClient(app)
        self.client.__enter__()
        self.addCleanup(self._drop)
        self.alice = self.token(str(ObjectId()))
        self.bob = self.token(str(ObjectId()))

    def _drop(self):
        self.client.__exit__(None, None, None)
        with MongoClient(URI) as c:
            c.drop_database(self.db_name)

    def token(self, uid):
        return auth.create_access_token(uid, f"{uid}@example.com")[0]

    def sync(self, token, changes=(), cursor=None):
        r = self.client.post("/api/history/sync", json={"cursor": cursor, "changes": list(changes)},
                             headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def pull_all(self, token, cursor=None):
        items = []
        while True:
            data = self.sync(token, cursor=cursor)
            items += data["items"]
            cursor = data["cursor"]
            if not data["more"]:
                return items, cursor

    # --- tests ---
    def test_needs_login(self):
        r = self.client.post("/api/history/sync", json={"changes": []})
        self.assertEqual(r.status_code, 401)

    def test_other_phone_gets_scans(self):
        data = self.sync(self.alice, [scan("a"), scan("b", created=2000, updated=2000)])
        self.assertEqual(data["items"], [])  # the pushing phone already has them
        items, _ = self.pull_all(self.alice)
        self.assertEqual(sorted(i["client_id"] for i in items), ["a", "b"])
        self.assertEqual(items[0]["result_json"], '{"caption":"a cat"}')
        self.assertEqual({i["created_at"] for i in items}, {1000, 2000})  # milliseconds round-trip exactly

    def test_users_are_separate(self):
        self.sync(self.alice, [scan("a")])
        items, _ = self.pull_all(self.bob)
        self.assertEqual(items, [])

    def test_newest_update_wins(self):
        self.sync(self.alice, [scan("a", updated=5000, title="new")])
        self.sync(self.alice, [scan("a", updated=4000, title="old")])  # a stale phone
        items, _ = self.pull_all(self.alice)
        self.assertEqual([i["title"] for i in items], ["new"])

    def test_delete_is_a_tombstone(self):
        self.sync(self.alice, [scan("a")])
        _, cursor = self.pull_all(self.alice)
        self.sync(self.alice, [scan("a", updated=2000, deleted=True)])
        items, _ = self.pull_all(self.alice)
        self.assertEqual(len(items), 1)
        self.assertTrue(items[0]["deleted"])
        self.assertEqual(items[0]["title"], "")
        self.assertIsNone(items[0]["result_json"])

    def test_cursor_and_paging(self):
        changes = [scan(f"s{n}", created=n + 1, updated=n + 1) for n in range(150)]
        for start in range(0, 150, 50):
            self.sync(self.alice, changes[start:start + 50])
        first = self.sync(self.alice)
        self.assertEqual(len(first["items"]), history.PULL_MAX)
        self.assertTrue(first["more"])
        items, cursor = self.pull_all(self.alice, first["cursor"])
        self.assertEqual(len(first["items"]) + len(items), 150)
        # Written in the last few seconds, so a later sync sends them again (the app skips duplicates)
        # rather than risk missing a slow write.
        self.assertEqual(len(self.sync(self.alice, cursor=cursor)["items"]), 50)

    def test_old_cursor_sees_only_new_changes(self):
        self.sync(self.alice, [scan("a")])
        # Pretend the first scan was written a minute ago, so the cursor can pass it.
        self._age(60)
        _, cursor = self.pull_all(self.alice)
        self.assertFalse(cursor.endswith(":" + "0" * 24))
        self.sync(self.bob, [scan("x")])  # another user's change must not show up
        self.assertEqual(self.sync(self.alice, cursor=cursor)["items"], [])
        self.sync(self.alice, [scan("b")])  # pushed by this phone...
        self._age(60)
        items = self.sync(self.alice, cursor=cursor)["items"]  # ...and seen by another phone
        self.assertEqual([i["client_id"] for i in items], ["b"])

    def _age(self, seconds):
        with MongoClient(URI) as client:
            self._shift(client[self.db_name]["scans"], seconds)

    @staticmethod
    def _shift(c, seconds):
        for doc in c.find():
            c.update_one({"_id": doc["_id"]}, {"$set": {"server_at": doc["server_at"] - timedelta(seconds=seconds)}})

    def test_keeps_newest_200(self):
        changes = [scan(f"s{n:03}", created=n + 1, updated=n + 1) for n in range(210)]
        for start in range(0, 210, 50):
            self.sync(self.alice, changes[start:start + 50])
        items, _ = self.pull_all(self.alice)
        live = [i for i in items if not i["deleted"]]
        gone = sorted(i["client_id"] for i in items if i["deleted"])
        self.assertEqual(len(live), 200)
        self.assertEqual(gone, [f"s{n:03}" for n in range(10)])  # the 10 oldest

    def test_validation(self):
        r = self.client.post("/api/history/sync", json={"changes": [scan("a", created=-1)]},
                             headers={"Authorization": f"Bearer {self.alice}"})
        self.assertEqual(r.status_code, 422)
        r = self.client.post("/api/history/sync", json={"changes": [scan(str(n)) for n in range(51)]},
                             headers={"Authorization": f"Bearer {self.alice}"})
        self.assertEqual(r.status_code, 422)

    def test_bad_cursor_starts_over(self):
        self.sync(self.alice, [scan("a")])
        items = self.sync(self.alice, cursor="garbage")["items"]
        self.assertEqual([i["client_id"] for i in items], ["a"])


if __name__ == "__main__":
    unittest.main()
