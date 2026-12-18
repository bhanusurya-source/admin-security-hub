# Visitor Passes feature tests: pre-approve, my passes, cancel, guard verify (roles, windows, entries)
import json
import os
import time
from datetime import datetime, timedelta, timezone

import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL').rstrip('/')
TOKENS = json.load(open('/tmp/tokens.json'))  # created by get_tokens.py
CREATED_IDS = []


def H(role):
    return {"Authorization": f"Bearer {TOKENS[role]['token']}", "Content-Type": "application/json"}


def iso(dt):
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def now():
    return datetime.now(timezone.utc)


def create(role="resident", start_delta=timedelta(minutes=-5), dur=timedelta(hours=2), name="TEST_Guest", **extra):
    s = now() + start_delta
    body = {"guest_name": name, "valid_from": iso(s), "valid_until": iso(s + dur), **extra}
    r = requests.post(f"{BASE_URL}/api/visitors/pre-approve", json=body, headers=H(role))
    if r.status_code == 200:
        CREATED_IDS.append(r.json()["pass"]["id"])
    return r


@pytest.fixture(scope="session", autouse=True)
def cleanup():
    yield
    env = dict(l.strip().split("=", 1) for l in open('/app/backend/.env') if "=" in l and not l.startswith("#"))
    db = MongoClient(env["MONGO_URL"].strip('"'))[env["DB_NAME"].strip('"')]
    if os.environ.get("KEEP_PASSES") != "1":
        db.visitor_passes.delete_many({"id": {"$in": CREATED_IDS}})


# --- pre-approve ---
class TestPreApprove:
    def test_create_valid_pass(self):
        r = create(guest_phone="+911111111111")
        assert r.status_code == 200, r.text
        p = r.json()["pass"]
        assert len(p["code"]) == 6 and p["code"].isdigit()
        assert p["status"] == "active"
        assert p["entries"] == []
        assert p["guest_name"] == "TEST_Guest"
        assert p["resident_name"] == "Alex Johnson"
        assert p["valid_from"].endswith("Z")

    def test_upcoming_status(self):
        r = create(start_delta=timedelta(hours=3))
        assert r.status_code == 200
        assert r.json()["pass"]["status"] == "upcoming"

    def test_end_before_start(self):
        r = create(dur=timedelta(hours=-1))
        assert r.status_code == 400 and "after" in r.json()["detail"]

    def test_window_in_past(self):
        r = create(start_delta=timedelta(hours=-5), dur=timedelta(hours=1))
        assert r.status_code == 400 and "over" in r.json()["detail"]

    def test_window_over_7_days(self):
        r = create(dur=timedelta(days=7, hours=1))
        assert r.status_code == 400 and "7 days" in r.json()["detail"]

    def test_exactly_7_days_ok(self):
        assert create(dur=timedelta(days=7)).status_code == 200

    def test_empty_name_rejected(self):
        assert create(name="").status_code == 422

    def test_whitespace_name_rejected(self):
        r = create(name="   ")
        assert r.status_code in (400, 422), f"whitespace-only guest_name accepted: {r.text[:200]}"

    def test_timezone_offset_input(self):
        s = (now() - timedelta(minutes=1)).astimezone(timezone(timedelta(hours=5, minutes=30)))
        body = {"guest_name": "TEST_TZ", "valid_from": s.isoformat(), "valid_until": (s + timedelta(hours=1)).isoformat()}
        r = requests.post(f"{BASE_URL}/api/visitors/pre-approve", json=body, headers=H("resident"))
        assert r.status_code == 200
        CREATED_IDS.append(r.json()["pass"]["id"])
        assert r.json()["pass"]["status"] == "active"

    def test_no_token(self):
        s = now()
        r = requests.post(f"{BASE_URL}/api/visitors/pre-approve", json={"guest_name": "TEST_x", "valid_from": iso(s), "valid_until": iso(s + timedelta(hours=1))})
        assert r.status_code in (401, 403)


# --- my passes + cancel ---
class TestMyAndCancel:
    def test_my_only_own(self):
        pid = create().json()["pass"]["id"]
        mine = requests.get(f"{BASE_URL}/api/visitors/my", headers=H("resident")).json()["passes"]
        assert any(p["id"] == pid for p in mine)
        staff = requests.get(f"{BASE_URL}/api/visitors/my", headers=H("staff")).json()["passes"]
        assert not any(p["id"] == pid for p in staff)

    def test_cancel_other_user_404_owner_ok(self):
        pid = create().json()["pass"]["id"]
        r = requests.post(f"{BASE_URL}/api/visitors/{pid}/cancel", headers=H("staff"))
        assert r.status_code == 404
        r = requests.post(f"{BASE_URL}/api/visitors/{pid}/cancel", headers=H("resident"))
        assert r.status_code == 200 and r.json()["pass"]["status"] == "cancelled"
        mine = requests.get(f"{BASE_URL}/api/visitors/my", headers=H("resident")).json()["passes"]
        assert next(p for p in mine if p["id"] == pid)["status"] == "cancelled"
        r = requests.post(f"{BASE_URL}/api/visitors/{pid}/cancel", headers=H("resident"))
        assert r.status_code == 400

    def test_cancel_nonexistent(self):
        assert requests.post(f"{BASE_URL}/api/visitors/nope-123/cancel", headers=H("resident")).status_code == 404


# --- guard verify ---
class TestVerify:
    def test_resident_forbidden(self):
        r = requests.post(f"{BASE_URL}/api/visitors/verify", json={"code": "123456"}, headers=H("resident"))
        assert r.status_code == 403

    def test_no_token(self):
        r = requests.post(f"{BASE_URL}/api/visitors/verify", json={"code": "123456"})
        assert r.status_code in (401, 403)

    def test_bad_format(self):
        for c in ["12345", "abcdef", "1234567", ""]:
            r = requests.post(f"{BASE_URL}/api/visitors/verify", json={"code": c}, headers=H("staff"))
            assert r.status_code == 400, (c, r.status_code)

    def test_unknown_code_404(self):
        mine = requests.get(f"{BASE_URL}/api/visitors/my", headers=H("resident")).json()["passes"]
        codes = {p["code"] for p in mine}
        c = next(f"{i:06d}" for i in range(999999, 0, -1) if f"{i:06d}" not in codes)
        r = requests.post(f"{BASE_URL}/api/visitors/verify", json={"code": c}, headers=H("security"))
        assert r.status_code == 404

    def test_valid_and_repeat_entries_all_guard_roles(self):
        p = create().json()["pass"]
        for i, role in enumerate(["staff", "security", "admin"], start=1):
            r = requests.post(f"{BASE_URL}/api/visitors/verify", json={"code": p["code"]}, headers=H(role))
            assert r.status_code == 200, (role, r.text)
            d = r.json()
            assert d["allowed"] is True and len(d["pass"]["entries"]) == i
            assert d["pass"]["entries"][-1]["guard_name"] == TOKENS[role]["name"]
        mine = requests.get(f"{BASE_URL}/api/visitors/my", headers=H("resident")).json()["passes"]
        got = next(x for x in mine if x["id"] == p["id"])
        assert [e["guard_name"] for e in got["entries"]] == ["Bob Staff", "Jane Security", "Bhanu Surya S"]

    def test_code_with_spaces_trimmed(self):
        p = create().json()["pass"]
        r = requests.post(f"{BASE_URL}/api/visitors/verify", json={"code": f" {p['code']} "}, headers=H("staff"))
        assert r.status_code == 200

    def test_cancelled_pass(self):
        p = create().json()["pass"]
        requests.post(f"{BASE_URL}/api/visitors/{p['id']}/cancel", headers=H("resident"))
        r = requests.post(f"{BASE_URL}/api/visitors/verify", json={"code": p["code"]}, headers=H("staff"))
        assert r.status_code == 403 and "cancelled" in r.json()["detail"]

    def test_upcoming_pass_too_early(self):
        p = create(start_delta=timedelta(hours=2)).json()["pass"]
        r = requests.post(f"{BASE_URL}/api/visitors/verify", json={"code": p["code"]}, headers=H("staff"))
        assert r.status_code == 403 and "Too early" in r.json()["detail"]

    def test_expired_pass(self):
        p = create(start_delta=timedelta(minutes=-30), dur=timedelta(minutes=30, seconds=4)).json()["pass"]
        time.sleep(6)
        r = requests.post(f"{BASE_URL}/api/visitors/verify", json={"code": p["code"]}, headers=H("staff"))
        assert r.status_code == 403 and "expired" in r.json()["detail"]
        mine = requests.get(f"{BASE_URL}/api/visitors/my", headers=H("resident")).json()["passes"]
        assert next(x for x in mine if x["id"] == p["id"])["status"] == "expired"
