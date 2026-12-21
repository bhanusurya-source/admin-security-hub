# Tests: Admin Visitor Log (GET /api/admin/visitors/log) + Gate code lockout (POST /api/visitors/verify)
# Requires /tmp/tokens.json (run tests/get_tokens.py first). Uses Jane Security for lockout tests, Admin for guard-isolation.
import json
import os
import uuid
from datetime import datetime, timedelta

import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient

BASE_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL').rstrip('/')
load_dotenv('/app/backend/.env')
DB = MongoClient(os.environ['MONGO_URL'])[os.environ['DB_NAME']]
TOK = json.load(open('/tmp/tokens.json'))


def h(role):
    return {"Authorization": f"Bearer {TOK[role]['token']}"}


def clear_lock(role):
    gid = TOK[role]['user_id']
    DB.gate_locks.delete_many({"guard_id": gid})
    DB.gate_failures.delete_many({"guard_id": gid})


def unused_code():
    while True:
        c = f"{uuid.uuid4().int % 1000000:06d}"
        if not DB.visitor_passes.find_one({"code": c}):
            return c


def verify(role, code):
    return requests.post(f"{BASE_URL}/api/visitors/verify", json={"code": code}, headers=h(role))


@pytest.fixture(scope="module")
def created():
    ids = []
    yield ids
    if ids:
        DB.visitor_passes.delete_many({"id": {"$in": ids}})
    for r in ("security", "admin", "staff"):
        clear_lock(r)


def make_pass(created, name="TEST_Guest"):
    now = datetime.utcnow()
    r = requests.post(f"{BASE_URL}/api/visitors/pre-approve", headers=h("resident"), json={
        "guest_name": name, "valid_from": (now - timedelta(minutes=5)).isoformat() + "Z",
        "valid_until": (now + timedelta(hours=2)).isoformat() + "Z"})
    assert r.status_code == 200, r.text
    p = r.json()["pass"]
    created.append(p["id"])
    return p


# ---------- Visitor Log ----------
class TestVisitorLog:
    def test_staff_forbidden(self):
        r = requests.get(f"{BASE_URL}/api/admin/visitors/log", params={"date": "2026-12-21"}, headers=h("staff"))
        assert r.status_code == 403

    def test_resident_forbidden(self):
        r = requests.get(f"{BASE_URL}/api/admin/visitors/log", params={"date": "2026-12-21"}, headers=h("resident"))
        assert r.status_code == 403

    def test_security_forbidden(self):
        r = requests.get(f"{BASE_URL}/api/admin/visitors/log", params={"date": "2026-12-21"}, headers=h("security"))
        assert r.status_code == 403

    def test_no_token(self):
        r = requests.get(f"{BASE_URL}/api/admin/visitors/log", params={"date": "2026-12-21"})
        assert r.status_code in (401, 403)

    @pytest.mark.parametrize("bad", ["2026-13-01", "21-12-2026", "abc", "2026-02-30"])
    def test_bad_date(self, bad):
        r = requests.get(f"{BASE_URL}/api/admin/visitors/log", params={"date": bad}, headers=h("admin"))
        assert r.status_code == 400
        assert "YYYY-MM-DD" in r.json()["detail"]

    def test_bad_tz(self):
        r = requests.get(f"{BASE_URL}/api/admin/visitors/log", params={"date": "2026-12-21", "tz_offset": 5000}, headers=h("admin"))
        assert r.status_code == 400

    def test_missing_date(self):
        r = requests.get(f"{BASE_URL}/api/admin/visitors/log", headers=h("admin"))
        assert r.status_code == 422

    def test_today_entries_and_other_day_excluded(self, created):
        clear_lock("staff")
        p = make_pass(created, "TEST_LogGuest")
        v1 = verify("staff", p["code"])
        assert v1.status_code == 200, v1.text
        v2 = verify("staff", p["code"])
        assert v2.status_code == 200
        # A pass with an entry 2 days ago (inserted directly)
        old_id = str(uuid.uuid4())
        old_at = datetime.utcnow() - timedelta(days=2)
        DB.visitor_passes.insert_one({
            "id": old_id, "code": unused_code(), "resident_id": TOK["resident"]["user_id"], "resident_name": "Alex Johnson",
            "apartment": None, "guest_name": "TEST_OldGuest", "guest_phone": None,
            "valid_from": old_at - timedelta(hours=1), "valid_until": old_at + timedelta(hours=1), "status": "active",
            "entries": [{"at": old_at, "guard_id": TOK["staff"]["user_id"], "guard_name": "Bob Staff"}],
            "created_at": old_at - timedelta(hours=1)})
        created.append(old_id)

        today = datetime.utcnow().strftime("%Y-%m-%d")
        r = requests.get(f"{BASE_URL}/api/admin/visitors/log", params={"date": today, "tz_offset": 0}, headers=h("admin"))
        assert r.status_code == 200
        d = r.json()
        mine = [e for e in d["entries"] if e["pass_id"] == p["id"]]
        assert len(mine) == 2
        assert mine[0]["guest_name"] == "TEST_LogGuest"
        assert mine[0]["guard_name"] == "Bob Staff"
        assert mine[0]["resident_name"] == "Alex Johnson"
        assert "apartment" in mine[0] and mine[0]["at"].endswith("Z")
        assert not any(e["pass_id"] == old_id for e in d["entries"])
        assert d["total_entries"] == len(d["entries"])
        assert d["unique_guests"] == len({e["pass_id"] for e in d["entries"]})
        assert all("_id" not in e for e in d["entries"]) and "_id" not in d
        # sorted newest first
        ats = [e["at"] for e in d["entries"]]
        assert ats == sorted(ats, reverse=True)

        old_day = old_at.strftime("%Y-%m-%d")
        r2 = requests.get(f"{BASE_URL}/api/admin/visitors/log", params={"date": old_day, "tz_offset": 0}, headers=h("admin"))
        assert any(e["pass_id"] == old_id for e in r2.json()["entries"])
        assert not any(e["pass_id"] == p["id"] for e in r2.json()["entries"])

    def test_tz_offset_shifts_window(self, created):
        # Entry at 01:00Z on day D belongs to local D-1 for UTC-5 (tz_offset=300) and to D for IST (-330)
        pid = str(uuid.uuid4())
        at = datetime(2026, 6, 15, 1, 0, 0)
        DB.visitor_passes.insert_one({
            "id": pid, "code": unused_code(), "resident_id": TOK["resident"]["user_id"], "resident_name": "Alex Johnson",
            "guest_name": "TEST_TzGuest", "valid_from": at - timedelta(hours=1), "valid_until": at + timedelta(hours=1),
            "status": "active", "entries": [{"at": at, "guard_name": "Bob Staff"}], "created_at": at})
        created.append(pid)
        g = lambda date, tz: [e["pass_id"] for e in requests.get(f"{BASE_URL}/api/admin/visitors/log",
                              params={"date": date, "tz_offset": tz}, headers=h("admin")).json()["entries"]]
        assert pid in g("2026-06-14", 300)
        assert pid not in g("2026-06-15", 300)
        assert pid in g("2026-06-15", -330)
        assert pid not in g("2026-06-14", -330)


# ---------- Gate lockout ----------
class TestGateLockout:
    def test_lockout_flow(self, created):
        clear_lock("security")
        clear_lock("admin")
        valid = make_pass(created, "TEST_LockGuest")
        r1 = verify("security", unused_code())
        assert r1.status_code == 404 and "2 attempts left" in r1.json()["detail"], r1.text
        r2 = verify("security", unused_code())
        assert r2.status_code == 404 and "1 attempt left" in r2.json()["detail"], r2.text
        r3 = verify("security", unused_code())
        assert r3.status_code == 429 and "Too many wrong codes" in r3.json()["detail"], r3.text
        # valid code while locked -> 429
        r4 = verify("security", valid["code"])
        assert r4.status_code == 429, r4.text
        assert "15 more minutes" in r4.json()["detail"] or "more minute" in r4.json()["detail"]
        # bad format still 400 (format check precedes lock)
        assert verify("security", "12ab").status_code == 400
        # other guard not locked
        r5 = verify("admin", valid["code"])
        assert r5.status_code == 200 and r5.json()["allowed"] is True
        # lock persisted
        lock = DB.gate_locks.find_one({"guard_id": TOK["security"]["user_id"]})
        assert lock and lock["locked_until"] > datetime.utcnow() + timedelta(minutes=14)

    def test_lock_expiry_resets_counter(self, created):
        # Simulate lock expired: failures after lock end only should count
        gid = TOK["security"]["user_id"]
        # Realistic: failures happened 16 min ago, lock ended 1 min ago
        DB.gate_failures.update_many({"guard_id": gid}, [{"$set": {"at": {"$subtract": ["$at", 16 * 60 * 1000]}}}])
        DB.gate_locks.update_one({"guard_id": gid}, {"$set": {"locked_until": datetime.utcnow() - timedelta(minutes=1)}})
        r = verify("security", unused_code())
        assert r.status_code == 404 and "2 attempts left" in r.json()["detail"], r.text
        clear_lock("security")

    def test_cancelled_and_expired_do_not_count(self, created):
        clear_lock("security")
        p = make_pass(created, "TEST_CancelGuest")
        c = requests.post(f"{BASE_URL}/api/visitors/{p['id']}/cancel", headers=h("resident"))
        assert c.status_code == 200
        exp_id = str(uuid.uuid4())
        exp_code = unused_code()
        past = datetime.utcnow() - timedelta(days=1)
        DB.visitor_passes.insert_one({
            "id": exp_id, "code": exp_code, "resident_id": TOK["resident"]["user_id"], "resident_name": "Alex Johnson",
            "guest_name": "TEST_ExpiredGuest", "valid_from": past - timedelta(hours=2), "valid_until": past,
            "status": "active", "entries": [], "created_at": past - timedelta(hours=2)})
        created.append(exp_id)
        for _ in range(3):
            rc = verify("security", p["code"])
            assert rc.status_code == 403 and "cancelled" in rc.json()["detail"]
            re_ = verify("security", exp_code)
            assert re_.status_code == 403 and "expired" in re_.json()["detail"]
        assert DB.gate_locks.find_one({"guard_id": TOK["security"]["user_id"]}) is None
        r = verify("security", unused_code())
        assert r.status_code == 404 and "2 attempts left" in r.json()["detail"]
        clear_lock("security")

    def test_valid_code_does_not_reset_or_count(self, created):
        clear_lock("security")
        valid = make_pass(created, "TEST_MixGuest")
        assert verify("security", unused_code()).status_code == 404
        assert verify("security", valid["code"]).status_code == 200
        r = verify("security", unused_code())
        assert r.status_code == 404 and "1 attempt left" in r.json()["detail"], r.text
        clear_lock("security")
