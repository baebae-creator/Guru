#!/usr/bin/env python3
"""구루팔로우 check-alerts Edge Function 의 호출 시크릿 등록 + pg_cron 15분 스케줄.

vault 의 ALERTS_TRIGGER_SECRET 값을 그대로 쓰되, 화면/기록에 값이 찍히지 않도록
환경변수로만 받아 Management API 로 보낸다.

  ALERTS_TRIGGER_SECRET="$ALERTS_TRIGGER_SECRET" python3 scripts/schedule_alerts.py
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request

PROJECT = "kjoorysxugzmvzivpvef"
HOST = "https://kjoorysxugzmvzivpvef.supabase.co"
TOKEN = open(os.path.join(os.path.dirname(__file__), "..", "..", ".secrets", "supabase-token")).read().strip()
secret = os.environ.get("ALERTS_TRIGGER_SECRET", "")
if len(secret) < 16:
    raise SystemExit("ALERTS_TRIGGER_SECRET missing")


def api(path: str, payload=None):
    req = urllib.request.Request(
        "https://api.supabase.com" + path,
        data=None if payload is None else json.dumps(payload).encode(),
        headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"},
        method="POST" if payload is not None else "GET",
    )
    try:
        body = urllib.request.urlopen(req, timeout=120).read().decode()
        return json.loads(body) if body else None
    except urllib.error.HTTPError as e:
        print("HTTP", e.code, e.read().decode()[:500])
        raise


def sql(query: str):
    return api(f"/v1/projects/{PROJECT}/database/query", {"query": query})


# 1) 함수 환경변수로 시크릿 등록
print("secrets:", api(f"/v1/projects/{PROJECT}/secrets", [{"name": "ALERTS_TRIGGER_SECRET", "value": secret}]))

# 2) pg_cron + pg_net, 15분마다 호출
url = f"{HOST}/functions/v1/check-alerts?key={secret}"
setup = f"""
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('gf-check-alerts') where exists (select 1 from cron.job where jobname = 'gf-check-alerts');
select cron.schedule(
  'gf-check-alerts',
  '*/15 * * * *',
  $job$ select net.http_post(url := '{url}', headers := '{{"Content-Type":"application/json"}}'::jsonb, timeout_milliseconds := 120000); $job$
);
"""
print("sql:", sql(setup))
print("jobs:", sql("select jobname, schedule, active from cron.job"))
