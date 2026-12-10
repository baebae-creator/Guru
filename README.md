# 구루팔로우 (GuruFollow)

월가 구루들의 13F 공시를 모아 **누가 무엇을 사고 있는지** 보여 주는 Expo(React Native) 앱입니다.
데이터는 전부 미국 SEC EDGAR 원문에서 직접 받아 파싱합니다. 가짜 보유 종목은 넣지 않았습니다.

- 최신 데이터: **2026년 3분기 13F** (기준일 2026-09-30, 2026-11-12~11-17 접수)
- 13F 보유가 있는 펀드 **19곳**, 종목 **700개**, 동시 매수 레드이더 **150건**, 13D/13G **24건**

## 화면

| 홈(레이더) | 구루 랭킹 |
| --- | --- |
| ![홈](docs/screens/radar.png) | ![랭킹](docs/screens/ranking.png) |
| 구루 상세 | 종목 상세 |
| ![구루](docs/screens/guru.png) | ![종목](docs/screens/stock.png) |
| 종목 검색 | 설정·알림 |
| ![검색](docs/screens/search.png) | ![설정](docs/screens/settings.png) |
| Pro 안내 | 구루 보유 상위 |
| ![Pro](docs/screens/pro.png) | ![보유](docs/screens/guru_top.png) |
| 구루 검색 결과 | |
| ![구루 검색](docs/screens/search_guru.png) | |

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

## 데이터 파이프라인

```bash
python3 scripts/fetch_sec_13f.py          # SEC 13F 수집 → app/src/data/gurus_13f.json
python3 scripts/fetch_sec_13f.py --no-prices   # 가격 조회 없이 13F만(오프라인 확인용)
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

| | 무료 | Pro (월 4,900원 · 연 39,000원) |
| --- | --- | --- |
| 구루 팔로우 | 1명 (2명째에서 Pro 안내 모달) | 무제한 |
| 종목 검색 | 하루 2회 (3회째에서 Pro 안내 모달) | 무제한 |
| 동시 매수 레이더 | 상위만 | 전체 |
| 13F 변동 알림 | 새 공시만 | 전체 |
| 광고 배너 | 있음 | 없음 |

- Pro 상태·팔로우·검색 횟수·관심 종목은 `AsyncStorage`에 저장됩니다.
- 인앱결제 연결 지점은 `app/src/lib/pro.ts` 한 곳입니다. `purchasePro()` / `restorePro()`를
  RevenueCat(`react-native-purchases`) 호출로 바꾸고, 스토어에 `gf.pro.monthly` ·
  `gf.pro.yearly` 상품을 등록하면 화면은 그대로 동작합니다.
- 개발 빌드에서는 Pro 모달·설정의 "테스트용 전환"으로 결제 없이 Pro 상태를 확인할 수 있습니다.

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
  src/components/    공통 UI, 아이콘, 차트, Pro 모달
  src/screens/       레이더·랭킹·구루·검색·종목·설정
  src/data/          gurus_13f.json + 섹터 분류/조회·포맷 유틸 + guruPhotos.ts(얼굴 사진 매핑)
  assets/gurus/      구루 21명 얼굴 사진 256×256
scripts/
  fetch_sec_13f.py   SEC EDGAR 13F/13D 수집·파싱
  shoot.py           웹 번들 스크린샷(디자인 QA)
  shoot_docs.py      README용 화면 스크린샷(docs/screens)
  shoot_search_guru.py  구루 검색 결과 화면 캡처
  photos/            구루 얼굴 사진 크롭 파이프라인(YuNet 얼굴 검출) + 출처 목록
```
