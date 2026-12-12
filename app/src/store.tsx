import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { tickerForCusip } from './data';
import { detectLang, type Lang } from './lib/i18n';
import {
  pushStateLabel,
  removeSubscription,
  syncSubscription,
  type PushState,
} from './lib/push';

export const FREE_FOLLOW_LIMIT = 1;
export const FREE_SEARCH_PER_DAY = 2;

/** 7일 무료 체험(로컬 상태). 실제 스토어 빌드에서는 인앱결제가 이 값을 대신한다. */
export const TRIAL_DAYS = 7;
const DAY_MS = 86_400_000;

/**
 * 가격 티어 (2026-12-12 확정).
 *  · 글로벌(영어): $4.99 / 월 · $29.99 / 년(50% OFF) · $59.99 평생
 *  · 한국어: ₩6,900 / 월 · ₩39,000 / 년 · ₩79,000 평생
 * `price` 는 달러, `krw` 는 원화 표기다. 상품 ID 는 스토어에 등록할 때 쓰는 값이다.
 */
export const PLANS = {
  monthly: { id: 'gf.pro.monthly', price: 4.99, krw: 6900, period: 'month' },
  yearly: { id: 'gf.pro.yearly', price: 29.99, krw: 39000, period: 'year' },
  lifetime: { id: 'gf.pro.lifetime', price: 59.99, krw: 79000, period: 'once' },
} as const;

export type PlanId = keyof typeof PLANS;

/** 연 구독을 월 단위로 나눈 값($2.50). */
export const YEARLY_PER_MONTH = Math.round((PLANS.yearly.price / 12) * 100) / 100;
/** 월 구독 12개월 대비 연 구독 할인율(50%). */
export const YEARLY_SAVE_PCT = Math.round((1 - PLANS.yearly.price / (PLANS.monthly.price * 12)) * 100);

/** 화면에 쓰는 가격 문자열. 언어에 따라 통화가 달라진다. */
export function planPriceLabel(plan: PlanId, lang: Lang): string {
  const p = PLANS[plan];
  if (lang === 'ko') {
    if (plan === 'monthly') return `₩${p.krw.toLocaleString('en-US')} / 월`;
    if (plan === 'yearly') return `₩${p.krw.toLocaleString('en-US')} / 년`;
    return `₩${p.krw.toLocaleString('en-US')} 1회`;
  }
  if (plan === 'monthly') return `$${p.price.toFixed(2)} / mo`;
  if (plan === 'yearly') return `$${p.price.toFixed(2)} / yr`;
  return `$${p.price.toFixed(2)} once`;
}

export type ProReason = 'follow' | 'search' | 'radar' | 'alerts' | 'intro' | 'general';

/** 설정 화면의 알림 토글. 서버(`push_subscriptions`)의 플래그와 1:1로 대응한다. */
export interface NotifSettings {
  /** 구루 신규 매수·비중 확대 */
  guruBuy: boolean;
  /** 구루 비중 축소·전량 매도 */
  guruSell: boolean;
  /** 관심 종목 ±5% 급등락 */
  priceMove: boolean;
  /** 13D/13G 대량지분 공시 */
  bulkFiling: boolean;
  /** 아침 8시(KST) 모닝 요약 1통 */
  morningDigest: boolean;
  /** 야간 방해금지 00:00~08:00(KST) */
  quietHours: boolean;
}

export type NotifKey = keyof NotifSettings;

/** 알림 시각 안내 문구(설정 화면·모닝 요약 설명에 같이 쓴다). */
export const QUIET_HOURS_LABEL = '00:00–08:00';
export const DIGEST_HOUR_LABEL = '08:00';

interface Persisted {
  pro: boolean;
  follows: string[];
  watch: string[];
  recent: string[];
  searchDate: string;
  searchCount: number;
  notif: NotifSettings;
  /** 첫 실행 때 알림 권한을 물어봤는지(한 번만 묻는다). */
  pushAsked: boolean;
  /** 언어. null 이면 기기 로케일을 따른다. */
  lang: Lang | null;
  /** 첫 실행 온보딩을 마쳤는지. */
  onboarded: boolean;
  /** 온보딩 직후 Pro 안내를 한 번 띄웠는지. */
  introPaywall: boolean;
  /** 7일 무료 체험 시작 시각(ISO). null 이면 미사용. */
  trialStart: string | null;
}

const DEFAULT: Persisted = {
  pro: false,
  follows: [],
  watch: [],
  recent: [],
  searchDate: '',
  searchCount: 0,
  notif: { guruBuy: true, guruSell: true, priceMove: true, bulkFiling: false, morningDigest: true, quietHours: true },
  pushAsked: false,
  lang: null,
  onboarded: false,
  introPaywall: false,
  trialStart: null,
};

const KEY = 'gurufollow.v1';
const today = () => new Date().toISOString().slice(0, 10);

/** 예전 버전(3종·4종 토글) 저장값을 새 6종으로 옮긴다. */
function migrateNotif(raw: unknown): NotifSettings {
  const n = (raw ?? {}) as Partial<NotifSettings> & { newFiling?: boolean; consensus?: boolean; watchStock?: boolean };
  return {
    guruBuy: n.guruBuy ?? n.newFiling ?? DEFAULT.notif.guruBuy,
    guruSell: n.guruSell ?? n.watchStock ?? DEFAULT.notif.guruSell,
    priceMove: n.priceMove ?? DEFAULT.notif.priceMove,
    bulkFiling: n.bulkFiling ?? n.consensus ?? DEFAULT.notif.bulkFiling,
    morningDigest: n.morningDigest ?? DEFAULT.notif.morningDigest,
    quietHours: n.quietHours ?? DEFAULT.notif.quietHours,
  };
}

/** 관심 종목은 이제 티커(심볼)로 저장한다. 예전 CUSIP 저장값은 티커로 옮긴다. */
const watchTickers = (watch: string[]) =>
  watch.map((w) => (/^[A-Z0-9]{9}$/.test(w) ? tickerForCusip(w) ?? w : w)).filter(Boolean);

const migrateWatch = (watch: string[]) => watchTickers(watch);

/** 체험 남은 날(0이면 종료). */
export function trialDaysLeft(start: string | null): number {
  if (!start) return 0;
  const end = new Date(start).getTime() + TRIAL_DAYS * DAY_MS;
  return Math.max(0, Math.ceil((end - Date.now()) / DAY_MS));
}

interface Store extends Persisted {
  ready: boolean;
  lang: Lang;
  setLang: (l: Lang) => void;
  pushState: PushState | null;
  pushLabel: string;
  enablePush: () => Promise<void>;
  followLimit: number;
  searchLimit: number;
  searchesLeft: number;
  proModal: ProReason | null;
  /** Pro 이거나 무료 체험 중이면 true — 화면 잠금은 전부 이 값을 본다. */
  proActive: boolean;
  trialLeft: number;
  setPro: (v: boolean) => void;
  startTrial: () => void;
  finishOnboarding: () => void;
  toggleFollow: (id: string) => 'followed' | 'unfollowed' | 'limit';
  isFollowing: (id: string) => boolean;
  /** 결과를 실제로 열 때만 무료 검색 1회를 센다. */
  consumeSearch: (q: string) => 'ok' | 'limit';
  removeRecent: (q: string) => void;
  /** 종목 키(티커). 13F 종목은 티커가 없을 때만 CUSIP. */
  toggleWatch: (key: string) => void;
  isWatched: (key: string) => boolean;
  setNotif: (k: keyof NotifSettings, v: boolean) => void;
  openPro: (reason?: ProReason) => void;
  closePro: () => void;
  resetAll: () => void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Persisted>(DEFAULT);
  const [ready, setReady] = useState(false);
  const [proModal, setProModal] = useState<ProReason | null>(null);
  const [pushState, setPushState] = useState<PushState | null>(null);
  const hydrated = useRef(false);
  /** 첫 실행 권한 팝업을 한 번만 띄우기 위한 가드(저장값과 별개로 이 세션에서 중복 방지). */
  const askedRef = useRef(false);

  useEffect(() => {
    (async () => {
      try {
        const s = await AsyncStorage.getItem(KEY);
        if (s) {
          const p = JSON.parse(s) as Partial<Persisted>;
          setState({ ...DEFAULT, ...p, notif: migrateNotif(p.notif), watch: migrateWatch(p.watch ?? []) });
        }
      } catch {
        // 저장소를 못 읽어도 앱은 기본값으로 동작한다.
      }
      hydrated.current = true;
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, [state]);

  const lang: Lang = state.lang ?? detectLang();
  const setLang = useCallback((l: Lang) => setState((s) => ({ ...s, lang: l })), []);

  const setPro = useCallback((v: boolean) => setState((s) => ({ ...s, pro: v })), []);

  const startTrial = useCallback(() => {
    setState((s) => ({ ...s, trialStart: s.trialStart ?? new Date().toISOString() }));
  }, []);

  const finishOnboarding = useCallback(() => {
    setState((s) => {
      if (s.onboarded) return s;
      // 온보딩을 마치면 Pro 안내를 한 번 띄운다(닫기 가능).
      if (!s.pro) setProModal('intro');
      return { ...s, onboarded: true, introPaywall: true };
    });
  }, []);

  // 팔로우·관심 종목·알림 설정이 바뀌면 서버 구독을 갱신한다(권한 팝업은 띄우지 않는다).
  const stateRef = useRef(state);
  stateRef.current = state;
  const trialLeft = trialDaysLeft(state.trialStart);
  const proActive = state.pro || trialLeft > 0;

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const t = setTimeout(async () => {
      const s = stateRef.current;
      const st = await syncSubscription({
        follows: s.follows,
        watchTickers: watchTickers(s.watch),
        alerts: s.notif,
        isPro: s.pro || trialDaysLeft(s.trialStart) > 0,
      });
      if (alive) setPushState(st);
    }, 900);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [ready, state.follows, state.watch, state.notif, state.pro, state.trialStart]);

  /** 사용자가 알림 토글을 켜는 순간: 권한 팝업 → 토큰 → 서버 동기화. */
  const enablePush = useCallback(async () => {
    const s = stateRef.current;
    const st = await syncSubscription(
      {
        follows: s.follows,
        watchTickers: watchTickers(s.watch),
        alerts: s.notif,
        isPro: s.pro || trialDaysLeft(s.trialStart) > 0,
      },
      true,
    );
    setPushState(st);
  }, []);

  /**
   * 첫 실행: 앱을 처음 열었을 때(홈이 뜨자마자) 바로 알림 권한을 묻고 기기를 등록한다.
   * 온보딩을 마친 뒤에 묻도록 `onboarded` 를 조건에 둔다(안내 화면 위에 권한 팝업이 겹치지 않게).
   */
  useEffect(() => {
    if (!ready || !state.onboarded || state.pushAsked || askedRef.current) return;
    setState((s) => ({ ...s, pushAsked: true }));
    // 첫 프레임이 그려진 뒤에 시스템 권한 팝업을 띄운다(앱이 빈 화면일 때 묻지 않게).
    askedRef.current = true;
    setTimeout(() => void enablePush(), 500);
  }, [ready, state.onboarded, state.pushAsked, enablePush]);

  const toggleFollow = useCallback(
    (id: string): 'followed' | 'unfollowed' | 'limit' => {
      if (state.follows.includes(id)) {
        setState((s) => ({ ...s, follows: s.follows.filter((f) => f !== id) }));
        return 'unfollowed';
      }
      if (!proActive && state.follows.length >= FREE_FOLLOW_LIMIT) {
        setProModal('follow');
        return 'limit';
      }
      setState((s) => ({ ...s, follows: [...s.follows, id] }));
      return 'followed';
    },
    [state.follows, proActive],
  );

  const consumeSearch = useCallback(
    (q: string): 'ok' | 'limit' => {
      const text = q.trim();
      const d = today();
      const used = state.searchDate === d ? state.searchCount : 0;
      if (!text) return 'ok';
      if (!proActive && used >= FREE_SEARCH_PER_DAY) {
        setProModal('search');
        return 'limit';
      }
      setState((s) => {
        const day = today();
        const count = s.searchDate === day ? s.searchCount : 0;
        const recent = [text, ...s.recent.filter((r) => r.toLowerCase() !== text.toLowerCase())].slice(0, 6);
        return { ...s, searchDate: day, searchCount: count + 1, recent };
      });
      return 'ok';
    },
    [proActive, state.searchDate, state.searchCount],
  );

  const removeRecent = useCallback(
    (q: string) => setState((s) => ({ ...s, recent: s.recent.filter((r) => r !== q) })),
    [],
  );

  const toggleWatch = useCallback(
    (key: string) =>
      setState((s) => ({
        ...s,
        watch: s.watch.includes(key) ? s.watch.filter((c) => c !== key) : [...s.watch, key],
      })),
    [],
  );

  const setNotif = useCallback(
    (k: keyof NotifSettings, v: boolean) => setState((s) => ({ ...s, notif: { ...s.notif, [k]: v } })),
    [],
  );

  const resetAll = useCallback(() => {
    // 권한은 OS 가 이미 기억하므로 '다시 묻기' 상태로 되돌리지 않는다.
    setState({ ...DEFAULT, pushAsked: true, onboarded: true, introPaywall: true, lang: stateRef.current.lang });
    void removeSubscription();
  }, []);

  const value = useMemo<Store>(() => {
    const d = today();
    const used = state.searchDate === d ? state.searchCount : 0;
    return {
      ...state,
      ready,
      lang,
      setLang,
      proModal,
      pushState,
      pushLabel: pushStateLabel(pushState),
      enablePush,
      followLimit: FREE_FOLLOW_LIMIT,
      searchLimit: FREE_SEARCH_PER_DAY,
      searchesLeft: proActive ? Infinity : Math.max(0, FREE_SEARCH_PER_DAY - used),
      proActive,
      trialLeft,
      setPro,
      startTrial,
      finishOnboarding,
      toggleFollow,
      isFollowing: (id: string) => state.follows.includes(id),
      consumeSearch,
      removeRecent,
      toggleWatch,
      isWatched: (c: string) => state.watch.includes(c),
      setNotif,
      openPro: (reason: ProReason = 'general') => setProModal(reason),
      closePro: () => setProModal(null),
      resetAll,
    };
  }, [
    state,
    ready,
    lang,
    setLang,
    proModal,
    pushState,
    enablePush,
    proActive,
    trialLeft,
    setPro,
    startTrial,
    finishOnboarding,
    toggleFollow,
    consumeSearch,
    removeRecent,
    toggleWatch,
    setNotif,
    resetAll,
  ]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error('StoreProvider 안에서만 useStore를 쓸 수 있습니다');
  return v;
}
