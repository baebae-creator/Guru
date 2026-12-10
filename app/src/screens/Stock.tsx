import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { ChangeText, Disclaimer, Monogram, Rule } from '../components/UI';
import { compactName, stockByCusip, weightText } from '../data';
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
  const buys = s.holders.filter((h) => h.change === 'new' || h.change === 'increase').length;
  const sells = s.holders.filter((h) => h.change === 'decrease').length;

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
      <View style={styles.nav}>
        <Pressable onPress={back} hitSlop={8}>
          <Text style={styles.navText}>‹ 뒤로</Text>
        </Pressable>
        <Pressable onPress={() => toggleWatch(s.cusip)} hitSlop={8}>
          <Text style={[styles.navText, { color: watched ? C.navy : C.ink }]}>
            {watched ? '관심 종목 ✓' : '관심 종목에 추가'}
          </Text>
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <Text style={T.micro}>{s.ticker ?? s.cusip}</Text>
        <Text style={[T.display, { marginTop: 8 }]}>{compactName(s.issuer)}</Text>
        <Text style={[T.meta, { marginTop: 6 }]}>
          {s.ticker ? `${s.ticker} · ` : ''}
          {s.titleOfClass ? classLabel(s.titleOfClass) : '보통주'} · CUSIP {s.cusip}
        </Text>

        <View style={styles.summary}>
          <View style={{ flex: 1 }}>
            <Text style={[T.num, { fontSize: 26 }]}>{s.holderCount}명</Text>
            <Text style={[T.meta, { marginTop: 2 }]}>구루 보유 중</Text>
          </View>
          <View style={styles.vRule} />
          <View style={{ flex: 1 }}>
            <Text style={[T.num, { fontSize: 26, color: C.navy }]}>{buys}명</Text>
            <Text style={[T.meta, { marginTop: 2 }]}>이번 분기 매수·확대</Text>
          </View>
          <View style={styles.vRule} />
          <View style={{ flex: 1 }}>
            <Text style={[T.num, { fontSize: 26, color: C.inkMute }]}>{sells}명</Text>
            <Text style={[T.meta, { marginTop: 2 }]}>매도·축소</Text>
          </View>
        </View>
        <Rule />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11 }}>
          <Text style={T.meta}>구루들이 보고한 금액 합계</Text>
          <Text style={[T.bodySm, { color: C.ink }]}>{s.totalValueLabel}</Text>
        </View>
        <Rule />

        <Text style={[T.micro, { marginTop: 24 }]}>보유 구루 · 비중 순</Text>
        <View style={[styles.tableHead, { marginTop: 10 }]}>
          <Text style={[styles.th, { flex: 1 }]}>구루</Text>
          <Text style={[styles.th, { width: 62, textAlign: 'right' }]}>비중</Text>
          <Text style={[styles.th, { width: 74, textAlign: 'right' }]}>분기 변동</Text>
        </View>
        <Rule />
        {s.holders.map((h) => (
          <View key={h.guruId}>
            <Pressable style={styles.row} onPress={() => go({ name: 'guru', id: h.guruId })}>
              <Monogram name={h.nameKo} size={32} />
              <View style={{ flex: 1, marginLeft: 11 }}>
                <Text style={[T.body, { fontSize: 13.5, fontWeight: '600' }]}>{h.nameKo}</Text>
                <Text style={[T.meta, { marginTop: 2 }]}>{h.fundShort}</Text>
              </View>
              <Text style={[T.numSm, { width: 62, textAlign: 'right', fontSize: 14 }]}>
                {weightText(h.weight)}
              </Text>
              <View style={{ width: 74, alignItems: 'flex-end' }}>
                <ChangeText change={h.change} delta={h.sharesDelta} />
              </View>
            </Pressable>
            <Rule />
          </View>
        ))}
      </View>

      <Disclaimer />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  nav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: S.screenX,
    paddingTop: 14,
    paddingBottom: 12,
  },
  navText: { fontSize: 12.5, color: C.ink, letterSpacing: 0.2 },
  summary: { flexDirection: 'row', marginTop: 20, marginBottom: 4 },
  vRule: { width: S.rule, backgroundColor: C.rule, marginVertical: 2 },
  tableHead: { flexDirection: 'row', paddingBottom: 6 },
  th: { fontSize: 9.5, letterSpacing: 0.8, color: C.inkFaint },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11 },
});

function classLabel(t: string): string {
  const k = t.toUpperCase();
  if (k.startsWith('COM')) return '보통주';
  if (k.includes('ADS') || k.includes('ADR')) return 'ADR';
  if (k.includes('ETF')) return 'ETF';
  if (k.includes('CL A')) return 'A종 보통주';
  return t;
}
