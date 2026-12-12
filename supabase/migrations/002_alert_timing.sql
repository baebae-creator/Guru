-- 002_alert_timing.sql
-- 알림 타이밍 개편: 아침 8시 모닝 요약 · 야간 방해금지(00:00~08:00 KST) · 모닝 요약 대기열.
--
-- 적용
--   supabase db push
--   또는 SQL 편집기에 이 파일을 붙여 실행.
--
-- 설계 메모
--  · 한국 시간 기준으로 판단한다(앱·워커 모두). 미국 장 마감은 KST 06:00(서머타임 05:00)이고
--    SEC 공시는 대개 KST 23:00~07:30 에 올라온다. 그래서 00:00~08:00 사이에 뜬 '구루 매수·매도'
--    공시는 그 자리에서 울리지 않고 alert_queue 에 쌓아 두었다가 08:00 모닝 요약 한 통으로 보낸다.
--  · ±5% 급등락과 13D·13G 대량지분은 '바로 알림'이라 방해금지 시간에도 즉시 발송한다.
--  · 모닝 요약을 끈 구독자는 08:00 에 쌓인 알림을 한 건씩 따로 받는다(밤에는 조용).
--  · alert_queue 는 (device_id, alert_key) 유니크 — 워커가 15분마다 다시 돌아도 같은 알림이 두 번 쌓이지 않는다.

-- ---------------------------------------------------------------------------
-- 1) 구독 설정 두 칸 추가
-- ---------------------------------------------------------------------------
alter table public.push_subscriptions
  -- 아침 8시 모닝 요약 1통
  add column if not exists alert_morning_digest boolean not null default true,
  -- 야간 방해금지 00:00~08:00 KST(일반 공시만 묶는다)
  add column if not exists alert_quiet_hours boolean not null default true;

-- ---------------------------------------------------------------------------
-- 2) 모닝 요약 대기열
-- ---------------------------------------------------------------------------
create table if not exists public.alert_queue (
  id         bigserial primary key,
  device_id  text not null,
  alert_key  text not null,
  kind       text not null,
  title      text not null,
  body       text not null,
  data       jsonb,
  created_at timestamptz not null default now(),
  unique (device_id, alert_key)
);

create index if not exists alert_queue_device_idx on public.alert_queue (device_id, created_at);
create index if not exists alert_queue_created_idx on public.alert_queue (created_at);

alter table public.alert_queue enable row level security;
-- 정책 없음 → anon 은 접근 불가. 워커(service_role)만 읽고 쓴다.

-- 워커가 REST(PostgREST)로 접근하므로 테이블·시퀀스 권한을 명시한다.
grant all on public.alert_queue to service_role;
grant usage, select on sequence public.alert_queue_id_seq to service_role;

-- ---------------------------------------------------------------------------
-- 3) 구독 동기화 RPC — 알림 타이밍 두 칸까지 받는다
--    (인자 목록이 바뀌므로 기존 시그니처를 먼저 지운다)
-- ---------------------------------------------------------------------------
drop function if exists public.gf_sync_subscription(
  text, text, text, text[], text[], boolean, boolean, boolean, boolean, boolean
);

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
  p_is_pro boolean default false,
  p_morning_digest boolean default true,
  p_quiet_hours boolean default true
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
    alert_morning_digest, alert_quiet_hours,
    is_pro, updated_at
  ) values (
    p_device_id, p_token, coalesce(nullif(p_platform, ''), 'android'),
    coalesce(p_follows, '{}'), coalesce(p_watch, '{}'),
    coalesce(p_guru_buy, true), coalesce(p_guru_sell, true),
    coalesce(p_price_move, true), coalesce(p_bulk_filing, false),
    coalesce(p_morning_digest, true), coalesce(p_quiet_hours, true),
    coalesce(p_is_pro, false), now()
  )
  on conflict (device_id) do update set
    expo_push_token      = excluded.expo_push_token,
    platform             = excluded.platform,
    follows              = excluded.follows,
    watch_tickers        = excluded.watch_tickers,
    alert_guru_buy       = excluded.alert_guru_buy,
    alert_guru_sell      = excluded.alert_guru_sell,
    alert_price_move     = excluded.alert_price_move,
    alert_bulk_filing    = excluded.alert_bulk_filing,
    alert_morning_digest = excluded.alert_morning_digest,
    alert_quiet_hours    = excluded.alert_quiet_hours,
    is_pro               = excluded.is_pro,
    updated_at           = now();
end;
$$;

revoke all on function public.gf_sync_subscription(
  text, text, text, text[], text[], boolean, boolean, boolean, boolean, boolean, boolean, boolean
) from public;
grant execute on function public.gf_sync_subscription(
  text, text, text, text[], text[], boolean, boolean, boolean, boolean, boolean, boolean, boolean
) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) 구독 삭제 — 대기열도 같이 지운다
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
  delete from alert_queue where device_id = p_device_id;
end;
$$;

revoke all on function public.gf_delete_subscription(text) from public;
grant execute on function public.gf_delete_subscription(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) 만료 대기열 정리 — 7일 넘게 남은 줄(발송 실패·토큰 만료)은 버린다
-- ---------------------------------------------------------------------------
create or replace function public.gf_prune_alert_queue(p_days int default 7)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  delete from alert_queue where created_at < now() - make_interval(days => greatest(p_days, 1));
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.gf_prune_alert_queue(int) from public;
grant execute on function public.gf_prune_alert_queue(int) to service_role;
