import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Card, Disclaimer, IconButton, Pill, SegmentedPills, TickerBadge } from '../components/UI';
import { compactName, data, guruName, overlapStocks } from '../data';
import { koName } from '../data/ko';
import { sectorOf } from '../data/sectors';
import { useTranslate } from '../lib/i18n';
import { useStore } from '../store';
import type { Route } from '../nav';

type Mode = 'holders' | 'buyers' | 'value';

/**
 * 구루 컨센서스(Overlap) 랭킹 — 여러 구루가 함께 보유·매수한 종목.
 * WhaleWisdom 식 'Ownership Universe / Consensus' 를 무료 SEC 13F 데이터만으로 계산한다.
 */
export function OverlapScreen({ go, back }: { go: (r: Route) => void; back: () => void }) {
  const { lang } = useStore();
  const t = useTranslate(lang);
  const [mode, setMode] = useState<Mode>('holders');
  const all = useMemo(() => overlapStocks(), []);

  const list = useMemo(() => {
    const arr = [...all];
    if (mode === 'buyers') {
      arr.sort(
        (a, b) =>
          b.buyerCount - a.buyerCount ||
          b.newBuyerCount - a.newBuyerCount ||
          b.holderCount - a.holderCount ||
          b.totalValue - a.totalValue,
      );
    } else if (mode === 'value') {
      arr.sort((a, b) => b.totalValue - a.totalValue || b.holderCount - a.holderCount);
    } else {
      arr.sort(
        (a, b) =>
          b.holderCount - a.holderCount ||
          b.newBuyerCount - a.newBuyerCount ||
          b.buyerCount - a.buyerCount ||
          b.totalValue - a.totalValue,
      );
    }
    return arr;
  }, [all, mode]);

  const displayName = (ticker: string | undefined, issuer: string) =>
    lang === 'en' ? compactName(issuer) : koName(ticker) ?? compactName(issuer);

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
      <View style={styles.nav}>
        <IconButton name="arrowLeft" onPress={back} accessibilityLabel={t('common.back')} />
        <Text style={[T.h3, { fontSize: 13.5, color: C.textSub }]}>{t('overlap.kicker')}</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.top}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <Text style={T.display}>{t('overlap.title')}</Text>
          <Pill label={t('common.peopleCount', { n: data.guruCount })} tone="neutral" size="md" />
        </View>
        <Text style={[T.meta, { marginTop: 8 }]}>{t('overlap.sub')}</Text>

        <View style={{ marginTop: 14 }}>
          <SegmentedPills
            tabs={[
              { key: 'holders', label: t('overlap.mode.holders') },
              { key: 'buyers', label: t('overlap.mode.buyers') },
              { key: 'value', label: t('overlap.mode.value') },
            ]}
            value={mode}
            onChange={setMode}
          />
        </View>
        <Text style={[T.meta, { marginTop: 10, fontSize: 11.5 }]}>{t(`overlap.explain.${mode}`)}</Text>
      </View>

      <View style={{ paddingHorizontal: S.screenX, paddingTop: 14, gap: 8 }}>
        {list.map((o, i) => {
          const names = o.holders
            .slice(0, 3)
            .map((h) => (lang === 'en' ? guruName(data.gurus.find((g) => g.id === h.guruId), 'en') : h.nameKo))
            .join(', ');
          const more = o.holderCount - Math.min(3, o.holders.length);
          return (
            <Pressable
              key={o.cusip}
              onPress={() => go({ name: 'stock', cusip: o.cusip, symbol: o.ticker })}
              accessibilityLabel={`${displayName(o.ticker, o.issuer)} — ${t('overlap.title')}`}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}
            >
              <View style={{ width: 20 }}>
                <Text style={styles.rank}>{i + 1}</Text>
              </View>
              <TickerBadge ticker={o.ticker} sector={sectorOf(o.ticker, o.issuer)} size={40} />
              <View style={{ flex: 1, marginLeft: 11, marginRight: 8 }}>
                <Text style={[T.h3, { fontSize: 14.5 }]} numberOfLines={1}>
                  {displayName(o.ticker, o.issuer)}
                </Text>
                <Text style={[T.meta, { marginTop: 2, fontSize: 11 }]} numberOfLines={1}>
                  {o.ticker ? `${o.ticker} · ` : ''}
                  {t('overlap.holders', { n: o.holderCount })} · {t('overlap.buying', { n: o.buyerCount })}
                </Text>
                <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 3 }} numberOfLines={1}>
                  {names}
                  {more > 0 ? ` +${more}` : ''}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', minWidth: 68 }}>
                {mode === 'value' ? (
                  <Text style={styles.valueBig}>{o.totalValueLabel}</Text>
                ) : mode === 'buyers' ? (
                  <Text style={[styles.valueBig, { color: C.greenBright }]}>{t('overlap.buying', { n: o.buyerCount })}</Text>
                ) : (
                  <Text style={styles.valueBig}>{t('overlap.holders', { n: o.holderCount })}</Text>
                )}
                <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 3 }}>
                  {mode === 'value'
                    ? t('overlap.holders', { n: o.holderCount })
                    : mode === 'buyers'
                      ? o.totalValueLabel
                      : `${t('overlap.new', { n: o.newBuyerCount })}`}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={{ paddingHorizontal: S.screenX, paddingTop: 14 }}>
        <Text style={[T.meta, { fontSize: 11.5 }]}>{t('overlap.foot', { n: data.gurusWithData })}</Text>
      </View>
      <Disclaimer />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  nav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: S.screenX,
    paddingTop: 14,
    paddingBottom: 8,
  },
  top: { paddingHorizontal: S.screenX, paddingTop: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: S.radius,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  rank: { fontSize: 13, fontWeight: '700', color: C.textFaint, fontVariant: ['tabular-nums'] },
  valueBig: { fontSize: 14, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] },
});
