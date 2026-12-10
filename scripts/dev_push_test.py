#!/usr/bin/env python3
"""등록된 기기로 시험 알림 한 통을 보낸다(실기기 수신 확인용).

  set -a && . ./.env.worker && set +a
  python3 scripts/dev_push_test.py                 # 등록된 모든 기기
  python3 scripts/dev_push_test.py --title "제목" --body "본문"

Expo Push API 로 바로 쏘므로 워커 규칙(중복 방지·13F 비교)을 거치지 않는다.
"""
from __future__ import annotations

import argparse
import json
import os
import urllib.request

URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
if not URL or not KEY:
    raise SystemExit("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 가 필요합니다 (.env.worker)")


def subs() -> list[dict]:
    req = urllib.request.Request(
        f"{URL}/rest/v1/push_subscriptions?select=device_id,expo_push_token,platform,is_pro",
        headers={"apikey": KEY, "Authorization": f"Bearer {KEY}"},
    )
    return json.loads(urllib.request.urlopen(req, timeout=30).read().decode() or "[]")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--title", default="구루팔로우 알림 테스트")
    ap.add_argument("--body", default="이 알림이 보이면 실기기 푸시가 연결된 거예요.")
    a = ap.parse_args()

    rows = subs()
    if not rows:
        print("등록된 기기가 없습니다. 앱 → 설정에서 알림 토글을 켜면 등록됩니다.")
        return
    print(f"기기 {len(rows)}대:", [r["device_id"] for r in rows])

    msgs = [
        {
            "to": r["expo_push_token"],
            "title": a.title,
            "body": a.body,
            "sound": "default",
            "channelId": "alerts",
            "data": {"type": "test"},
        }
        for r in rows
    ]
    req = urllib.request.Request(
        "https://exp.host/--/api/v2/push/send",
        data=json.dumps(msgs).encode(),
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    res = json.loads(urllib.request.urlopen(req, timeout=60).read().decode())
    for m, r in zip(msgs, res.get("data", [])):
        print(m["to"][:28] + "…", r)


if __name__ == "__main__":
    main()
