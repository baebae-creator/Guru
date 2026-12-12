import { requireOptionalNativeModule } from 'expo-modules-core';

/**
 * 구루픽 화면 안전여백 측정 모듈 (안드로이드).
 *
 * 읽기 전용이다 — 지금 창의 시스템 바(rootWindowInsets) 높이만 읽고, 어떤 권한도 요구하지 않는다.
 * 웹·iOS 에서는 null 이 되고, `src/lib/insets.ts` 가 라이브러리 값으로 대체한다.
 */
export default requireOptionalNativeModule('GuruInsets');
