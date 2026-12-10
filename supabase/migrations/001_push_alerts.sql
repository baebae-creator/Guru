-- 001_push_alerts.sql
-- 구루팔로우 푸시 알림: 기기 구독 + 중복 발송 방지.
--
-- 적용
--   supabase db push                (Supabase CLI, migrations/ 를 그대로 올릴 때)
--   또는 SQL 편집기에 이 파일을 붙여 실행.
--
-- 설계 메모
--  · 계정이 없는 앱이라 '기기'가 구독 단위다. 앱이 만든 임의 device_id 를 기본 키로 쓴다.
--  · 앱은 anon 키로 테이블을 직접 읽거나 쓸 수 없다(RLS 정책 없음). 아래 SECURITY DEFINER
--    함수 두 개만 anon 에게 열어 둔다. 다른 기기의 토큰·관심 종목을 읽어 갈 수 없게 하기 위함이다.
--  · is_pro 는 앱이 보낸 값을 그대로 저장한다(스토어 영수증 검증 전 단계의 한계).
--    실제 과금을 붙일 때는 RevenueCat/Play 영수증 검증 결과로 이 컬럼을 갱신해야 한다.
--  · 워커(scripts/check_alerts.py, supabase/functions/check-alerts)는 service_role 키로 접근한다.

create table if not exists public.push_subscriptions (
  device_id         text primary key,
  expo_push_token   text not null,
  platform          text not null default 'android',
  -- 팔로우한 구루 id 배열 (app/src/data/gurus_13f.json 의 id)
  follows           text[] not null default '{}',
  -- 관심 종목 티커 배열 (예: NVDA)
  watch_tickers     text[] not null default '{}',
  -- 알림 토글 4종
  alert_guru_buy    boolean not null default true,
  alert_guru_sell   boolean not null default true,
  alert_price_move  boolean not null default true,
  alert_bulk_filing boolean not null default false,
  is_pro            boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists push_subscriptions_follows_idx on public.push_subscriptions using gin (follows);
create index if not exists push_subscriptions_watch_idx on public.push_subscriptions using gin (watch_tickers);

-- 같은 날/같은 공시에 같은 기기로 두 번 보내지 않기 위한 키.
--  13f:{guruId}:{accession}            공시를 처음 봤다는 표시(전역)
--  13f:{guruId}:{accession}:{deviceId} 그 기기에 보냈다는 표시
--  px:{ticker}:{YYYY-MM-DD}:{up|down}:{deviceId}  급등락(하루 한 번)
--  bulk:{accession}:{deviceId}          13D/13G
create table if not exists public.sent_alerts (
  alert_key text primary key,
  kind      text not null,
  subject   text,
  device_id text,
  sent_at   timestamptz not null default now()
);

create index if not exists sent_alerts_sent_at_idx on public.sent_alerts (sent_at desc);

alter table public.push_subscriptions enable row level security;
alter table public.sent_alerts enable row level security;
-- 정책을 만들지 않는다 → anon/authenticated 는 직접 접근 불가(워커는 service_role 로 우회).

-- ---------------------------------------------------------------------------
-- 앱 → 서버 구독 동기화 (upsert)
-- ---------------------------------------------------------------------------
create or replace function public.gf_sync_subscription(
  p_device_id text,
  p_token text,
  p_platform text default 'android',
  p_follows text[] default '{}',
  p_watch text[] default '{}',
  p_guru_buy boolean default true,
  p_guru_sell boolean default true,
  p_price_move boolean default true,
  p_bulk_filing boolean default false,
  p_is_pro boolean default false
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_device_id is null or length(p_device_id) < 8 then
    raise exception 'device_id required';
  end if;
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[.+\]$' then
    raise exception 'invalid expo push token';
  end if;

  insert into push_subscriptions (
    device_id, expo_push_token, platform, follows, watch_tickers,
    alert_guru_buy, alert_guru_sell, alert_price_move, alert_bulk_filing,
    is_pro, updated_at
  ) values (
    p_device_id, p_token, coalesce(nullif(p_platform, ''), 'android'),
    coalesce(p_follows, '{}'), coalesce(p_watch, '{}'),
    coalesce(p_guru_buy, true), coalesce(p_guru_sell, true),
    coalesce(p_price_move, true), coalesce(p_bulk_filing, false),
    coalesce(p_is_pro, false), now()
  )
  on conflict (device_id) do update set
    expo_push_token   = excluded.expo_push_token,
    platform          = excluded.platform,
    follows           = excluded.follows,
    watch_tickers     = excluded.watch_tickers,
    alert_guru_buy    = excluded.alert_guru_buy,
    alert_guru_sell   = excluded.alert_guru_sell,
    alert_price_move  = excluded.alert_price_move,
    alert_bulk_filing = excluded.alert_bulk_filing,
    is_pro            = excluded.is_pro,
    updated_at        = now();
end;
$$;

revoke all on function public.gf_sync_subscription(text, text, text, text[], text[], boolean, boolean, boolean, boolean, boolean) from public;
grant execute on function public.gf_sync_subscription(text, text, text, text[], text[], boolean, boolean, boolean, boolean, boolean) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 앱 → 구독 삭제 (설정 초기화·앱 삭제)
-- ---------------------------------------------------------------------------
create or replace function public.gf_delete_subscription(p_device_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_device_id is null then
    return;
  end if;
  delete from push_subscriptions where device_id = p_device_id;
  delete from sent_alerts where device_id = p_device_id;
end;
$$;

revoke all on function public.gf_delete_subscription(text) from public;
grant execute on function public.gf_delete_subscription(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 워커가 Expo Push 로 보낼 때 쓰는 만료 토큰 정리용(선택): 30일 지난 발송 기록 삭제
-- ---------------------------------------------------------------------------
create or replace function public.gf_prune_sent_alerts(p_days int default 30)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  delete from sent_alerts where sent_at < now() - make_interval(days => greatest(p_days, 1));
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.gf_prune_sent_alerts(int) from public;
-- service_role 만 실행(워커). anon 에게는 열지 않는다.
grant execute on function public.gf_prune_sent_alerts(int) to service_role;
