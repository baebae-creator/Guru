#!/usr/bin/env python3
"""QA 스크린샷용 응답 스냅샷.

Playwright 를 띄운 프로세스에서는 이 샌드박스의 HTTPS 요청이 막히는 경우가 있어,
네트워크 호출은 이 스크립트(별도 프로세스)에서 먼저 받아 `scripts/qa-fixtures.json` 에 저장한다.
`scripts/qa_proxy.py` 는 그 파일을 그대로 돌려준다.

  python3 scripts/qa_snapshot.py
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import qa_proxy  # noqa: E402

QUERIES = [
    'action=forecast&symbol=NVDA',
    'action=chart&symbol=NVDA&range=1mo&interval=1d',
    'action=chart&symbol=NVDA&range=3mo&interval=1d',
    'action=quotes&symbols=BTC-USD,ETH-USD,SOL-USD,XRP-USD,DOGE-USD',
    'action=search&q=NVDA',
    'action=quotes&symbols=NVDA,AAPL,MSTR,TSLA,BTC-USD,ETH-USD',
    'action=chart&symbol=NVDA&range=1d&interval=5m',
]

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'qa-fixtures.json')


def main() -> int:
    fixtures = {}
    for q in QUERIES:
        try:
            fixtures[qa_proxy.canon(q)] = qa_proxy.resolve(q)
            print('ok  ', q[:78])
        except Exception as e:  # noqa: BLE001
            print('fail', q[:78], e)
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(fixtures, f, ensure_ascii=False)
    print(f'{len(fixtures)}/{len(QUERIES)} → {OUT}')
    return 0 if fixtures else 1


if __name__ == '__main__':
    raise SystemExit(main())
