import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { C, F, S, T } from '../theme';
import { OFFERS, purchasePro, type PlanId } from '../lib/pro';
import { useStore } from '../store';
import { Btn, Rule } from './UI';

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
    kicker: '13F 변동 알림',
    title: '알림은 Pro 기능입니다',
    body: '팔로우한 구루의 새 13F, 관심 종목의 구루 매매를 알려 드립니다.',
  },
  general: {
    kicker: '구루팔로우 Pro',
    title: '구루의 매매를 놓치지 않게',
    body: '무제한 팔로우, 무제한 검색, 레이더 전체, 변동 알림, 광고 제거.',
  },
};

export function ProModal() {
  const { proModal, closePro, setPro, pro } = useStore();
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
        <View style={styles.sheet}>
          <View style={styles.head}>
            <Text style={T.micro}>{head.kicker}</Text>
            <Text style={[T.h1, { marginTop: 8 }]}>{head.title}</Text>
            <Text style={[T.bodySm, { marginTop: 8 }]}>{head.body}</Text>
          </View>
          <Rule />
          {OFFERS.map((o, i) => {
            const on = o.plan === plan;
            return (
              <React.Fragment key={o.plan}>
                <Pressable onPress={() => setPlan(o.plan)} style={styles.plan} focusable={false}>
                  <View style={[styles.radio, on && { borderColor: C.navy }]}>
                    {on ? <View style={styles.radioDot} /> : null}
                  </View>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <Text style={{ fontFamily: F.serifBold, fontSize: 16, color: C.ink }}>
                        {o.plan === 'monthly' ? '월 구독' : '연 구독'}
                      </Text>
                      <Text style={[T.numSm, { fontSize: 15 }]}>{o.label}</Text>
                    </View>
                    <Text style={[T.meta, { marginTop: 4 }]}>{o.perks.join(' · ')}</Text>
                  </View>
                </Pressable>
                {i < OFFERS.length - 1 ? <Rule /> : null}
              </React.Fragment>
            );
          })}
          <Rule />
          <View style={styles.actions}>
            <Btn
              label={busy ? '결제 중…' : `${plan === 'yearly' ? '연 39,000원' : '월 4,900원'}으로 구독`}
              variant="solid"
              onPress={buy}
              disabled={busy}
              style={{ flex: 1 }}
            />
            <Btn label="닫기" variant="quiet" onPress={closePro} />
          </View>
          {err ? <Text style={[T.meta, { color: C.down, paddingHorizontal: 20 }]}>{err}</Text> : null}
          {__DEV__ && !pro ? (
            <Pressable
              onPress={() => {
                setPro(true);
                closePro();
              }}
              style={{ padding: 14, alignItems: 'center' }}
            >
              <Text style={{ fontSize: 11, color: C.inkFaint }}>테스트용: 결제 없이 이 기기만 Pro로 전환</Text>
            </Pressable>
          ) : null}
          <Text style={styles.fine}>
            구독은 스토어 계정에 청구되며, 해지 전까지 자동 갱신됩니다. 정보 제공 서비스로 투자 권유가 아닙니다.
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17,19,23,0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: C.paper,
    borderTopWidth: 1,
    borderColor: C.ruleStrong,
    paddingBottom: 8,
  },
  head: { paddingHorizontal: S.screenX, paddingTop: 22, paddingBottom: 18 },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: S.screenX,
    paddingVertical: 14,
    outlineWidth: 0,
  } as object,
  radio: {
    width: 15,
    height: 15,
    borderWidth: 1,
    borderColor: C.ruleStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 7, height: 7, backgroundColor: C.navy },
  actions: { flexDirection: 'row', gap: 8, paddingHorizontal: S.screenX, paddingTop: 14 },
  fine: {
    fontSize: 10,
    lineHeight: 14,
    color: C.inkFaint,
    paddingHorizontal: S.screenX,
    paddingTop: 12,
    paddingBottom: 10,
  },
});
