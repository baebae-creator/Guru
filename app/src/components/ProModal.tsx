import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { padBottomOf, padTopOf, useSafeInsets } from '../lib/insets';
import { C, S, T } from '../theme';
import { OFFERS, purchasePro } from '../lib/pro';
import { PLANS, YEARLY_SAVE_PCT, planPriceLabel, trialDaysLeft, useStore, type PlanId } from '../store';
import { useTranslate } from '../lib/i18n';
import { Btn, Pill } from './UI';
import { Icon } from './Icon';

const HEADLINE: Record<string, { kicker: string; title: string; body: string }> = {
  follow: { kicker: 'pro.kicker.follow', title: 'pro.title.follow', body: 'pro.body.follow' },
  search: { kicker: 'pro.kicker.search', title: 'pro.title.search', body: 'pro.body.search' },
  radar: { kicker: 'pro.kicker.radar', title: 'pro.title.radar', body: 'pro.body.radar' },
  alerts: { kicker: 'pro.kicker.alerts', title: 'pro.title.alerts', body: 'pro.body.alerts' },
  intro: { kicker: 'pro.kicker.general', title: 'pro.trialHeadline', body: 'pro.trialBody' },
  general: { kicker: 'pro.kicker.general', title: 'pro.title.general', body: 'pro.body.general' },
};

/**
 * Pro 페이월. 세 가지 티어(월·연·평생)와 7일 무료 체험을 함께 보여 준다.
 * 온보딩 직후에는 intro 사유로 한 번 뜨고 닫을 수 있다.
 */
export function ProModal() {
  const { proModal, closePro, setPro, pro, startTrial, trialStart, lang } = useStore();
  const t = useTranslate(lang);
  const insets = useSafeInsets();
  const { height: winH } = useWindowDimensions();
  // 시트가 상태바 위로 넘어가지 않게 화면 높이에서 상단 인셋만큼 빼고, 내용이 넘칠 때는 시트 안에서 스크롤한다.
  const sheetMax = Math.max(300, winH - padTopOf(insets.top) - 8);
  const [plan, setPlan] = useState<PlanId>('yearly');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const open = proModal != null;
  const head = HEADLINE[proModal ?? 'general'] ?? HEADLINE.general;
  const trialLeft = trialDaysLeft(trialStart);
  const intro = proModal === 'intro';

  const buy = async () => {
    setBusy(true);
    setErr(null);
    const r = await purchasePro(plan);
    setBusy(false);
    if (r === 'purchased') {
      setPro(true);
      closePro();
    } else if (r === 'failed') {
      setErr(t('pro.failed'));
    }
  };

  const start = () => {
    startTrial();
    closePro();
  };

  return (
    <Modal transparent visible={open} animationType="fade" onRequestClose={closePro}>
      <View style={styles.backdrop}>
        <View
          style={[styles.sheet, { maxHeight: sheetMax, paddingBottom: 12 + padBottomOf(insets.bottom) }]}
          nativeID="gf-pro-sheet"
        >
          <ScrollView style={{ flexGrow: 0 }} showsVerticalScrollIndicator={false} bounces={false}>
            <View style={styles.grabber} />
            <View style={styles.head}>
              <Pill label={t(head.kicker)} tone="amber" />
              <Text style={[T.h1, { marginTop: 12 }]}>{t(head.title)}</Text>
              <Text style={[T.bodySm, { marginTop: 8, lineHeight: 20 }]}>{t(head.body)}</Text>
              {intro ? (
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                  <Pill label={t('sub.trialBadge')} tone="green" />
                  <Pill label={`${YEARLY_SAVE_PCT}% OFF`} tone="amber" />
                </View>
              ) : null}
            </View>

            <View style={{ paddingHorizontal: S.screenX, gap: 8 }}>
              {OFFERS.map((o) => {
                const on = o.plan === plan;
                const title = o.plan === 'monthly' ? t('pro.planMonthly') : o.plan === 'yearly' ? t('pro.planYearly') : t('pro.planLifetime');
                const perks =
                  o.plan === 'monthly'
                    ? t('pro.planMonthlyPerks')
                    : o.plan === 'yearly'
                      ? lang === 'ko'
                        ? `월 ${Math.round(PLANS.yearly.krw / 12).toLocaleString('en-US')}원꼴 · 모든 Pro 기능`
                        : t('pro.planYearlyPerks')
                      : t('pro.planLifetimePerks');
                return (
                  <Pressable
                    key={o.plan}
                    onPress={() => setPlan(o.plan)}
                    focusable={false}
                    accessibilityLabel={title}
                    style={[
                      styles.plan,
                      { borderColor: on ? C.amber : C.border, backgroundColor: on ? C.amberBg : C.surfaceAlt },
                    ]}
                  >
                    <View style={[styles.radio, on && { borderColor: C.amber }]}>{on ? <View style={styles.radioDot} /> : null}</View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={{ fontSize: 15, fontWeight: '700', color: C.text }}>{title}</Text>
                        {o.plan === 'yearly' ? <Pill label={t('sub.save')} tone="green" /> : null}
                        {o.plan === 'lifetime' ? <Pill label={t('sub.oneTime')} tone="purple" /> : null}
                      </View>
                      <Text style={[T.meta, { marginTop: 4, fontSize: 11.5 }]} numberOfLines={1}>
                        {perks}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 15, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] }}>
                      {planPriceLabel(o.plan, lang)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={{ paddingHorizontal: S.screenX, paddingTop: 14, gap: 8 }}>
              {plan === 'lifetime' ? (
                <Btn label={t('pro.lifetimeCta', { price: planPriceLabel('lifetime', lang) })} variant="amber" onPress={buy} disabled={busy} icon="trendUp" />
              ) : trialLeft <= 0 ? (
                <>
                  <Btn label={t('pro.trialCta')} variant="amber" onPress={start} icon="trendUp" />
                  <Btn
                    label={busy ? t('pro.busy') : t('pro.subscribeCta', { price: planPriceLabel(plan, lang) })}
                    variant="outline"
                    onPress={buy}
                    disabled={busy}
                  />
                </>
              ) : (
                <Btn
                  label={busy ? t('pro.busy') : t('pro.subscribeCta', { price: planPriceLabel(plan, lang) })}
                  variant="amber"
                  onPress={buy}
                  disabled={busy}
                  icon="trendUp"
                />
              )}
              <Btn label={t('common.close')} variant="quiet" onPress={closePro} />
            </View>
            {err ? <Text style={{ fontSize: 11.5, color: C.redBright, paddingHorizontal: S.screenX, paddingTop: 8 }}>{err}</Text> : null}
            {__DEV__ && !pro ? (
              <Pressable
                onPress={() => {
                  setPro(true);
                  closePro();
                }}
                style={{ padding: 12, alignItems: 'center' }}
                accessibilityLabel={t('pro.testToggle')}
              >
                <Text style={{ fontSize: 11, color: C.textFaint }}>{t('pro.testToggle')}</Text>
              </Pressable>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingTop: 4 }}>
              <Icon name="lock" size={11} color={C.textFaint} />
              <Text style={{ fontSize: 10, color: C.textFaint }}>{t('pro.billing')}</Text>
            </View>
            <Text style={styles.fine}>{t('pro.fine')}</Text>
          </ScrollView>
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
