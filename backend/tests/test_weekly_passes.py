# Weekly visitor passes (maid/driver): pre-approve validation, weekday/time-window verify, cancel, one-time regression
import json
import os
from datetime import datetime, timedelta, timezone

import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL').rstrip('/')
TOKENS = json.load(open('/tmp/tokens.json'))  # created by get_tokens.py
CREATED_IDS = []
DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def H(role):
    return {"Authorization": f"Bearer {TOKENS[role]['token']}", "Content-Type": "application/json"}


def iso(dt):
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def now():
    return datetime.now(timezone.utc)


def weekly(weekdays=None, start="00:00", end="23:59", days=14, tz=0, name="TEST_Weekly", from_delta=timedelta(minutes=-5), **extra):
    s = now() + from_delta
    body = {"guest_name": name, "valid_from": iso(s), "valid_until": iso(s + timedelta(days=days)),
            "pass_type": "weekly", "weekdays": weekdays if weekdays is not None else [0, 1, 2, 3, 4, 5],
            "daily_start": start, "daily_end": end, "tz_offset": tz, **extra}
    r = requests.post(f"{BASE_URL}/api/visitors/pre-approve", json=body, headers=H("resident"))
    if r.status_code == 200:
        CREATED_IDS.append(r.json()["pass"]["id"])
    return r


def verify(code, role="staff"):
    return requests.post(f"{BASE_URL}/api/visitors/verify", json={"code": code}, headers=H(role))


def window_now(offset_min=0):
    """Return (weekday, start, end) that contains the current local time for tz_offset=offset_min."""
    local = datetime.utcnow() - timedelta(minutes=offset_min)
    start = f"{local.hour:02d}:00"
    end = f"{local.hour + 2:02d}:00" if local.hour <= 21 else "23:59"
    return local.weekday(), start, end


@pytest.fixture(scope="session", autouse=True)
def cleanup():
    yield
    env = dict(l.strip().split("=", 1) for l in open('/app/backend/.env') if "=" in l and not l.startswith("#"))
    db = MongoClient(env["MONGO_URL"].strip('"'))[env["DB_NAME"].strip('"')]
    db.visitor_passes.delete_many({"id": {"$in": CREATED_IDS}})
    for role in ("staff", "security", "admin"):
        db.gate_failures.delete_many({"guard_id": TOKENS[role]["user_id"]})
        db.gate_locks.delete_many({"guard_id": TOKENS[role]["user_id"]})


# --- weekly pre-approve validation ---
class TestWeeklyValidation:
    def test_no_weekdays(self):
        r = weekly(weekdays=[])
        assert r.status_code == 400 and "weekday" in r.json()["detail"].lower()

    def test_missing_weekdays_field(self):
        s = now()
        r = requests.post(f"{BASE_URL}/api/visitors/pre-approve", headers=H("resident"), json={
            "guest_name": "TEST_W", "valid_from": iso(s), "valid_until": iso(s + timedelta(days=3)),
            "pass_type": "weekly", "daily_start": "07:00", "daily_end": "11:00"})
        assert r.status_code == 400

    @pytest.mark.parametrize("wd", [[7], [-1], [0, 9]])
    def test_weekday_out_of_range(self, wd):
        assert weekly(weekdays=wd).status_code == 400

    @pytest.mark.parametrize("s,e", [("11:00", "07:00"), ("09:00", "09:00")])
    def test_end_not_after_start(self, s, e):
        r = weekly(start=s, end=e)
        assert r.status_code == 400 and "after" in r.json()["detail"]

    @pytest.mark.parametrize("s,e", [("7:00", "11:00"), ("24:00", "23:00"), ("07:60", "11:00"), ("abc", "11:00"), ("07:00", None)])
    def test_bad_hhmm(self, s, e):
        r = weekly(start=s, end=e)
        assert r.status_code == 400 and "HH:MM" in r.json()["detail"]

    def test_over_184_days(self):
        r = weekly(days=185)
        assert r.status_code == 400 and "6 months" in r.json()["detail"]

    def test_exactly_184_days_ok(self):
        assert weekly(days=184).status_code == 200

    def test_bad_tz_offset(self):
        assert weekly(tz=900).status_code == 400

    def test_bad_pass_type(self):
        s = now()
        r = requests.post(f"{BASE_URL}/api/visitors/pre-approve", headers=H("resident"), json={
            "guest_name": "TEST_W", "valid_from": iso(s), "valid_until": iso(s + timedelta(hours=2)), "pass_type": "monthly"})
        assert r.status_code == 422

    def test_valid_response_fields_and_persist(self):
        r = weekly(weekdays=[3, 0, 0, 1], start="07:00", end="11:00", days=30)
        assert r.status_code == 200
        p = r.json()["pass"]
        assert p["pass_type"] == "weekly"
        assert p["weekdays"] == [0, 1, 3]  # deduped + sorted
        assert p["daily_start"] == "07:00" and p["daily_end"] == "11:00"
        assert p["status"] == "active" and len(p["code"]) == 6
        mine = requests.get(f"{BASE_URL}/api/visitors/my", headers=H("resident")).json()["passes"]
        got = next(x for x in mine if x["id"] == p["id"])
        assert got["pass_type"] == "weekly" and got["weekdays"] == [0, 1, 3] and "_id" not in got


# --- weekly verify ---
class TestWeeklyVerify:
    def test_allowed_now_and_repeat(self):
        wd, s, e = window_now()
        p = weekly(weekdays=[wd], start=s, end=e).json()["pass"]
        r1 = verify(p["code"], "staff")
        assert r1.status_code == 200 and r1.json()["allowed"] is True
        r2 = verify(p["code"], "security")
        assert r2.status_code == 200
        assert len(r2.json()["pass"]["entries"]) == 2

    def test_allowed_with_ist_offset(self):
        wd, s, e = window_now(-330)
        p = weekly(weekdays=[wd], start=s, end=e, tz=-330).json()["pass"]
        assert verify(p["code"]).status_code == 200

    def test_ist_window_wrong_under_utc(self):
        # same local IST window but stored as UTC -> should only pass if UTC hour also in window
        wd, s, e = window_now(-330)
        p = weekly(weekdays=[wd], start=s, end=e, tz=300).json()["pass"]  # UTC-5 interpretation
        assert verify(p["code"]).status_code == 403

    def test_other_weekday_403(self):
        wd, _, _ = window_now()
        other = [(wd + 1) % 7, (wd + 2) % 7]
        p = weekly(weekdays=other, start="00:00", end="23:59").json()["pass"]
        r = verify(p["code"])
        assert r.status_code == 403
        d = r.json()["detail"]
        assert d.startswith("Not allowed right now. This weekly pass works")
        assert all(DAYS[x] in d for x in other) and "00:00" in d and "23:59" in d

    def test_outside_hours_403(self):
        wd, _, _ = window_now()
        h = datetime.utcnow().hour
        s, e = (f"{h + 2:02d}:00", f"{h + 3:02d}:00") if h <= 20 else ("00:00", "01:00")
        p = weekly(weekdays=[wd], start=s, end=e).json()["pass"]
        r = verify(p["code"])
        assert r.status_code == 403 and "Not allowed right now" in r.json()["detail"]

    def test_wrong_window_does_not_count_toward_lock(self):
        wd, _, _ = window_now()
        p = weekly(weekdays=[(wd + 3) % 7]).json()["pass"]
        for _ in range(4):
            assert verify(p["code"], "admin").status_code == 403  # never 429

    def test_cancelled_weekly_403(self):
        wd, s, e = window_now()
        p = weekly(weekdays=[wd], start=s, end=e).json()["pass"]
        c = requests.post(f"{BASE_URL}/api/visitors/{p['id']}/cancel", headers=H("resident"))
        assert c.status_code == 200 and c.json()["pass"]["status"] == "cancelled"
        r = verify(p["code"])
        assert r.status_code == 403 and "cancelled" in r.json()["detail"]

    def test_weekly_not_started_yet(self):
        wd, s, e = window_now()
        p = weekly(weekdays=[wd], start=s, end=e, from_delta=timedelta(days=1)).json()["pass"]
        r = verify(p["code"])
        assert r.status_code == 403 and "Too early" in r.json()["detail"]


# --- one-time regression ---
class TestOneTimeRegression:
    def test_one_time_default_and_verify(self):
        s = now() - timedelta(minutes=5)
        r = requests.post(f"{BASE_URL}/api/visitors/pre-approve", headers=H("resident"), json={
            "guest_name": "TEST_OneTime", "valid_from": iso(s), "valid_until": iso(s + timedelta(hours=2))})
        assert r.status_code == 200
        p = r.json()["pass"]
        CREATED_IDS.append(p["id"])
        assert p["pass_type"] == "one_time" and p["weekdays"] is None and p["daily_start"] is None
        assert verify(p["code"]).status_code == 200

    def test_one_time_ignores_weekly_fields_and_7day_cap(self):
        s = now()
        r = requests.post(f"{BASE_URL}/api/visitors/pre-approve", headers=H("resident"), json={
            "guest_name": "TEST_OneTime", "valid_from": iso(s), "valid_until": iso(s + timedelta(days=8)),
            "weekdays": [0], "daily_start": "07:00", "daily_end": "08:00"})
        assert r.status_code == 400 and "7 days" in r.json()["detail"]
