#!/usr/bin/env python3
"""한글 종목·코인 사전(app/src/data/koSymbols.json)을 서버용 TS 사본으로 만든다.

  python3 scripts/gen_ko_symbols.py

원본 JSON 이 유일한 소스다. 코인을 추가할 때도 JSON 만 고치고 이 스크립트를 다시 돌린다.
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "app", "src", "data", "koSymbols.json")
DST = os.path.join(ROOT, "supabase", "functions", "market-data", "koSymbols.ts")

entries = json.load(open(SRC, encoding="utf-8"))
lines = [
    "// `app/src/data/koSymbols.json`에서 생성한 사본. 원본을 고치면 scripts/gen_ko_symbols.py 로 다시 만든다.",
    "export interface KoEntry { s: string; ko: string[]; en: string; type: string; sector: string }",
    "export const KO_ENTRIES: KoEntry[] = [",
]
for e in entries:
    lines.append("  " + json.dumps(e, ensure_ascii=False) + ",")
lines.append("];")
open(DST, "w", encoding="utf-8").write("\n".join(lines) + "\n")
print(f"{len(entries)} entries → {DST}")
