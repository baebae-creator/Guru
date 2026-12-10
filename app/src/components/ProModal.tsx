import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, S, T } from '../theme';
import { OFFERS, purchasePro, type PlanId } from '../lib/pro';
import { PLANS, YEARLY_SAVE_PCT, useStore } from '../store';
import { Btn, Pill } from './UI';
import { Icon } from './Icon';

const HEADLINE: Record<string, { kicker: string; title: string; body: string }> = {
  follow: {
    kicker: '무료 팔로우 1명',
    title: '두 번째 구루부터는 Pro가 필요합니다',
    body: '무료 버전에서는 구루 한 명만 팔로우할 수 있습니다. Pro는 인원 제한 없이 팔로우합니다.',
  },
  search: {
    kicker: '무료 검색 하루 2회',
    title: '오늘 검색 2회를 다 썼습니다',
    body: 'Pro는 종목 검색을 하루 횟수 제한 없이 쓸 수 있습니다.',
  },
  radar: {
    kicker: '레이더 전체 열람',
    title: '동시 매수 레이더 전체는 Pro입니다',
    body: '무료 버전은 상위 구루 동시 매수 상위 종목만 보여 드립니다.',
  },
  alerts: {
    kicker: '13F 변동 · 급등락 알림',
    title: '알림은 Pro 기능입니다',
    body: '구루가 사거나 팔 때, 관심 종목이 5% 넘게 오르내릴 때, 대량지분 공시가 나올 때 바로 알려 드립니다.',
  },
  general: {
    kicker: '구루팔로우 Pro',
    title: '구루의 매매를 놓치지 않게',
    body: '무제한 팔로우, 무제한 검색, 레이더 전체, 매수·매도·급등락 푸시, 광고 제거.',
  },
};

export function ProModal() {
  const { proModal, closePro, setPro, pro } = useStore();
  const insets = useSafeAreaInsets();
  const [plan, setPlan] = useState<PlanId>('yearly');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const open = proModal != null;
  const head = HEADLINE[proModal ?? 'general'] ?? HEADLINE.general;

  const buy = async () => {
    setBusy(true);
    setErr(null);
    const r = await purchasePro(plan);
    setBusy(false);
    if (r === 'purchased') {
      setPro(true);
      closePro();
    } else if (r === 'failed') {
      setErr('결제가 완료되지 않았습니다. 스토어 빌드에서는 실제 인앱결제로 연결됩니다.');
    }
  };

  return (
    <Modal transparent visible={open} animationType="fade" onRequestClose={closePro}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: 18 + (Platform.OS === 'web' ? 0 : insets.bottom) }]} nativeID="gf-pro-sheet">
          <View style={styles.grabber} />
          <View style={styles.head}>
            <Pill label={head.kicker} tone="amber" />
            <Text style={[T.h1, { marginTop: 12 }]}>{head.title}</Text>
            <Text style={[T.bodySm, { marginTop: 8, lineHeight: 20 }]}>{head.body}</Text>
          </View>

          <View style={{ paddingHorizontal: S.screenX, gap: 8 }}>
            {OFFERS.map((o) => {
              const on = o.plan === plan;
              return (
                <Pressable
                  key={o.plan}
                  onPress={() => setPlan(o.plan)}
                  focusable={false}
                  accessibilityLabel={o.plan === 'monthly' ? '월 구독 선택' : '연 구독 선택'}
                  style={[
                    styles.plan,
                    { borderColor: on ? C.amber : C.border, backgroundColor: on ? C.amberBg : C.surfaceAlt },
                  ]}
                >
                  <View style={[styles.radio, on && { borderColor: C.amber }]}>
                    {on ? <View style={styles.radioDot} /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontSize: 15, fontWeight: '700', color: C.text }}>
                        {o.plan === 'monthly' ? '월 구독' : '연 구독'}
                      </Text>
                      {o.plan === 'yearly' ? <Pill label={`${YEARLY_SAVE_PCT}% 할인`} tone="green" /> : null}
                    </View>
                    <Text style={[T.meta, { marginTop: 4, fontSize: 11.5 }]} numberOfLines={1}>
                      {o.perks.slice(0, 2).join(' · ')}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] }}>{o.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={{ paddingHorizontal: S.screenX, paddingTop: 14, gap: 8 }}>
            <Btn
              label={busy ? '결제 중…' : `${PLANS[plan].label}으로 구독`}
              variant="amber"
              onPress={buy}
              disabled={busy}
              icon="trendUp"
            />
            <Btn label="닫기" variant="quiet" onPress={closePro} />
          </View>
          {err ? <Text style={{ fontSize: 11.5, color: C.redBright, paddingHorizontal: S.screenX, paddingTop: 8 }}>{err}</Text> : null}
          {__DEV__ && !pro ? (
            <Pressable
              onPress={() => {
                setPro(true);
                closePro();
              }}
              style={{ padding: 12, alignItems: 'center' }}
              accessibilityLabel="테스트용 Pro 전환"
            >
              <Text style={{ fontSize: 11, color: C.textFaint }}>테스트용: 결제 없이 이 기기만 Pro로 전환</Text>
            </Pressable>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingTop: 4 }}>
            <Icon name="lock" size={11} color={C.textFaint} />
            <Text style={{ fontSize: 10, color: C.textFaint }}>스토어 계정에 청구 · 해지 전까지 자동 갱신</Text>
          </View>
          <Text style={styles.fine}>정보 제공 서비스로 투자 권유가 아닙니다.</Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: C.scrim,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: C.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: C.border,
    paddingBottom: 18,
  },
  grabber: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.surfaceHi,
    alignSelf: 'center',
    marginTop: 10,
  },
  head: { paddingHorizontal: S.screenX, paddingTop: 14, paddingBottom: 18 },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: S.radiusSm,
    paddingHorizontal: 14,
    paddingVertical: 13,
    outlineWidth: 0,
  } as object,
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: C.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: C.amber },
  fine: {
    fontSize: 10,
    lineHeight: 14,
    color: C.textFaint,
    textAlign: 'center',
    paddingTop: 6,
  },
});
