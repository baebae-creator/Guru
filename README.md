# 구루팔로우 (GuruFollow)

월가 구루들의 13F 공시를 모아 **누가 무엇을 사고 있는지** 보여 주는 Expo(React Native) 앱입니다.
데이터는 전부 미국 SEC EDGAR 원문에서 직접 받아 파싱합니다. 가짜 보유 종목은 넣지 않았습니다.

- 최신 데이터: **2026년 3분기 13F** (기준일 2026-09-30, 2026-11-12~11-17 접수)
- 13F 보유가 있는 펀드 **19곳**, 종목 **700개**, 동시 매수 레드이더 **150건**, 13D/13G **24건**

## 화면

| 홈(레이더) | 구루 랭킹 |
| --- | --- |
| ![홈](docs/screens/radar.png) | ![랭킹](docs/screens/ranking.png) |
| 구루 상세 | 종목 상세(차트) |
| ![구루](docs/screens/guru.png) | ![종목](docs/screens/stock.png) |
| 종목 검색 | 설정·알림 |
| ![검색](docs/screens/search.png) | ![설정](docs/screens/settings.png) |
| Pro 안내 | 구루 보유 상위 |
| ![Pro](docs/screens/pro.png) | ![보유](docs/screens/guru_top.png) |
| 구루 검색 결과 | |
| ![구루 검색](docs/screens/search_guru.png) | |

추가 화면: `docs/screens/stock_crypto.png`(코인·기관 보유), `docs/screens/ranking_form4.png`(Form 4 랭킹),
`docs/screens/guru_form4.png`(내부자 상세)은 `scripts/shoot_new.py`가 만듭니다.

`docs/screens/*.png`는 `scripts/shoot_docs.py`(+ 구루 검색 결과는 `scripts/shoot_search_guru.py`)로
다시 만들 수 있습니다(웹 번들을 로컬에서 띄우고 Playwright로 캡처, 콘솔 에러 0 확인).
설계(QA)용으로 더 많이 찍은 스크린샷은 `shots/`에 있고 `scripts/shoot.py`가 만듭니다.

## 빠르게 실행

```bash
cd app
npm install
npx expo start          # 웹/Expo Go
npx tsc --noEmit        # 타입 검사
npx expo export --platform web --output-dir dist   # 웹 번들 검증
```

EAS 클라우드 빌드는 이번 범위에서 돌리지 않았습니다(Expo 무료 Android 빌드 한도 소진).

## 종목 검색 · 실시간 차트

검색과 시세는 Supabase Edge Function **`market-data`**(`kjoorysxugzmvzivpvef`)를 거칩니다.
Yahoo Finance 는 모바일에서 User-Agent·CORS·429 로 막히고 **한국어 질의를 거부**하기 때문에 서버가 중간에서 처리합니다.

| 요청 | 하는 일 |
| --- | --- |
| `?action=search&q=삼성전자` | 한글 사전(`koSymbols`) → 없으면 Yahoo Search(영문·티커) |
| `?action=chart&symbol=NVDA&range=1mo&interval=1d` | 기간 차트 + 1일 메타(전일 종가·등락) 병합 |
| `?action=quotes&symbols=NVDA,MSTR,005930.KS` | 검색 목록·홈 코인 카드용 현재가 |
| `?action=treasury&coin=bitcoin` | CoinGecko 상장사·기관 보유량 |

- 앱: `app/src/lib/market.ts` — 30초 메모리 캐시, 진행 중 요청 공유, 9초 타임아웃, 프록시 실패 시 Yahoo 직접 호출 폴백.
- 차트: `app/src/components/Charts.tsx` 의 `PriceChart` — SVG 라인·에어리어, 1D/1W/1M/3M/1Y/5Y, 손가락 터치 시 시점 가격·시각.
- 등락률은 항상 `현재가 − 전일 종가`로 계산합니다. Yahoo 기간 차트의 `chartPreviousClose` 는 기간 시작 전 종가라 쓰지 않습니다.
- 검색 한도: **결과를 실제로 열 때만** 무료 1회 차감. 입력·결과 없음·API 실패에는 차감하지 않습니다(2026-12-11 수정).
- 한글 사전은 `app/src/data/koSymbols.json` 이 원본이고 `python3 scripts/gen_ko_symbols.py` 로 서버 사본을 만듭니다.

배포:

```bash
npx supabase functions deploy market-data --no-verify-jwt --project-ref kjoorysxugzmvzivpvef
npx supabase functions deploy check-alerts --no-verify-jwt --project-ref kjoorysxugzmvzivpvef
```

## 코인 20개

`BTC-USD` `ETH-USD` `SOL-USD` `XRP-USD` `DOGE-USD` `ADA-USD` `AVAX-USD` `LINK-USD` `DOT-USD` `LTC-USD`
`BCH-USD` `XLM-USD` `TON11419-USD` `SUI20947-USD` `NEAR-USD` `APT21794-USD` `ARB11841-USD` `ATOM-USD` `FIL-USD` `BNB-USD`

- 한글(`비트코인`·`이더리움`·`솔라나`·`리플`…)과 티커 모두 검색되고, 주식과 같은 상세 화면에서 1D~5Y 차트를 봅니다.
- BTC·ETH 상세: CoinGecko `companies/public_treasury` 의 상장사·기관 보유량(Strategy 853,000 BTC 등)과
  현물 ETF(IBIT·FBTC·GBTC·ARKB)·관련주(MSTR·COIN·MARA) 시세, 13F 구루 보유 수를 함께 보여 줍니다.
- 알트코인 18개는 공식 상장사·13F 집계가 없어 **시세·차트만** 제공하며 화면에 그 사실을 적습니다.

## 구루 · 내부자 로스터

| 구분 | 인원 | 데이터 |
| --- | --- | --- |
| 13F 기관·거장·국부펀드 | 32명 | SEC EDGAR 13F-HR (분기) |
| Form 4 창업자·CEO | 8명 | SEC EDGAR Form 4 (내부자 변동, 2영업일) |

- 2026-12-11 추가 13F: 빌 게이츠(게이츠 재단), 손정의(소프트뱅크), 피터 틸(Thiel Macro), 론 바론(바론 캐피털),
  젠슨 황(NVIDIA 자사 13F), 순다르 피차이(Alphabet 자사 13F), 국민연금(NPS), 사우디 PIF, 노르웨이 NBIM,
  캐시 우드(ARK), 하워드 막스(Oaktree).
- Form 4: 일론 머스크(TSLA), 마크 저커버그(META), 제프 베이조스(AMZN), 팀 쿡(AAPL), 사티아 나델라(MSFT),
  래리 엘리슨(ORCL), 마이클 세일러(MSTR), 젠슨 황(NVDA — NVIDIA 13F에 합쳐 표시).
- 랭킹은 `전체 / 13F / Form 4` 필터를 제공하고, 13F는 공개 연평균·13F 1년·분기, Form 4는 보유 지분 가치로 줄을 세웁니다.
- Form 4는 변동 공시라 전체 지분이 아닐 수 있습니다. 화면에 "최근 공시"와 "보유 주식 기준일"을 따로 적고,
  보상 지급(A)·옵션 행사(M)는 매수로 보지 않습니다.
- 사진은 39명 전원 256×256 로컬 에셋(`app/assets/gurus/`)이며 출처는 `scripts/photos/sources.json` 에 있습니다.

## 데이터 파이프라인

```bash
python3 scripts/fetch_sec_13f.py          # SEC 13F 수집 → app/src/data/gurus_13f.json
python3 scripts/fetch_sec_13f.py --no-prices   # 가격 조회 없이 13F만(오프라인 확인용)
python3 scripts/fetch_sec_form4.py            # Form 4 내부자 공시 → app/src/data/form4_gurus.json
python3 scripts/gen_ko_symbols.py             # 한글 사전 JSON → Edge Function 사본
```

동작 순서:

1. `data.sec.gov/submissions/CIK##########.json`에서 각 펀드의 **13F-HR** 목록을 받아
   information table XML이 실제로 들어 있는 최신 공시를 고릅니다(13F-NT만 낸 분기는 건너뛰고
   마지막 13F-HR 기준으로 표시하며 그 사실을 `dataNote`에 남깁니다 — 예: 퍼싱스퀘어, 2026-03-31).
2. `www.sec.gov/Archives/.../index.json`에서 `.xml` 파일을 찾아 `<informationTable>`을 파싱합니다.
   같은 CUSIP·콜/풋 라인은 합산하고, 전 분기 공시와 비교해 `new / increase / decrease / unchanged /
   soldOut`을 계산합니다.
3. CUSIP→티커는 OpenFIGI(무료, 키 불필요)로, 가격은 Yahoo Finance 차트 API(수정 종가)로 받습니다.
4. **13F 계산 수익률**: 분기말에 보고된 상위 25종목을 그 시점 금액 비중으로 가중해 1년/분기 가격
   수익률을 계산합니다. 실제 펀드 수익률이 아니라 공시된 상위 보유 종목의 추정치이며, 화면에는
   "포트폴리오의 N%만 가격 반영"처럼 표본 비중을 함께 적습니다.
5. 13D/13G는 각 펀드의 `SCHEDULE 13D/G` 공시 원본 XML에서 대상 회사명을 뽑아 최근 24건을 싣습니다.

응답은 `.sec-cache/`에 캐시되어 다시 실행하면 받은 것부터 재사용합니다(SEC 요청은 초당 10회 이하,
User-Agent에 연락처 포함).

## 수익화 구조 (무료 / Pro)

| | 무료 | Pro (월 2,900원 · 연 24,000원) |
| --- | --- | --- |
| 구루 팔로우 | 1명 (2명째에서 Pro 안내 모달) | 무제한 |
| 종목 검색 | 하루 2회 (3회째에서 Pro 안내 모달) | 무제한 |
| 동시 매수 레이더 | 상위만 | 전체 |
| 푸시 알림 | 구루 신규 매수·비중 확대 | 매수 + 매도 + 관심 종목 ±5% + 13D·13G |
| 알림 타이밍 | 아침 8시 모닝 요약 · 야간 방해금지 | 같음(무료 포함) |
| 광고 배너 | 있음 | 없음 |

연 구독은 월 2,000원꼴로 월 구독(12개월 34,800원)보다 31% 싸다. 가격은 `app/src/store.tsx` 의
`PLANS` 한 곳에서만 고치면 Pro 모달·설정·구매 버튼·할인율 표시가 같이 바뀐다.

- Pro 상태·팔로우·검색 횟수·관심 종목은 `AsyncStorage`에 저장됩니다.
- 인앱결제 연결 지점은 `app/src/lib/pro.ts` 한 곳입니다. `purchasePro()` / `restorePro()`를
  RevenueCat(`react-native-purchases`) 호출로 바꾸고, 스토어에 `gf.pro.monthly`(월 2,900원) ·
  `gf.pro.yearly`(연 24,000원) 상품을 등록하면 화면은 그대로 동작합니다.
- 개발 빌드에서는 Pro 모달·설정의 "테스트용 전환"으로 결제 없이 Pro 상태를 확인할 수 있습니다.

## 푸시 알림 (구루 매매 · 관심 종목 ±5%)

구조: 앱이 기기 토큰과 알림 설정을 Supabase 에 올리고, 워커가 15분마다 SEC EDGAR 와 Yahoo
Finance 를 확인해 Expo Push 로 보낸다.

```
앱(Expo)                          Supabase                         워커(15분)
─────────                         ─────────                        ──────────
expo-notifications 토큰  ───────▶  push_subscriptions  ◀──────────  scripts/check_alerts.py
설정 토글 4종            (RPC)     sent_alerts           ────────▶  또는 functions/check-alerts
                                        │                                │
                                        └────────── Expo Push API ───────┘
                                                        │
                                                   기기 알림
```

알림 4종(설정 화면): ① 구루 신규 매수·비중 확대(무료) ② 구루 비중 축소·전량 매도(Pro)
③ 관심 종목 ±5% 급등락(Pro) ④ 13D·13G 대량지분 공시(Pro).

### 알림 타이밍 (2026-12-12)

| | 기본값 | 동작 |
| --- | --- | --- |
| 아침 8시 모닝 요약 | 켜짐 | 밤사이 알림을 08:00 KST 한 통으로(`모닝 요약 · 밤사이 N건`) |
| 야간 방해금지 00:00~08:00 | 켜짐 | 그 시간에 뜬 **구루 매수·매도 공시**는 깨우지 않고 모닝 요약으로 |
| ±5% 급등락 · 13D/13G | — | 방해금지 시간에도 **즉시** (미국 장이 도는 시간대의 핵심 알림) |

- 앱을 **처음 열면** 홈이 뜨자마자 알림 권한을 묻고, 허용하면 바로 Expo 토큰을 받아 서버에
  등록한다(`app/src/store.tsx` 의 `pushAsked` 1회 가드). 예전에는 설정 탭에 들어가야만 물어봐서
  막 설치한 기기가 서버에 등록되지 않았다.
- 모닝 요약을 끄면 08:00 에 쌓인 알림을 한 건씩 따로 보낸다(밤에는 그대로 조용).
- 워커가 00:00~08:00 에 만든 일반 공시 알림은 `alert_queue` 에 쌓이고, 08시대(실패 시 09시대)
  실행이 모아서 보낸 뒤 비운다. 아무 일도 없었으면 빈 모닝 요약은 보내지 않는다.

- 앱: `app/src/lib/push.ts` — 권한 요청, Expo Push 토큰, Supabase 구독 동기화.
  `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` 가 없으면 동기화를 건너뛰고
  설정만 기기에 저장한다(앱은 그대로 동작).
- DB: `supabase/migrations/001_push_alerts.sql` — `push_subscriptions`, `sent_alerts`.
  `002_alert_timing.sql` — 모닝 요약·방해금지 설정 두 칸과 `alert_queue` 대기열.
  앱은 테이블에 직접 접근하지 못하고 `gf_sync_subscription` / `gf_delete_subscription` 두 함수만 쓴다.
- 워커: `scripts/check_alerts.py`(로컬·GitHub Actions) 와 `supabase/functions/check-alerts/index.ts`
  (Supabase Edge Function, Deno). 두 구현은 같은 규칙을 쓰므로 한쪽을 고치면 다른 쪽도 같이 고칠 것.
- 발송 문구 예: `워런 버핏 매수 — DAL +12% (비중 1.8%) · LEN +99% (비중 0.7%)`,
  `NVDA 📉 -5.2% — 주가가 5.2% 떨어졌어요 ($132.40)`.
- 같은 공시·같은 날 급등락은 `sent_alerts` 키로 한 번만 보낸다. Expo 가 `DeviceNotRegistered`
  를 돌려준 토큰은 구독에서 지운다.

### 실기기 푸시 켜기

**2026-12-10 현재 이미 세팅된 것** (다시 만들 필요 없음)

| 항목 | 값 |
| --- | --- |
| Supabase 프로젝트 | `gurufollow` · ref `kjoorysxugzmvzivpvef` · 서울(ap-northeast-2) · 무료 |
| 마이그레이션 | `001_push_alerts.sql`·`002_alert_timing.sql` 적용 완료 (`push_subscriptions`·`sent_alerts`·`alert_queue`, RLS 켜짐) |
| 워커 | Edge Function `check-alerts` 배포 + `pg_cron` `gf-check-alerts` 15분(`*/15 * * * *`) |
| 워커 호출 키 | Edge Secret `ALERTS_TRIGGER_SECRET` · `.../check-alerts?key=<secret>` |
| Firebase | 프로젝트 `gurufollow-12cf9` · Android 앱 `com.baebae.gurufollow` |
| `google-services.json` | `app/google-services.json` (커밋됨) |
| FCM V1 키 | `firebase-adminsdk-fbsvc@gurufollow-12cf9.iam.gserviceaccount.com` → Expo 자격증명에 등록 |
| Expo 프로젝트 | `@baebae-creator/gurufollow` · projectId `6a6cc59f-fdb6-45d5-b4a4-ea6829cb5eaf` (`app.json` `extra.eas.projectId`) |
| APK | `.github/workflows/build-apk.yml` (arm64-v8a, Release 첨부) |

**처음부터 다시 세팅할 때**

1. **Supabase** 프로젝트를 만들고 `supabase/migrations/` 의 SQL(001·002)을 차례로 적용한다
   (`supabase db push` 또는 SQL 편집기에 붙여 실행).
   무료 플랜은 계정당 활성 프로젝트 2개까지라, 다른 무료 프로젝트를 pause 해 자리를 만든다.
2. 앱 빌드 환경에 `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` 를 넣는다
   (로컬은 `app/.env`). anon 키는 앱 번들에 들어가는 공개 키이고, 보호는 RLS·RPC 가 한다.
3. **Firebase(Android)** — Firebase 콘솔에서 앱 `com.baebae.gurufollow` 를 추가하고
   `google-services.json` 을 `app/` 에 둔 뒤, 서비스 계정 키(FCM V1)를 Expo 자격증명에 올린다:
   expo.dev → 프로젝트 → Settings → Credentials → `com.baebae.gurufollow` →
   "FCM V1 service account key" → Add (Firebase 프로젝트 설정 → 서비스 계정 → 새 비공개 키).
4. **iOS** 는 Apple 푸시 키(.p8)를 같은 Credentials 화면에서 올린다.
5. **워커 스케줄** — 15분마다 도는 두 가지 방법 중 하나.
   - **Supabase 안에서(현재 방식)**: `scripts/schedule_alerts.py` 가 Edge Secret 을 넣고
     `pg_cron` + `pg_net` 잡을 만든다. 함수는 `?key=<ALERTS_TRIGGER_SECRET>` 없이는 403.
   - **GitHub Actions**: `deploy/check-alerts.workflow.yml` 을 `.github/workflows/check-alerts.yml` 로
     복사해 커밋하고, 저장소 시크릿에 `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
     (필요 시) `EXPO_ACCESS_TOKEN`, `GURU_UA` 를 넣는다.
     (워크플로 파일은 GitHub App 에 `workflows` 권한이 있어야 푸시되므로, 이 파일은 `deploy/` 에
     템플릿으로 두었다.)
6. Expo Go 에서는 SDK 53+ 부터 원격 푸시가 제한된다. 실기기 확인은 development build 나
   `build-apk` 워크플로가 만든 APK 로 한다.

> Edge Function 은 `import.meta.main` 이 true 로 도는 런타임이라, 파일 끝의
> `if (import.meta.main)` 만 두면 `Deno.serve` 에 닿지 못해 요청이 150초 뒤 IDLE_TIMEOUT 으로 끊긴다.
> `if (import.meta.main && Deno.args.length > 0)` 로 두어 배포 시에는 항상 serve 하게 했다.

```bash
python3 scripts/check_alerts.py --dry-run                    # 발송 없이 확인
python3 scripts/check_alerts.py --dry-run --guru buffett --watch NVDA   # Supabase 없이 시험
python3 scripts/check_alerts.py                              # 실제 발송(환경변수 필요)
```

## 디자인

모던 다크 핀테크 톤(Fey · Kinfo · Stockcircle · Rafa 등 레퍼런스 7장). 토큰은 `app/src/theme.ts`에 모여 있습니다.

- 배경 `#0B0D12`, 카드 `#141720`~`#1A1E29`, 얇은 보더 `rgba(255,255,255,0.08)`
- 본문 `#F5F7FA`, 보조 `#8B93A7` / 상승·매수 `#22C55E`, 하락·매도 `#EF4444`, 포인트 `#F59E0B`
- 시스템 산세리프 + `tabular-nums` 숫자(명조체 550KB 폰트 번들은 제거)
- 둥근 카드(14~16px)·알약 뱃지(999px), 원형 구루 얼굴 아바타·섹터색 티커 배지
- 사이드 도넛 차트와 분기 자금 흐름 막대는 `react-native-svg`로 그립니다(`src/components/Charts.tsx`)
- 하단 아이콘 4탭(홈·랭킹·검색·설정), 웹/앱 모두 같은 화면
- 구루 초상은 21명 전원 **실사 사진**(`app/assets/gurus/*.jpg`, 256×256 로컬 에셋)으로 표시합니다.
  사진 출처·라이선스는 `scripts/photos/sources.json`에 정리했고, 사진이 없거나 로딩에 실패하면
  `Avatar`가 자동으로 머리글자 원형으로 대체합니다(오프라인에서도 깨지지 않음).

## 데이터 주의

- 13F는 분기말 스냅샷이라 최대 45일 늦습니다. 공매도·해외 직접투자·비상장 자산은 빠집니다.
- 짐 사이먼스의 13F는 메달리온 펀드가 아니라 르네상스의 다른 펀드 보유분입니다.
- 공개 연평균 수익률은 보도된 값으로 기간이 서로 다릅니다(각 구루 상세에 기간·기준 표기).
- 모든 화면에 `SEC 공시 데이터 기반 정보 제공이며 투자 권유가 아닙니다` 고지를 넣었습니다.
  유료 기능 출시 전에는 자본시장법상 유사투자자문업 해당 여부를 전문가에게 확인하세요.

## 저장소 구조

```
app/                 Expo + TypeScript 앱
  App.tsx            화면 전환·아이콘 탭바
  src/theme.ts       디자인 토큰(다크 팔레트·타이포·섹터 색)
  src/store.tsx      Pro·팔로우·검색 한도 상태(AsyncStorage)
  src/lib/pro.ts     인앱결제 연결 지점(모의 구현)
  src/lib/push.ts    푸시 토큰·권한·Supabase 구독 동기화
  src/components/    공통 UI, 아이콘, 차트, Pro 모달
  src/screens/       레이더·랭킹·구루·검색·종목·설정
  src/data/          gurus_13f.json · form4_gurus.json · koSymbols.json + 섹터/포맷 유틸 + guruPhotos.ts
  assets/gurus/      구루 21명 얼굴 사진 256×256
scripts/
  fetch_sec_13f.py   SEC EDGAR 13F/13D 수집·파싱
  fetch_sec_form4.py SEC EDGAR Form 4 내부자 공시 수집·파싱
  gen_ko_symbols.py  한글 사전 JSON → Edge Function TS 사본
  check_alerts.py    푸시 알림 워커(13F 매수·매도, 13D/G, 관심 종목 ±5%)
  shoot.py           웹 번들 스크린샷(디자인 QA)
  shoot_docs.py      README용 화면 스크린샷(docs/screens)
  shoot_search_guru.py  구루 검색 결과 화면 캡처
  photos/            구루 얼굴 사진 크롭 파이프라인(YuNet 얼굴 검출) + 출처 목록
supabase/
  migrations/001_push_alerts.sql      기기 구독·중복 발송 방지 테이블과 RPC
  migrations/002_alert_timing.sql     모닝 요약·방해금지 설정과 alert_queue 대기열
  functions/check-alerts/index.ts     같은 워커의 Deno(Edge Function) 구현
  functions/market-data/index.ts      시세·차트·검색·코인 트레저리 프록시(Yahoo·CoinGecko)
  functions/market-data/koSymbols.ts  한글 종목·코인 사전(자동 생성)
deploy/
  check-alerts.workflow.yml           15분 워커 GitHub Actions 템플릿(.github/workflows 로 복사)
```
