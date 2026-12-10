import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export const FREE_FOLLOW_LIMIT = 1;
export const FREE_SEARCH_PER_DAY = 2;

export const PLANS = {
  monthly: { id: 'gf.pro.monthly', price: 4900, label: '월 4,900원' },
  yearly: { id: 'gf.pro.yearly', price: 39000, label: '연 39,000원' },
} as const;

export type ProReason = 'follow' | 'search' | 'radar' | 'alerts' | 'general';

export interface NotifSettings {
  newFiling: boolean;
  consensus: boolean;
  watchStock: boolean;
}

interface Persisted {
  pro: boolean;
  follows: string[];
  watch: string[];
  recent: string[];
  searchDate: string;
  searchCount: number;
  notif: NotifSettings;
}

const DEFAULT: Persisted = {
  pro: false,
  follows: [],
  watch: [],
  recent: [],
  searchDate: '',
  searchCount: 0,
  notif: { newFiling: true, consensus: true, watchStock: false },
};

const KEY = 'gurufollow.v1';
const today = () => new Date().toISOString().slice(0, 10);

interface Store extends Persisted {
  ready: boolean;
  followLimit: number;
  searchLimit: number;
  searchesLeft: number;
  proModal: ProReason | null;
  setPro: (v: boolean) => void;
  toggleFollow: (id: string) => 'followed' | 'unfollowed' | 'limit';
  isFollowing: (id: string) => boolean;
  submitSearch: (q: string) => 'ok' | 'limit';
  removeRecent: (q: string) => void;
  toggleWatch: (cusip: string) => void;
  isWatched: (cusip: string) => boolean;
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
  const hydrated = useRef(false);

  useEffect(() => {
    (async () => {
      try {
        const s = await AsyncStorage.getItem(KEY);
        if (s) {
          const p = JSON.parse(s) as Partial<Persisted>;
          setState({ ...DEFAULT, ...p, notif: { ...DEFAULT.notif, ...(p.notif ?? {}) } });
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

  const setPro = useCallback((v: boolean) => setState((s) => ({ ...s, pro: v })), []);

  const toggleFollow = useCallback(
    (id: string): 'followed' | 'unfollowed' | 'limit' => {
      if (state.follows.includes(id)) {
        setState((s) => ({ ...s, follows: s.follows.filter((f) => f !== id) }));
        return 'unfollowed';
      }
      if (!state.pro && state.follows.length >= FREE_FOLLOW_LIMIT) {
        setProModal('follow');
        return 'limit';
      }
      setState((s) => ({ ...s, follows: [...s.follows, id] }));
      return 'followed';
    },
    [state.follows, state.pro],
  );

  const submitSearch = useCallback(
    (q: string): 'ok' | 'limit' => {
      const text = q.trim();
      const d = today();
      const used = state.searchDate === d ? state.searchCount : 0;
      if (!state.pro && used >= FREE_SEARCH_PER_DAY) {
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
    [state.pro, state.searchDate, state.searchCount],
  );

  const removeRecent = useCallback(
    (q: string) => setState((s) => ({ ...s, recent: s.recent.filter((r) => r !== q) })),
    [],
  );

  const toggleWatch = useCallback(
    (cusip: string) =>
      setState((s) => ({
        ...s,
        watch: s.watch.includes(cusip) ? s.watch.filter((c) => c !== cusip) : [...s.watch, cusip],
      })),
    [],
  );

  const setNotif = useCallback(
    (k: keyof NotifSettings, v: boolean) => setState((s) => ({ ...s, notif: { ...s.notif, [k]: v } })),
    [],
  );

  const resetAll = useCallback(() => setState({ ...DEFAULT }), []);

  const value = useMemo<Store>(() => {
    const d = today();
    const used = state.searchDate === d ? state.searchCount : 0;
    return {
      ...state,
      ready,
      proModal,
      followLimit: FREE_FOLLOW_LIMIT,
      searchLimit: FREE_SEARCH_PER_DAY,
      searchesLeft: state.pro ? Infinity : Math.max(0, FREE_SEARCH_PER_DAY - used),
      setPro,
      toggleFollow,
      isFollowing: (id: string) => state.follows.includes(id),
      submitSearch,
      removeRecent,
      toggleWatch,
      isWatched: (c: string) => state.watch.includes(c),
      setNotif,
      openPro: (reason: ProReason = 'general') => setProModal(reason),
      closePro: () => setProModal(null),
      resetAll,
    };
  }, [state, ready, proModal, setPro, toggleFollow, submitSearch, removeRecent, toggleWatch, setNotif, resetAll]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error('StoreProvider 안에서만 useStore를 쓸 수 있습니다');
  return v;
}
