import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Btn, Card, Disclaimer, IconButton, Pill, SectionTitle } from '../components/UI';
import { Icon } from '../components/Icon';
import { data, latestLabel } from '../data';
import { congress } from '../data/congress';
import { OFFERS, PRO_CHECKOUT_VISIBLE } from '../lib/pro';
import { pushStateLabel } from '../lib/push';
import { useTranslate } from '../lib/i18n';
import {
  DIGEST_HOUR_LABEL,
  PLANS,
  QUIET_HOURS_LABEL,
  YEARLY_SAVE_PCT,
  planPriceLabel,
  useStore,
  type NotifKey,
  type PlanId,
} from '../store';
import type { Route } from '../nav';

export function SettingsScreen({ go }: { go: (r: Route) => void }) {
  const { pro, proActive, trialLeft, trialStart, startTrial, setPro, notif, setNotif, openPro, follows, resetAll, pushState, enablePush, lang, setLang } =
    useStore();
  const t = useTranslate(lang);

  // Pro 카드의 버튼. 인앱결제가 꺼진 출시 빌드에서는 가격·구독 버튼 없이 무료 체험만 연다.
  const proCardAction = pro ? (
    __DEV__ ? <Btn label={t('settings.testOff')} variant="outline" small onPress={() => setPro(false)} /> : null
  ) : PRO_CHECKOUT_VISIBLE ? (
    trialLeft > 0 ? (
      <Btn label={t('pro.subscribeCta', { price: planPriceLabel('yearly', lang) })} variant="amber" icon="trendUp" onPress={() => openPro('general')} />
    ) : (
      <Btn label={t('settings.subscribe')} variant="amber" icon="trendUp" onPress={() => openPro('general')} />
    )
  ) : !trialStart ? (
    <Btn label={t('settings.subscribe')} variant="amber" icon="trendUp" onPress={() => openPro('general')} />
  ) : null;

  // 무료 버전은 '구루 신규 매수' 알림만 받는다. 나머지 셋은 Pro 안내로 이동.
  const FREE_ALERT: NotifKey = 'guruBuy';
  const alarm = (k: NotifKey) => {
    if (!proActive && k !== FREE_ALERT) {
      openPro('alerts');
      return;
    }
    const next = !notif[k];
    setNotif(k, next);
    // 켜는 순간에만 권한 팝업을 띄운다(사용자 손짓이 있을 때).
    if (next) void enablePush();
  };
  const rowOn = (k: NotifKey) => (proActive || k === FREE_ALERT) && notif[k];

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
          <Text style={T.display}>{t('settings.title')}</Text>
          <IconButton name="bell" onPress={() => openPro('alerts')} accessibilityLabel={t('notif.status')} />
        </View>
        <Text style={[T.micro, { marginTop: 6 }]}>{t('settings.saved')}</Text>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <Card
          style={{ marginTop: 18, backgroundColor: proActive ? C.surface : C.surfaceAlt, borderColor: proActive ? C.greenLine : C.border }}
          pad={16}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[T.micro, { color: C.amber }]}>{t('settings.pro')}</Text>
            <Pill
              label={pro ? t('settings.active') : trialLeft > 0 ? t('settings.trialActive', { n: trialLeft }) : t('settings.free')}
              tone={proActive ? 'green' : 'neutral'}
            />
          </View>
          <Text style={[T.h2, { marginTop: 10 }]}>{proActive ? t('settings.proAllOn') : t('settings.proPitch')}</Text>
          <Text style={[T.meta, { marginTop: 6, lineHeight: 18 }]}>
            {proActive ? t('settings.proBullets') : t('settings.freeBullets', { a: follows.length })}
          </Text>
          {proCardAction ? <View style={{ marginTop: 14 }}>{proCardAction}</View> : null}
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label={t('settings.lang')} />
        <Card pad={0}>
          <View style={styles.row}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[T.meta, { fontSize: 11.5 }]}>{t('settings.langNote')}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <LangChip label={t('settings.langEn')} on={lang === 'en'} onPress={() => setLang('en')} />
              <LangChip label={t('settings.langKo')} on={lang === 'ko'} onPress={() => setLang('ko')} />
            </View>
          </View>
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label={t('settings.notifications')} />
        <Card pad={0}>
          <SettingRow title={t('notif.guruBuy')} body={t('notif.guruBuyBody')} on={rowOn('guruBuy')} onPress={() => alarm('guruBuy')} />
          <View style={styles.rule} />
          <SettingRow
            title={t('notif.guruSell')}
            body={t('notif.guruSellBody')}
            on={rowOn('guruSell')}
            onPress={() => alarm('guruSell')}
            locked={!proActive}
          />
          <View style={styles.rule} />
          <SettingRow
            title={t('notif.priceMove')}
            body={t('notif.priceMoveBody')}
            on={rowOn('priceMove')}
            onPress={() => alarm('priceMove')}
            locked={!proActive}
          />
          <View style={styles.rule} />
          <SettingRow
            title={t('notif.bulk')}
            body={t('notif.bulkBody')}
            on={rowOn('bulkFiling')}
            onPress={() => alarm('bulkFiling')}
            locked={!proActive}
          />
          <View style={styles.rule} />
          <Pressable
            onPress={() => void enablePush()}
            style={({ pressed }) => [styles.row, { opacity: pressed ? 0.8 : 1 }]}
            accessibilityLabel={t('notif.status')}
          >
            <View style={{ flex: 1, paddingRight: 14 }}>
              <Text style={[T.micro, { color: C.amber, letterSpacing: 0.6 }]}>{t('notif.status')}</Text>
              <Text style={[T.meta, { marginTop: 4, fontSize: 11.5, color: pushState?.kind === 'synced' ? C.greenBright : C.textSub }]}>
                {pushStateLabel(pushState, lang)}
              </Text>
            </View>
            <Text style={{ fontSize: 12, fontWeight: '600', color: C.textSub }}>{t('notif.reconnect')}</Text>
          </Pressable>
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label={t('timing.title')} />
        <Card pad={0}>
          <SettingRow
            title={t('timing.digest')}
            body={t('timing.digestBody')}
            on={notif.morningDigest}
            onPress={() => timing('morningDigest')}
          />
          <View style={styles.rule} />
          <SettingRow
            title={t('timing.quiet')}
            body={t('timing.quietBody')}
            on={notif.quietHours}
            onPress={() => timing('quietHours')}
          />
          <View style={styles.rule} />
          <View style={[styles.row, { paddingVertical: 12 }]}>
            <Text style={[T.meta, { flex: 1, fontSize: 11, lineHeight: 16.5 }]}>{t('timing.note')}</Text>
          </View>
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label={t('sub.title')} />
        <Card pad={0}>
          {PRO_CHECKOUT_VISIBLE ? (
            OFFERS.map((o, i) => (
              <View key={o.plan}>
                {i > 0 ? <View style={styles.rule} /> : null}
                <Pressable
                  onPress={() => (pro ? undefined : openPro('general'))}
                  style={({ pressed }) => [styles.row, { opacity: pressed ? 0.75 : 1 }]}
                >
                  <View style={{ flex: 1, paddingRight: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={[T.body, { fontSize: 13.5, fontWeight: '600' }]}>
                        {o.plan === 'monthly' ? t('sub.monthly') : o.plan === 'yearly' ? t('sub.yearly') : t('sub.lifetime')}
                      </Text>
                      {o.plan === 'yearly' ? <Pill label={t('sub.save')} tone="green" /> : null}
                      {o.plan === 'lifetime' ? <Pill label={t('sub.oneTime')} tone="purple" /> : null}
                    </View>
                    <Text style={[T.meta, { marginTop: 3, fontSize: 11.5 }]} numberOfLines={1}>
                      {o.plan === 'monthly'
                        ? t('pro.planMonthlyPerks')
                        : o.plan === 'yearly'
                          ? lang === 'ko'
                            ? `월 ${Math.round(PLANS.yearly.krw / 12).toLocaleString('en-US')}원꼴 · 모든 Pro 기능`
                            : t('pro.planYearlyPerks')
                          : t('pro.planLifetimePerks')}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] }}>
                    {planPriceLabel(o.plan as PlanId, lang)}
                  </Text>
                </Pressable>
              </View>
            ))
          ) : (
            <View style={styles.row}>
              <Text style={[T.meta, { flex: 1, fontSize: 11.5, lineHeight: 17 }]}>{t('pro.comingSoon')}</Text>
            </View>
          )}
          {!proActive && (PRO_CHECKOUT_VISIBLE || !trialStart) ? (
            <>
              {!PRO_CHECKOUT_VISIBLE ? <View style={styles.rule} /> : null}
              <Pressable
                onPress={() => {
                  startTrial();
                  openPro('general');
                }}
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.75 : 1 }]}
              >
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <Icon name="check" size={14} color={C.greenBright} strokeWidth={2.3} />
                  <Text style={[T.body, { fontSize: 13, fontWeight: '600', color: C.greenBright }]}>{t('sub.trialBadge')}</Text>
                </View>
                <Text style={{ fontSize: 12, fontWeight: '700', color: C.greenBright }}>{t('pro.trialCta')}</Text>
              </Pressable>
            </>
          ) : null}
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label={t('data.title')} />
        <Card pad={0}>
          <InfoRow k={t('data.quarter')} v={latestLabel(lang)} />
          <View style={styles.rule} />
          <InfoRow k={t('data.funds')} v={String(data.gurusWithData)} />
          <View style={styles.rule} />
          <InfoRow k={t('data.bulk')} v={String(data.bulk.length)} />
          <View style={styles.rule} />
          <InfoRow k={t('data.congress')} v={`${congress.members.length} · ${congress.tradeCount}`} />
          <View style={styles.rule} />
          <InfoRow k={t('data.source')} v="SEC EDGAR · House Clerk · Senate eFD" onPress={() => go({ name: 'congressList' })} chevron />
          <View style={styles.rule} />
          <InfoRow k={t('data.generated')} v={data.generatedAt.slice(0, 16).replace('T', ' ')} />
          {__DEV__
            ? data.warnings.slice(0, 3).map((w, i) => (
                <Text
                  key={i}
                  style={{ fontSize: 10.5, lineHeight: 15, color: C.redBright, paddingHorizontal: 16, paddingBottom: 8 }}
                  numberOfLines={2}
                >
                  {w}
                </Text>
              ))
            : null}
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label={t('account.title')} />
        <Card pad={0}>
          <Pressable
            onPress={() => resetAll()}
            style={({ pressed }) => [styles.row, { opacity: pressed ? 0.75 : 1 }]}
            accessibilityLabel={t('account.reset')}
          >
            <View style={{ flex: 1 }}>
              <Text style={[T.body, { fontSize: 13.5, color: C.redBright }]}>{t('account.reset')}</Text>
              <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]}>{t('account.resetBody')}</Text>
            </View>
            <Icon name="chevronRight" size={17} color={C.textFaint} />
          </Pressable>
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label={t('legal.title')} />
        <Text style={{ fontSize: 11.5, lineHeight: 18, color: C.textSub }}>{t('legal.body')}</Text>
        <Text style={[T.meta, { marginTop: 10, fontSize: 11.5 }]}>{t('legal.source')}</Text>
      </View>

      <Disclaimer />
    </ScrollView>
  );
}

function LangChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      style={{
        borderRadius: S.pill,
        paddingHorizontal: 12,
        paddingVertical: 6,
        backgroundColor: on ? C.text : C.surfaceHi,
      }}
    >
      <Text style={{ fontSize: 11.5, fontWeight: '700', color: on ? C.bg : C.textSub }}>{label}</Text>
    </Pressable>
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
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, { opacity: pressed ? 0.8 : 1 }]} accessibilityLabel={title}>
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
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, { opacity: pressed && onPress ? 0.7 : 1 }]}>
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
