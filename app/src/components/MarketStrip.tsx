/**
 * 홈 최상단 — 블룸버그식 라이브 티커 스트립.
 * 가로 스크롤: S&P 500 · NASDAQ · US10Y · VIX · DXY · USD/KRW · BTC · GOLD · WTI.
 * 숫자는 tabular-nums 고정폭, 상승 초록 / 하락 빨강. 스트립을 누르면 Macro Pulse 상세로 간다.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, S } from '../theme';
import { Icon } from './Icon';
import { loadMacro, STRIP_INDICATORS, type MacroSnapshot } from '../lib/macro';
import { fmtBp, fmtPct, fmtValue } from '../lib/macroFormat';
import { useTranslate } from '../lib/i18n';
import { useStore } from '../store';
import type { Route } from '../nav';

export function MarketStrip({ go }: { go: (r: Route) => void }) {
  const { lang } = useStore();
  const t = useTranslate(lang);
  const [snap, setSnap] = useState<MacroSnapshot | null>(null);

  useEffect(() => {
    let alive = true;
    loadMacro()
      .then((s) => {
        if (alive) setSnap(s);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const open = () => go({ name: 'macro' });

  return (
    <View style={styles.wrap}>
      <Pressable onPress={open} style={styles.head} accessibilityLabel={t('macro.open')} hitSlop={6}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={styles.dot} />
          <Text style={styles.live}>{t('macro.live')}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={styles.macroPill}>
            <Text style={styles.macroTxt}>{t('macro.badge')}</Text>
          </View>
          <Text style={styles.delay}>{t('macro.delay')}</Text>
          <Text style={styles.more}>{t('macro.all')}</Text>
          <Icon name="chevronRight" size={12} color={C.amber} strokeWidth={2.4} />
        </View>
      </Pressable>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        accessibilityLabel={t('macro.open')}
      >
        {STRIP_INDICATORS.map((it) => {
          const q = snap?.quotes[it.id];
          const price = q?.price ?? null;
          const up = it.kind === 'yield' ? (q?.change ?? 0) : (q?.changePct ?? 0);
          const tone = price == null || q?.change == null ? C.textSub : up >= 0 ? C.greenBright : C.redBright;
          const chg =
            price == null
              ? '—'
              : it.kind === 'yield'
                ? fmtBp((q?.change ?? 0) * 100)
                : fmtPct(q?.changePct);
          return (
            <Pressable
              key={it.id}
              onPress={open}
              style={({ pressed }) => [styles.item, { opacity: pressed ? 0.65 : 1 }]}
              accessibilityLabel={`${t(it.labelKey)} ${fmtValue(it.kind, price)} ${chg} — ${t('macro.open')}`}
            >
              <Text style={styles.name} numberOfLines={1}>
                {t(it.shortKey)}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
                <Text style={styles.val} numberOfLines={1}>
                  {fmtValue(it.kind, price)}
                </Text>
                <Text style={[styles.chg, { color: tone }]} numberOfLines={1}>
                  {chg}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: C.bgDeep,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    paddingTop: 8,
    paddingBottom: 9,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: S.screenX,
    marginBottom: 8,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.greenBright },
  live: { fontSize: 9.5, lineHeight: 12, fontWeight: '800', letterSpacing: 1.4, color: C.greenBright },
  macroPill: {
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.5)',
    backgroundColor: C.amberBg,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  macroTxt: { fontSize: 9.5, lineHeight: 12, fontWeight: '800', letterSpacing: 1.2, color: C.amber },
  delay: { fontSize: 9.5, lineHeight: 12, fontWeight: '700', color: C.textFaint, fontVariant: ['tabular-nums'] },
  more: { fontSize: 11, lineHeight: 14, fontWeight: '700', color: C.amber, marginLeft: 2 },
  row: { paddingHorizontal: S.screenX, alignItems: 'center' },
  item: {
    paddingRight: 15,
    marginRight: 15,
    borderRightWidth: 1,
    borderRightColor: C.border,
  },
  name: {
    fontSize: 9.5,
    lineHeight: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: C.textSub,
  },
  val: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '700',
    color: C.text,
    fontVariant: ['tabular-nums'],
  },
  chg: {
    fontSize: 10.5,
    lineHeight: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
