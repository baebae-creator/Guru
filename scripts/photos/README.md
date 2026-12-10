# 구루 얼굴 사진 파이프라인

`app/assets/gurus/{guru_id}.jpg` — 구루 21명의 실사 얼굴 사진(256×256, 장당 10~20KB, 합계 약 280KB).
출처와 라이선스는 `sources.json`에 정리되어 있다.

## 만드는 법

1. `sources.json`의 `downloadedAs` 이름으로 원본을 내려받아 `scripts/photos/raw/`에 둔다.
2. `crop_final.py`를 실행한다.

```bash
cd gurufollow/scripts/photos
curl -L -o yunet.onnx \
  https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx
python3 crop_final.py        # → ../../app/assets/gurus/*.jpg
```

`crop_final.py`는 OpenCV YuNet으로 얼굴을 찾고, **눈 사이 거리(IPD)의 배수**로 크롭 크기를 정해
인물마다 얼굴 크기가 제각각이 되지 않게 맞춘다(기본 5.2×IPD, 얼굴이 화면을 꽉 채운 원본은 `TUNE`에서 조정).
원본 저장소에는 원본 사진을 커밋하지 않는다 — 보도용 사진을 다시 배포하지 않기 위해서다.

## 앱에서 쓰는 법

```tsx
<Avatar name={g.nameEn} guruId={g.id} size={42} />
```

`src/data/guruPhotos.ts`가 `guruId → require(...)` 매핑을 들고 있고, `Avatar`는
사진이 없거나 로딩에 실패하면 기존 머리글자 원형으로 자동 대체한다(오프라인에서도 항상 뜬다).
