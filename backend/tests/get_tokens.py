# Helper: obtain OTP-login tokens for test users once and cache them in /tmp/tokens.json (OTP rate limit 3/5min)
import json
import os
import sys
import requests

BASE_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL').rstrip('/')
USERS = {
    "admin": "+919739010712",
    "resident": "+919876543210",
    "staff": "+1555176534842203",
    "security": "+1555176534842202",
}

out = {}
if os.path.exists('/tmp/tokens.json'):
    out = json.load(open('/tmp/tokens.json'))
for key, phone in USERS.items():
    if key in out and (len(sys.argv) < 2 or key not in sys.argv[1:]):
        continue
    r = requests.post(f"{BASE_URL}/api/auth/otp/request", json={"phone": phone})
    print(key, r.status_code, r.text[:120])
    if r.status_code != 200:
        continue
    otp = r.json()["otp_for_testing"]
    v = requests.post(f"{BASE_URL}/api/auth/otp/verify", json={"phone": phone, "otp_code": otp, "device_hash": "TEST_t1_device"})
    print(key, v.status_code, v.text[:120])
    if v.status_code == 200:
        d = v.json()
        out[key] = {"token": d["access_token"], "user_id": d["user_id"], "role": d["role"], "name": d["name"]}
json.dump(out, open('/tmp/tokens.json', 'w'))
print("saved", list(out.keys()))
