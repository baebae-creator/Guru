/**
 * 인앱결제(Pro 구독) 연동 지점.
 *
 * 지금은 스토어 빌드가 없는 MVP라 로컬 모의 구현(devPurchase)으로 동작하고,
 * Pro 상태는 AsyncStorage 에 저장된다(앱 재시작해도 유지).
 *
 * 실제 출시 때 바꿔 넣을 곳은 아래 두 곳뿐이다.
 *  1) 이 파일의 `purchasePro` / `restorePro` 안에서 RevenueCat SDK 호출로 교체
 *     - `npm i react-native-purchases` 후 configure({ apiKey }) 를 App 시작 시 1회,
 *     - Purchases.getOfferings() → offering.availablePackages 에서
 *       PLANS.monthly.id / PLANS.yearly.id 에 해당하는 패키지를 골라 purchasePackage().
 *  2) 스토어 콘솔에 상품 등록: 구독 그룹 'gurufollow_pro' 아래
 *     gf.pro.monthly (월 2,900원) / gf.pro.yearly (연 24,000원).
 *
 * 화면은 이 모듈의 결과(성공/취소/실패)만 보고 동작하므로 UI는 그대로 쓸 수 있다.
 */
import { PLANS, YEARLY_PER_MONTH } from '../store';

export type PurchaseResult = 'purchased' | 'cancelled' | 'failed';
export type PlanId = keyof typeof PLANS;

export interface Offer {
  plan: PlanId;
  productId: string;
  price: number;
  label: string;
  perks: string[];
}

export const OFFERS: Offer[] = [
  {
    plan: 'monthly',
    productId: PLANS.monthly.id,
    price: PLANS.monthly.price,
    label: PLANS.monthly.label,
    perks: ['무제한 팔로우', '종목 검색 무제한', '동시 매수 레이더 전체', '구루 매수·매도·급등락 푸시', '광고 제거'],
  },
  {
    plan: 'yearly',
    productId: PLANS.yearly.id,
    price: PLANS.yearly.price,
    label: PLANS.yearly.label,
    perks: [`월 ${YEARLY_PER_MONTH.toLocaleString('en-US')}원꼴`, '모든 Pro 기능'],
  },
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
