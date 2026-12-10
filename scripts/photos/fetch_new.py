#!/usr/bin/env python3
"""새 구루·내부자 18명의 실사 사진을 위키미디어/보도 사진에서 받아 256×256 아바타로 만든다.

  python3 scripts/photos/fetch_new.py

결과: app/assets/gurus/{id}.jpg  (기존 21명과 같은 규격)
원본은 scripts/photos/raw/ 에 남는다.
"""
import json
import math
import os
import urllib.parse
import urllib.request

import cv2
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
OUT = os.path.join(HERE, "..", "..", "app", "assets", "gurus")
os.makedirs(RAW, exist_ok=True)
UA = "GuruFollow photo pipeline (contact: qkdehdeld@gmail.com)"

TITLES = {
    "gates": "Bill Gates",
    "son": "Masayoshi Son",
    "thiel": "Peter Thiel",
    "nvidia": "Jensen Huang",
    "alphabet": "Sundar Pichai",
    "pif": "Yasir Al-Rumayyan",
    "nbim": "Nicolai Tangen",
    "ark": "Cathie Wood",
    "oaktree": "Howard Marks (investor)",
    "musk": "Elon Musk",
    "zuckerberg": "Mark Zuckerberg",
    "bezos": "Jeff Bezos",
    "cook": "Tim Cook",
    "nadella": "Satya Nadella",
    "ellison": "Larry Ellison",
    "saylor": "Michael Saylor",
}

DIRECT = {
    # 포브스 프로필(보도용, 416×416 정사각 크롭)
    "baron": "https://imageio.forbes.com/specials-images/imageserve/66f5b79951ade8daf235bb85/0x0.jpg?format=jpg&crop=1835,1836,x749,y83,safe&height=416&width=416&fit=bounds",
}


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def wiki_image(title: str) -> tuple[str, str] | None:
    api = (
        "https://en.wikipedia.org/w/api.php?action=query&format=json&prop=pageimages"
        f"&piprop=thumbnail|original&pithumbsize=1200&redirects=1&titles={urllib.parse.quote(title)}"
    )
    d = json.loads(get(api))
    p = list(d["query"]["pages"].values())[0]
    thumb = (p.get("thumbnail") or {}).get("source")
    original = (p.get("original") or {}).get("source")
    if not thumb:
        return None
    url = original or thumb
    return url.split("?utm_")[0], p.get("title", title)


def commons_image(file_title: str) -> str | None:
    api = (
        "https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo"
        f"&iiprop=url&iiurlwidth=1000&titles={urllib.parse.quote(file_title)}"
    )
    d = json.loads(get(api))
    p = list(d["query"]["pages"].values())[0]
    ii = (p.get("imageinfo") or [{}])[0]
    return ii.get("thumburl") or ii.get("url")


# YuNet 얼굴 검출 + 구도 미세 조정(기존 21명과 같은 규칙).
det = cv2.FaceDetectorYN.create(os.path.join(HERE, "yunet.onnx"), "", (320, 320), 0.55, 0.3, 5000)
TUNE = {
    "son": {"mult": 5.4, "dy": 0.03},
    "pif": {"mult": 5.4, "dy": 0.02},
    "zuckerberg": {"mult": 5.0, "dy": 0.03},
    "ellison": {"mult": 5.2, "dy": 0.02},
    "saylor": {"mult": 4.8, "dy": 0.02},
}
MANUAL_BOX = {}


def crop_one(gid: str, path: str) -> None:
    im = Image.open(path).convert("RGB")
    W, H = im.size
    # 큰 원본은 메모리 때문에 먼저 줄인다(얼굴 검출·크롭에는 1600px 이면 충분).
    if max(W, H) > 1600:
        sc0 = 1600 / max(W, H)
        im = im.resize((int(W * sc0), int(H * sc0)), Image.LANCZOS)
        W, H = im.size
    t = TUNE.get(gid, {})
    if gid in MANUAL_BOX:
        box = MANUAL_BOX[gid]
        im.crop(box).resize((256, 256), Image.LANCZOS).save(os.path.join(OUT, f"{gid}.jpg"), quality=85, optimize=True)
        print(f"{gid:12s} manual {box}")
        return
    arr = np.array(im)[:, :, ::-1].copy()
    sc = max(1.0, 700 / max(W, H))
    if sc != 1.0:
        arr = cv2.resize(arr, None, fx=sc, fy=sc, interpolation=cv2.INTER_CUBIC)
    det.setInputSize((arr.shape[1], arr.shape[0]))
    _, faces = det.detect(arr)
    if faces is not None and len(faces) > 0:
        f = max(faces, key=lambda x: x[2] * x[3])
        rex, rey = f[4] / sc, f[5] / sc
        lex, ley = f[6] / sc, f[7] / sc
        ipd = math.hypot(rex - lex, rey - ley)
        ex, ey = (rex + lex) / 2, (rey + ley) / 2
        side = ipd * t.get("mult", 5.2)
        cx = ex + t.get("dx", 0.0) * side
        cy = ey + 0.06 * side + t.get("dy", 0.0) * side
    else:
        side = min(W, H) * 0.7
        cx, cy = W / 2, H * 0.36
    half = side / 2
    left, top = cx - half, cy - half
    left = max(0, min(left, W - side))
    top = max(0, min(top, H - side))
    side = min(side, W - left, H - top)
    box = (int(left), int(top), int(left + side), int(top + side))
    im.crop(box).resize((256, 256), Image.LANCZOS).save(os.path.join(OUT, f"{gid}.jpg"), quality=85, optimize=True)
    print(f"{gid:12s} {box} of {(W, H)} face={'yes' if faces is not None and len(faces) else 'no'}")


def main() -> None:
    for gid, title in TITLES.items():
        dst = os.path.join(RAW, f"{gid}_src.jpg")
        if not os.path.exists(dst):
            found = wiki_image(title)
            if not found:
                print(gid, "NO IMAGE", title)
                continue
            url, real = found
            print(gid, "→", real, url[:90])
            open(dst, "wb").write(get(url))
        crop_one(gid, dst)

    for gid, url in DIRECT.items():
        dst = os.path.join(RAW, f"{gid}_src.jpg")
        if not os.path.exists(dst):
            print(gid, "→ direct", url[:80])
            open(dst, "wb").write(get(url))
        crop_one(gid, dst)

    # 국민연금공단 로고(기관은 얼굴 대신 공식 엠블럼)
    nps = os.path.join(RAW, "nps_src.png")
    if not os.path.exists(nps):
        url = commons_image("File:SK National Pension Service logo.svg")
        print("nps logo", url)
        open(nps, "wb").write(get(url))
    im = Image.open(nps).convert("RGBA")
    bg = Image.new("RGBA", im.size, (11, 13, 18, 255))
    bg.alpha_composite(im)
    bg.convert("RGB").resize((256, 256), Image.LANCZOS).save(os.path.join(OUT, "nps.jpg"), quality=88, optimize=True)
    print("nps          logo")


if __name__ == "__main__":
    main()
