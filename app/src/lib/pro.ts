/**
 * 인앱결제(Pro 구독) 연동 지점.
 *
 * 지금은 스토어 빌드가 없는 MVP라 로컬 모의 구현으로 동작하고,
 * Pro 상태·무료 체험은 AsyncStorage 에 저장된다(앱 재시작해도 유지).
 *
 * 실제 출시 때 바꿔 넣을 곳은 아래 두 곳뿐이다.
 *  1) 이 파일의 `purchasePro` / `restorePro` 안에서 RevenueCat SDK 호출로 교체
 *     - `npm i react-native-purchases` 후 configure({ apiKey }) 를 App 시작 시 1회,
 *     - Purchases.getOfferings() → availablePackages 에서
 *       PLANS.monthly.id / PLANS.yearly.id / PLANS.lifetime.id 에 해당하는 패키지를 골라 purchasePackage().
 *  2) 스토어 콘솔에 상품 등록(2026-12-12 가격 확정):
 *     구독 그룹 'gurufollow_pro'
 *       · gf.pro.monthly   $4.99 / 월   (한국 스토어 ₩6,900 / 월)
 *       · gf.pro.yearly    $29.99 / 년   (한국 스토어 ₩39,000 / 년, 50% 할인 표기)
 *     평생 이용권(비소모성)
 *       · gf.pro.lifetime  $59.99 1회    (한국 스토어 ₩79,000)
 *
 * 화면은 이 모듈의 결과(성공/취소/실패)만 보고 동작하므로 UI는 그대로 쓸 수 있다.
 */
import { PLANS, type PlanId } from '../store';

export type PurchaseResult = 'purchased' | 'cancelled' | 'failed';

export interface Offer {
  plan: PlanId;
  productId: string;
  /** 달러 가격 */
  price: number;
  /** 원화 가격 */
  krw: number;
}

export const OFFERS: Offer[] = [
  { plan: 'monthly', productId: PLANS.monthly.id, price: PLANS.monthly.price, krw: PLANS.monthly.krw },
  { plan: 'yearly', productId: PLANS.yearly.id, price: PLANS.yearly.price, krw: PLANS.yearly.krw },
  { plan: 'lifetime', productId: PLANS.lifetime.id, price: PLANS.lifetime.price, krw: PLANS.lifetime.krw },
];

/** 로컬 테스트용 구매. 실제 결제는 일어나지 않는다. */
export async function purchasePro(plan: PlanId): Promise<PurchaseResult> {
  if (__DEV__) {
    await new Promise((r) => setTimeout(r, 350));
    if (!PLANS[plan]) return 'failed';
    return 'purchased';
  }
  // 출시 빌드에서는 실제 결제만 통과시킨다.
  return 'failed';
}

export async function restorePro(): Promise<boolean> {
  return false;
}
