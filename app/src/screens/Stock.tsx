import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Avatar, Card, ChangeBadge, Disclaimer, IconButton, Pill } from '../components/UI';
import { FlowBar } from '../components/Charts';
import { Icon } from '../components/Icon';
import { compactName, guruNameEn, money, stockByCusip, weightText } from '../data';
import { sectorLabel, sectorOf, sectorColor } from '../data/sectors';
import { useStore } from '../store';
import type { Route } from '../nav';

export function StockScreen({ cusip, go, back }: { cusip: string; go: (r: Route) => void; back: () => void }) {
  const s = stockByCusip(cusip);
  const { isWatched, toggleWatch } = useStore();
  if (!s) {
    return (
      <View style={{ padding: S.screenX }}>
        <Text style={T.body}>종목 정보를 찾지 못했습니다.</Text>
      </View>
    );
  }

  const watched = isWatched(s.cusip);
  const sector = sectorOf(s.ticker, s.issuer);
  const color = sectorColor(sector);
  const bought = s.holders.filter((h) => h.change === 'new' || h.change === 'increase');
  const sold = s.holders.filter((h) => h.change === 'decrease');
  const held = s.holders.filter((h) => h.change === 'unchanged');
  const boughtValue = bought.reduce((a, h) => a + h.value, 0);
  const soldValue = sold.reduce((a, h) => a + h.value, 0);

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
      <View style={styles.nav}>
        <IconButton name="arrowLeft" onPress={back} accessibilityLabel="뒤로" />
        <IconButton
          name="bookmark"
          active={watched}
          color={watched ? C.amber : C.text}
          onPress={() => toggleWatch(s.cusip)}
          accessibilityLabel="관심 종목"
        />
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={[T.display, { fontSize: 26, letterSpacing: -0.5 }]}>{s.ticker ?? s.cusip}</Text>
            <Text style={[T.meta, { marginTop: 3 }]} numberOfLines={1}>
              {compactName(s.issuer)}
            </Text>
          </View>
          <Pill label={`${s.holderCount}명 보유`} tone="green" size="md" />
        </View>

        <View style={{ flexDirection: 'row', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
          <View style={[styles.sectorPill, { backgroundColor: `${color}26`, borderColor: `${color}66` }]}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
            <Text style={{ fontSize: 11.5, fontWeight: '700', color }}>{sectorLabel(sector)}</Text>
          </View>
          <Pill label={classLabel(s.titleOfClass)} tone="neutral" />
          <Pill label={`CUSIP ${s.cusip}`} tone="neutral" />
        </View>
      </View>

      <Card style={{ marginHorizontal: S.screenX, marginTop: 16 }} pad={16}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[T.h3, { fontSize: 14 }]}>분기 자금 흐름</Text>
          <Icon name="trendUp" size={16} color={C.textFaint} />
        </View>
        <View style={{ marginTop: 14 }}>
          <FlowBar sold={soldValue} bought={boughtValue} height={14} />
        </View>
        <View style={{ flexDirection: 'row', marginTop: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 19, fontWeight: '700', color: C.redBright, fontVariant: ['tabular-nums'] }}>
              {money(soldValue)}
            </Text>
            <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]}>매도·축소 {sold.length}명</Text>
          </View>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 19, fontWeight: '700', color: C.greenBright, fontVariant: ['tabular-nums'] }}>
              {money(boughtValue)}
            </Text>
            <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]}>매수·확대 {bought.length}명</Text>
          </View>
        </View>
        <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 10 }}>
          유지 {held.length}명 · 금액은 이번 분기 13F 보고값입니다.
        </Text>
      </Card>

      <View style={{ paddingHorizontal: S.screenX }}>
        <Card style={{ marginTop: 12 }} pad={0}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 }}>
            <Text style={[T.h3, { fontSize: 14 }]}>구루 보유 상위</Text>
            <Text style={[T.meta, { fontSize: 11 }]}>{s.holderCount}명 · 비중 순</Text>
          </View>
          <View style={[styles.rule, { marginHorizontal: 16 }]} />
          <View style={{ flexDirection: 'row', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 }}>
            <Text style={[styles.th, { flex: 1 }]}>구루</Text>
            <Text style={[styles.th, { width: 58, textAlign: 'right' }]}>비중</Text>
            <Text style={[styles.th, { width: 78, textAlign: 'right' }]}>분기 변동</Text>
          </View>
          {s.holders.map((h, i) => (
            <View key={h.guruId}>
              {i > 0 ? <View style={[styles.rule, { marginLeft: 60 }]} /> : null}
              <Pressable
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                onPress={() => go({ name: 'guru', id: h.guruId })}
                accessibilityLabel={`${h.nameKo} 상세`}
              >
                <Avatar name={guruNameEn(h.guruId)} guruId={h.guruId} size={32} />
                <View style={{ flex: 1, marginLeft: 11, marginRight: 6 }}>
                  <Text style={[T.body, { fontSize: 13, fontWeight: '600' }]} numberOfLines={1}>
                    {h.nameKo}
                  </Text>
                  <Text style={[T.meta, { marginTop: 2, fontSize: 10.5 }]} numberOfLines={1}>
                    {h.fundShort}
                  </Text>
                </View>
                <Text style={{ width: 54, textAlign: 'right', fontSize: 13, fontWeight: '600', color: C.text, fontVariant: ['tabular-nums'] }}>
                  {weightText(h.weight)}
                </Text>
                <View style={{ width: 78, alignItems: 'flex-end' }}>
                  <ChangeBadge change={h.change} delta={h.sharesDelta} />
                </View>
              </Pressable>
            </View>
          ))}
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <Card style={{ marginTop: 12 }} pad={0}>
          <InfoRow k="구루들이 보고한 금액 합계" v={s.totalValueLabel} />
          <View style={styles.rule} />
          <InfoRow k="이번 분기 매수·확대" v={`${bought.length}명`} tone={C.greenBright} />
          <View style={styles.rule} />
          <InfoRow k="이번 분기 매도·축소" v={`${sold.length}명`} tone={C.redBright} />
          <View style={styles.rule} />
          <InfoRow k="보유 유지" v={`${held.length}명`} />
        </Card>
      </View>

      <Disclaimer />
    </ScrollView>
  );
}

function InfoRow({ k, v, tone }: { k: string; v: string; tone?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 16 }}>
      <Text style={[T.bodySm, { flex: 1, fontSize: 12.5 }]}>{k}</Text>
      <Text style={{ fontSize: 13, fontWeight: '700', color: tone ?? C.text, fontVariant: ['tabular-nums'] }}>{v}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  nav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: S.screenX,
    paddingTop: 14,
    paddingBottom: 10,
  },
  sectorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: S.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  th: { fontSize: 10, letterSpacing: 0.4, fontWeight: '600', color: C.textFaint },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 16 },
  rule: { height: S.rule, backgroundColor: C.border },
});

function classLabel(t: string): string {
  const k = (t ?? '').toUpperCase();
  if (k.startsWith('COM')) return '보통주';
  if (k.includes('ADS') || k.includes('ADR')) return 'ADR';
  if (k.includes('ETF')) return 'ETF';
  if (k.includes('CL A')) return 'A종 보통주';
  return t || '보통주';
}
