/**
 * 푸시 알림 연결 지점.
 *
 * 하는 일
 *  1) 이 기기의 Expo Push 토큰을 발급받고(권한 요청 포함),
 *  2) 팔로우 구루·관심 종목·알림 설정을 Supabase `push_subscriptions` 에 동기화한다.
 *  3) 서버(워커)가 새 13F/13D/13G 공시와 관심 종목 ±5% 급등락을 감지해 Expo Push 로 보낸다.
 *     · ±5% 급등락·13D/13G 는 감지 즉시 발송
 *     · 구루 매수·매도 공시는 밤(00:00~08:00 KST)에 뜨면 아침 8시 모닝 요약 한 통으로 묶는다.
 *
 * 백엔드가 아직 없어도 앱은 그대로 동작한다.
 *  - `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` 가 없으면 동기화를 건너뛰고
 *    설정값은 기기(AsyncStorage)에만 남긴다. 화면에는 "이 기기에만 저장됨"으로 표시된다.
 *  - 웹 빌드에서는 푸시 토큰을 받지 않는다(웹 푸시 미지원). 설정 토글은 로컬 상태로만 저장된다.
 *
 * 실기기 푸시를 켜는 순서는 README 의 "푸시 알림 켜기" 절을 참고.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export interface AlertFlags {
  /** ① 구루 신규 매수·비중 확대 */
  guruBuy: boolean;
  /** ② 구루 비중 축소·전량 매도 */
  guruSell: boolean;
  /** ③ 관심 종목 ±5% 급등락 */
  priceMove: boolean;
  /** ④ 13D/13G 대량지분 공시 */
  bulkFiling: boolean;
  /** ⑤ 아침 8시(KST) 모닝 요약 1통 */
  morningDigest: boolean;
  /** ⑥ 야간 방해금지 00:00~08:00(KST) — 밤사이 일반 공시는 모닝 요약으로 */
  quietHours: boolean;
}

export interface PushSubscription {
  follows: string[];
  watchTickers: string[];
  alerts: AlertFlags;
  isPro: boolean;
}

export type PushState =
  | { kind: 'unsupported' }
  | { kind: 'local'; reason: 'no-backend' | 'no-token' | 'denied' }
  | { kind: 'synced'; at: string }
  | { kind: 'error'; message: string };

const DEVICE_KEY = 'gurufollow.push.device';
const TOKEN_KEY = 'gurufollow.push.token';

const SUPABASE_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '');
const SUPABASE_ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

/** 백엔드(동기화)가 설정돼 있는지. 화면 안내 문구에 쓴다. */
export const pushBackendConfigured = () => SUPABASE_URL.length > 0 && SUPABASE_ANON.length > 0;

/** 푸시 토큰을 받을 수 있는 환경인지(웹 아님 + 실제 기기). */
export function pushSupported(): boolean {
  return Platform.OS !== 'web' && Device.isDevice;
}

let tokenCache: string | null = null;
/** 동시에 여러 번 불려도 토큰 요청은 한 번만 나가게 한다(첫 실행 권한 팝업 + 구독 동기화가 겹칠 때). */
let tokenInFlight: Promise<string | null> | null = null;

/** 기기 식별자. 계정이 없는 앱이라 기기마다 만든 임의 ID를 쓴다. */
export async function getDeviceId(): Promise<string> {
  const saved = await AsyncStorage.getItem(DEVICE_KEY);
  if (saved) return saved;
  const id =
    Platform.OS === 'web' && typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `dev_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  await AsyncStorage.setItem(DEVICE_KEY, id);
  return id;
}

/** 알림 표시 방식(앱이 열려 있을 때도 배너로 보여 준다). App 시작 시 한 번 호출. */
export function configurePush() {
  if (Platform.OS === 'web') return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // 푸시 모듈이 없는 환경(웹·Expo Go 일부)에서는 그냥 넘어간다.
  }
}

/**
 * Expo Push 토큰을 받아 둔다. 실패해도 앱은 계속 동작하며 null 을 돌려준다.
 * `interactive` 가 true 일 때만 권한 팝업을 띄운다(사용자가 토글을 켜는 순간).
 */
export async function ensurePushToken(interactive = false): Promise<string | null> {
  if (tokenCache) return tokenCache;
  const saved = await AsyncStorage.getItem(TOKEN_KEY);
  if (saved) {
    tokenCache = saved;
    return saved;
  }
  if (!pushSupported()) return null;
  if (tokenInFlight) return tokenInFlight;
  tokenInFlight = requestToken(interactive).finally(() => {
    tokenInFlight = null;
  });
  return tokenInFlight;
}

async function requestToken(interactive: boolean): Promise<string | null> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('alerts', {
        name: '구루 매매·급등락 알림',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 120, 200],
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      });
    }

    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && interactive) {
      ({ status } = await Notifications.requestPermissionsAsync());
    }
    if (status !== 'granted') return null;

    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ??
      Constants.easConfig?.projectId ??
      undefined;

    // projectId 가 없으면(EAS 미연결) 토큰 발급이 실패한다 — 로컬 알림만 쓸 수 있는 상태.
    const token = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    const value = token?.data ?? null;
    if (value) {
      tokenCache = value;
      await AsyncStorage.setItem(TOKEN_KEY, value);
    }
    return value;
  } catch {
    return null;
  }
}

/** 이미 허용된 상태인지(권한 팝업 없이 확인만). 설정 화면 표시용. */
export async function permissionGranted(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

/**
 * 구독 상태를 서버에 올린다(upsert). 백엔드가 없거나 토큰이 없으면 'local'.
 * 네트워크/서버 오류는 던지지 않고 상태로 돌려준다 — 설정 토글은 항상 저장된다.
 */
export async function syncSubscription(sub: PushSubscription, interactive = false): Promise<PushState> {
  if (Platform.OS === 'web') return { kind: 'unsupported' };
  if (!pushBackendConfigured()) return { kind: 'local', reason: 'no-backend' };

  const token = await ensurePushToken(interactive);
  if (!token) {
    const granted = await permissionGranted();
    return { kind: 'local', reason: granted ? 'no-token' : 'denied' };
  }

  try {
    const deviceId = await getDeviceId();
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/gf_sync_subscription`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON,
        Authorization: `Bearer ${SUPABASE_ANON}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_device_id: deviceId,
        p_token: token,
        p_platform: Platform.OS,
        p_follows: sub.follows,
        p_watch: sub.watchTickers,
        p_guru_buy: sub.alerts.guruBuy,
        p_guru_sell: sub.alerts.guruSell,
        p_price_move: sub.alerts.priceMove,
        p_bulk_filing: sub.alerts.bulkFiling,
        p_is_pro: sub.isPro,
        p_morning_digest: sub.alerts.morningDigest,
        p_quiet_hours: sub.alerts.quietHours,
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { kind: 'error', message: `${res.status} ${text.slice(0, 120)}`.trim() };
    }
    return { kind: 'synced', at: new Date().toISOString() };
  } catch (e) {
    return { kind: 'error', message: e instanceof Error ? e.message : String(e) };
  }
}

/** 기기에서 구독을 지운다(설정 초기화·알림 전부 끔). 실패해도 조용히 넘어간다. */
export async function removeSubscription(): Promise<void> {
  if (Platform.OS === 'web' || !pushBackendConfigured()) return;
  try {
    const deviceId = await getDeviceId();
    await fetch(`${SUPABASE_URL}/rest/v1/rpc/gf_delete_subscription`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON,
        Authorization: `Bearer ${SUPABASE_ANON}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_device_id: deviceId }),
    });
  } catch {
    // 서버가 없어도 기기 설정은 이미 지워졌다.
  }
}

const PUSH_LABEL: Record<'ko' | 'en', Record<string, string>> = {
  ko: {
    checking: '확인 중…',
    synced: '이 기기 푸시 등록됨',
    unsupported: '웹에서는 푸시를 받지 않습니다',
    denied: '알림 권한이 꺼져 있습니다 (폰 설정 > 알림)',
    noToken: '푸시 토큰을 받지 못했습니다 (EAS 연결 필요)',
    local: '이 기기에만 저장됨 (서버 미연결)',
    error: '서버 동기화 실패',
  },
  en: {
    checking: 'Checking…',
    synced: 'Push registered for this device',
    unsupported: 'Web builds do not receive push',
    denied: 'Notifications are off (phone Settings > Notifications)',
    noToken: 'No push token yet (EAS project needed)',
    local: 'Saved on this device only (no server)',
    error: 'Server sync failed',
  },
};

/** 설정 화면의 푸시 상태 문구. 언어에 맞춰 돌려준다. */
export function pushStateLabel(state: PushState | null, lang: 'ko' | 'en' = 'ko'): string {
  const d = PUSH_LABEL[lang] ?? PUSH_LABEL.ko;
  if (!state) return d.checking;
  switch (state.kind) {
    case 'synced':
      return d.synced;
    case 'unsupported':
      return d.unsupported;
    case 'local':
      if (state.reason === 'denied') return d.denied;
      if (state.reason === 'no-token') return d.noToken;
      return d.local;
    case 'error':
      return d.error;
  }
}
