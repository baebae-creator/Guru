import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Btn, Card, Disclaimer, IconButton, Pill, SectionTitle } from '../components/UI';
import { Icon } from '../components/Icon';
import { data, latestLabel } from '../data';
import { OFFERS } from '../lib/pro';
import {
  DIGEST_HOUR_LABEL,
  QUIET_HOURS_LABEL,
  YEARLY_SAVE_PCT,
  useStore,
  type NotifKey,
} from '../store';
import type { Route } from '../nav';

export function SettingsScreen({ go }: { go: (r: Route) => void }) {
  const { pro, setPro, notif, setNotif, openPro, follows, resetAll, pushLabel, pushState, enablePush } = useStore();

  // 무료 버전은 '구루 신규 매수' 알림만 받는다. 나머지 셋은 Pro 안내로 이동.
  const FREE_ALERT: NotifKey = 'guruBuy';
  const alarm = (k: NotifKey) => {
    if (!pro && k !== FREE_ALERT) {
      openPro('alerts');
      return;
    }
    const next = !notif[k];
    setNotif(k, next);
    // 켜는 순간에만 권한 팝업을 띄운다(사용자 손짓이 있을 때).
    if (next) void enablePush();
  };
  const rowOn = (k: NotifKey) => (pro || k === FREE_ALERT) && notif[k];

  // 알림 타이밍(모닝 요약·방해금지)은 무료도 그대로 쓴다. 켜는 순간 권한 팝업을 한 번 더 시도한다.
  const timing = (k: 'morningDigest' | 'quietHours') => {
    const next = !notif[k];
    setNotif(k, next);
    if (next) void enablePush();
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
      <View style={styles.top}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={T.display}>설정</Text>
          <IconButton name="bell" onPress={() => openPro('alerts')} accessibilityLabel="알림" />
        </View>
        <Text style={[T.micro, { marginTop: 6 }]}>기기 저장 · 계정 없이 시작</Text>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <Card
          style={{ marginTop: 18, backgroundColor: pro ? C.surface : C.surfaceAlt, borderColor: pro ? C.greenLine : C.border }}
          pad={16}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[T.micro, { color: C.amber }]}>GURU PICK PRO</Text>
            <Pill label={pro ? '사용 중' : '무료 버전'} tone={pro ? 'green' : 'neutral'} />
          </View>
          <Text style={[T.h2, { marginTop: 10 }]}>{pro ? '모든 기능이 열려 있습니다' : '구루의 매매를 놓치지 않게'}</Text>
          <Text style={[T.meta, { marginTop: 6, lineHeight: 18 }]}>
            {pro
              ? '무제한 팔로우 · 무제한 검색 · 레이더 전체 · 매수·매도·급등락 푸시 · 광고 제거'
              : `팔로우 ${follows.length}/1명 · 검색 하루 2회 · 레이더 상위 종목만`}
          </Text>
          <View style={{ marginTop: 14 }}>
            {pro ? (
              <Btn label="이 기기에서 Pro 해제 (테스트)" variant="outline" small onPress={() => setPro(false)} />
            ) : (
              <Btn label="Pro 구독하기" variant="amber" icon="plus" onPress={() => openPro('general')} />
            )}
          </View>
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label="알림" />
        <Card pad={0}>
          <SettingRow
            title="구루 신규 매수·비중 확대"
            body="팔로우한 구루가 새 종목을 사거나 더 살 때 바로"
            on={rowOn('guruBuy')}
            onPress={() => alarm('guruBuy')}
          />
          <View style={styles.rule} />
          <SettingRow
            title="구루 비중 축소·전량 매도"
            body="구루가 줄이거나 다 팔아버릴 때도 바로"
            on={rowOn('guruSell')}
            onPress={() => alarm('guruSell')}
            locked={!pro}
          />
          <View style={styles.rule} />
          <SettingRow
            title="관심 종목 ±5% 급등락"
            body="관심 종목이 하루 5% 넘게 오르거나 내리면"
            on={rowOn('priceMove')}
            onPress={() => alarm('priceMove')}
            locked={!pro}
          />
          <View style={styles.rule} />
          <SettingRow
            title="13D·13G 대량지분 공시"
            body="5% 이상 지분을 새로 신고하면"
            on={rowOn('bulkFiling')}
            onPress={() => alarm('bulkFiling')}
            locked={!pro}
          />
          <View style={styles.rule} />
          <Pressable
            onPress={() => void enablePush()}
            style={({ pressed }) => [styles.row, { opacity: pressed ? 0.8 : 1 }]}
            accessibilityLabel="푸시 알림 상태"
          >
            <View style={{ flex: 1, paddingRight: 14 }}>
              <Text style={[T.micro, { color: C.amber, letterSpacing: 0.6 }]}>푸시 알림 상태</Text>
              <Text style={[T.meta, { marginTop: 4, fontSize: 11.5, color: pushState?.kind === 'synced' ? C.greenBright : C.textSub }]}>
                {pushLabel}
              </Text>
            </View>
            <Text style={{ fontSize: 12, fontWeight: '600', color: C.textSub }}>다시 연결</Text>
          </Pressable>
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label="알림 타이밍" />
        <Card pad={0}>
          <SettingRow
            title={`${DIGEST_HOUR_LABEL} 모닝 요약`}
            body="밤사이 구루 매매·관심 종목 변동을 한 통으로 정리해 보내요"
            on={notif.morningDigest}
            onPress={() => timing('morningDigest')}
          />
          <View style={styles.rule} />
          <SettingRow
            title={`야간 방해금지 ${QUIET_HOURS_LABEL}`}
            body="잠든 사이 뜬 공시는 깨우지 않고 아침 모닝 요약에 모아 보내요"
            on={notif.quietHours}
            onPress={() => timing('quietHours')}
          />
          <View style={styles.rule} />
          <View style={[styles.row, { paddingVertical: 12 }]}>
            <Text style={[T.meta, { flex: 1, fontSize: 11, lineHeight: 16.5 }]}>
              관심 종목 ±5% 급등락과 13D·13G 대량지분은 시장에서 일어나는 즉시 보냅니다(방해금지
              시간에도). 모닝 요약을 끄면 밤사이 알림을 아침에 하나씩 따로 보내요.
            </Text>
          </View>
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label="구독" />
        <Card pad={0}>
          {OFFERS.map((o, i) => (
            <View key={o.plan}>
              {i > 0 ? <View style={styles.rule} /> : null}
              <Pressable
                onPress={() => (pro ? undefined : openPro('general'))}
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.75 : 1 }]}
              >
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[T.body, { fontSize: 13.5, fontWeight: '600' }]}>
                      {o.plan === 'monthly' ? '월 구독' : '연 구독'}
                    </Text>
                    {o.plan === 'yearly' ? <Pill label={`${YEARLY_SAVE_PCT}% 할인`} tone="green" /> : null}
                  </View>
                  <Text style={[T.meta, { marginTop: 3, fontSize: 11.5 }]}>{o.perks.slice(0, 2).join(' · ')}</Text>
                </View>
                <Text style={{ fontSize: 15, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] }}>{o.label}</Text>
              </Pressable>
            </View>
          ))}
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label="데이터" />
        <Card pad={0}>
          <InfoRow k="기준 분기" v={latestLabel()} />
          <View style={styles.rule} />
          <InfoRow k="13F 수집 펀드" v={`${data.gurusWithData}개`} />
          <View style={styles.rule} />
          <InfoRow k="13D·13G 공시" v={`${data.bulk.length}건`} />
          <View style={styles.rule} />
          <InfoRow k="원본" v="SEC EDGAR" onPress={() => go({ name: 'ranking' })} chevron />
          <View style={styles.rule} />
          <InfoRow k="생성" v={data.generatedAt.slice(0, 16).replace('T', ' ')} />
          {__DEV__
            ? data.warnings.slice(0, 3).map((w, i) => (
                <Text key={i} style={{ fontSize: 10.5, lineHeight: 15, color: C.redBright, paddingHorizontal: 16, paddingBottom: 8 }} numberOfLines={2}>
                  {w}
                </Text>
              ))
            : null}
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label="계정" />
        <Card pad={0}>
          <Pressable
            onPress={() => resetAll()}
            style={({ pressed }) => [styles.row, { opacity: pressed ? 0.75 : 1 }]}
            accessibilityLabel="이 기기 설정 초기화"
          >
            <View style={{ flex: 1 }}>
              <Text style={[T.body, { fontSize: 13.5, color: C.redBright }]}>이 기기 설정 초기화</Text>
              <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]}>팔로우·관심 종목·검색 기록을 지웁니다</Text>
            </View>
            <Icon name="chevronRight" size={17} color={C.textFaint} />
          </Pressable>
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label="면책 고지" />
        <Text style={{ fontSize: 11.5, lineHeight: 18, color: C.textSub }}>
          구루픽은 미국 증권거래위원회(SEC) EDGAR에 공시된 13F-HR·13D·13G 원문을 가공해 보여 주는 정보
          서비스입니다. 13F는 분기 종료 후 최대 45일 늦게 공시되며, 공매도·해외 직접투자·비상장 자산은
          포함되지 않습니다. 13F 계산 수익률은 공시된 보유 종목의 가격 변동을 금액 비중으로 가중한 추정치로,
          펀드가 실제로 낸 수익률과 다릅니다. 이 앱은 종목 추천이나 투자 자문이 아니며, 어떤 투자 결정의
          책임도 지지 않습니다.
        </Text>
        <Text style={[T.meta, { marginTop: 10, fontSize: 11.5 }]}>
          데이터 출처: SEC EDGAR (data.sec.gov) · 가격: Yahoo Finance 조정 종가
        </Text>
      </View>

      <Disclaimer />
    </ScrollView>
  );
}

function SettingRow({
  title,
  body,
  on,
  onPress,
  locked,
}: {
  title: string;
  body: string;
  on: boolean;
  onPress: () => void;
  locked?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.8 : 1 }]}
      accessibilityLabel={title}
    >
      <View style={{ flex: 1, paddingRight: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={[T.body, { fontSize: 13.5, fontWeight: '600' }]}>{title}</Text>
          {locked ? <Pill label="PRO" tone="amber" /> : null}
        </View>
        <Text style={[T.meta, { marginTop: 3, fontSize: 11.5 }]}>{body}</Text>
      </View>
      <Toggle on={on} />
    </Pressable>
  );
}

/** 다크 톤에 맞춘 스위치. 줄 전체를 누르면 켜지고 꺼진다. */
function Toggle({ on }: { on: boolean }) {
  return (
    <View
      style={{
        width: 46,
        height: 27,
        borderRadius: S.pill,
        backgroundColor: on ? C.green : C.surfaceHi,
        padding: 3,
        justifyContent: 'center',
        alignItems: on ? 'flex-end' : 'flex-start',
      }}
    >
      <View style={{ width: 21, height: 21, borderRadius: S.pill, backgroundColor: C.white }} />
    </View>
  );
}

function InfoRow({ k, v, onPress, chevron }: { k: string; v: string; onPress?: () => void; chevron?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed && onPress ? 0.7 : 1 }]}
    >
      <Text style={[T.bodySm, { flex: 1, fontSize: 12.5 }]}>{k}</Text>
      <Text style={{ fontSize: 12.5, fontWeight: '600', color: C.text, fontVariant: ['tabular-nums'] }}>{v}</Text>
      {chevron ? <Icon name="chevronRight" size={15} color={C.textFaint} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: S.screenX, paddingTop: 16 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16 },
  rule: { height: S.rule, backgroundColor: C.border },
});
