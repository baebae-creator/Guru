import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Avatar, Pill, TickerBadge } from './UI';
import { compactName, freshPct, guruById } from '../data';
import { koName } from '../data/ko';
import { sectorOf } from '../data/sectors';
import { useTranslate, type Lang } from '../lib/i18n';
import type { Fresh13D } from '../types';

/**
 * FRESH 13D 카드 — 13D/13G 공시 본문에서 파싱한 종목·지분율·취득 사유를 보여 준다.
 * 13D 는 5영업일 안에 나와 45일 늦는 13F 공백을 메운다.
 */
export function Fresh13DCard({
  item,
  lang,
  compact,
  onPress,
}: {
  item: Fresh13D;
  lang: Lang;
  compact?: boolean;
  onPress: () => void;
}) {
  const t = useTranslate(lang);
  const isD = (item.form ?? '').includes('13D');
  const form = (item.form ?? '').replace('SC ', '');
  const rawIssuer = compactName(item.issuer ?? '') || t('radar.unknownIssuer');
  const issuer = lang === 'ko' ? koName(item.ticker) ?? rawIssuer : rawIssuer;
  const guru = guruById(item.guruId);
  const guruLabel = lang === 'en' ? guru?.nameEn ?? item.nameKo : item.nameKo;
  const ticker = item.ticker ?? undefined;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, compact && styles.rowCompact, pressed && { opacity: 0.8 }]}
      accessibilityLabel={`FRESH 13D ${issuer} ${freshPct(item)}`}
    >
      <View style={styles.topLine}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>FRESH 13D</Text>
          </View>
          <Pill label={form} tone={isD ? 'red' : 'blue'} />
          <Text style={styles.date}>{item.filedDate.slice(5).replace('-', '.')}</Text>
        </View>
        <Text style={[styles.pct, { color: isD ? C.redBright : C.text }]}>{freshPct(item)}</Text>
      </View>

      <View style={styles.midLine}>
        <TickerBadge ticker={ticker ?? issuer.slice(0, 2).toUpperCase()} sector={sectorOf(ticker, item.issuer ?? undefined)} size={30} />
        <View style={{ flex: 1, marginLeft: 10, marginRight: 6 }}>
          <Text style={[T.body, { fontSize: 13.5, fontWeight: '700' }]} numberOfLines={1}>
            {issuer}
            {ticker ? <Text style={{ color: C.textSub, fontWeight: '600' }}>{` · ${ticker}`}</Text> : null}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 }}>
            <Avatar name={guru?.nameEn || item.nameKo} guruId={item.guruId} size={17} />
            <Text style={[T.meta, { fontSize: 11, flex: 1 }]} numberOfLines={1}>
              {guruLabel} · {item.fundShort}
            </Text>
          </View>
        </View>
        {item.purposeKo ? <Pill label={item.purposeKo} tone={isD ? 'amber' : 'neutral'} /> : null}
      </View>

      {!compact && item.purpose ? (
        <Text style={[T.meta, { fontSize: 11, lineHeight: 16, marginTop: 8 }]} numberOfLines={3}>
          {item.purpose}
        </Text>
      ) : null}

      {!compact ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
          <Text style={{ fontSize: 10, color: C.textFaint }} numberOfLines={1}>
            {item.rule ? `${item.rule} · ` : ''}
            {item.eventDate ? t('f13.event', { d: item.eventDate.replace(/-/g, '.') }) : ''}
            {item.shares ? ` · ${t('common.shares', { n: item.shares.toLocaleString('en-US') })}` : ''}
          </Text>
          <Pressable onPress={() => Linking.openURL(item.url).catch(() => {})} hitSlop={8} accessibilityLabel={t('f13.openSec')}>
            <Text style={{ fontSize: 11, fontWeight: '700', color: C.greenBright }}>{t('f13.openSec')} ↗</Text>
          </Pressable>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 13, paddingHorizontal: 16 },
  rowCompact: { paddingVertical: 12, paddingHorizontal: 16 },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badge: {
    backgroundColor: C.amberBg,
    borderRadius: S.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(245,158,11,0.5)',
  },
  badgeText: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.7, color: C.amber },
  date: { fontSize: 10.5, color: C.textFaint, fontVariant: ['tabular-nums'] },
  pct: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -0.3 },
  midLine: { flexDirection: 'row', alignItems: 'center', marginTop: 9 },
});
