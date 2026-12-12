import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { C, S, T } from '../theme';
import { Btn } from '../components/UI';
import { Icon, type IconName } from '../components/Icon';
import { padBottomOf, padTopOf, useSafeInsets } from '../lib/insets';
import { useTranslate, type Lang } from '../lib/i18n';

/**
 * 첫 실행 온보딩(3장). 마지막 장에서 '시작하기'를 누르면
 * store.finishOnboarding() 이 Pro 안내(7일 무료 체험)를 한 번 띄운다.
 * 상·하단 여백은 SafeArea 인셋으로 잡아 360x800·412x915 어디서도 상태바·내비게이션 바에 가리지 않는다.
 */
const SLIDES: { icon: IconName; title: string; body: string; accent: string }[] = [
  { icon: 'trophy', title: 'onboarding.1.title', body: 'onboarding.1.body', accent: C.amber },
  { icon: 'bell', title: 'onboarding.2.title', body: 'onboarding.2.body', accent: C.purple },
  { icon: 'trendUp', title: 'onboarding.3.title', body: 'onboarding.3.body', accent: C.greenBright },
];

export function Onboarding({ lang, onDone }: { lang: Lang; onDone: () => void }) {
  const t = useTranslate(lang);
  const [i, setI] = useState(0);
  const { width } = useWindowDimensions();
  const insets = useSafeInsets();
  // 상태바 아래로 8, 내비게이션 바 위로 12 만큼 더 띄운다(흰 글씨가 시스템 아이콘에 붙지 않게).
  const top = padTopOf(insets.top) + 8;
  const bottom = padBottomOf(insets.bottom) + 12;
  const slide = SLIDES[i];
  const last = i === SLIDES.length - 1;

  return (
    <View style={[styles.page, { paddingTop: top, paddingBottom: bottom }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: S.screenX }}>
        <Text style={styles.wordmark}>GURU PICK</Text>
        <Pressable onPress={onDone} hitSlop={10} accessibilityLabel={t('onboarding.skip')}>
          <Text style={{ fontSize: 12.5, color: C.textSub, fontWeight: '600' }}>{t('onboarding.skip')}</Text>
        </Pressable>
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 26 }}>
        <View
          style={{
            width: Math.min(width * 0.62, 260),
            height: Math.min(width * 0.62, 260),
            borderRadius: 999,
            backgroundColor: `${slide.accent}14`,
            borderWidth: 1,
            borderColor: `${slide.accent}33`,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={slide.icon} size={Math.min(width * 0.24, 96)} color={slide.accent} strokeWidth={1.6} />
        </View>
        <Text style={[T.display, { textAlign: 'center', marginTop: 34 }]}>{t(slide.title)}</Text>
        <Text style={[T.bodySm, { textAlign: 'center', marginTop: 12, lineHeight: 21, color: C.textSub }]}>{t(slide.body)}</Text>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', marginBottom: 18 }}>
          {SLIDES.map((_, k) => (
            <View
              key={k}
              style={{
                width: k === i ? 18 : 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: k === i ? C.text : C.surfaceHi,
              }}
            />
          ))}
        </View>
        <Btn
          label={last ? t('onboarding.start') : t('onboarding.next')}
          variant="amber"
          icon={last ? 'trendUp' : 'chevronRight'}
          onPress={() => (last ? onDone() : setI((n) => n + 1))}
        />
        {last ? (
          <Text style={[T.meta, { textAlign: 'center', marginTop: 12, fontSize: 10.5, color: C.textFaint }]}>
            {t('disclaimer.forecast')}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.bg },
  wordmark: { fontSize: 13, fontWeight: '800', letterSpacing: 2.2, color: C.text },
});
