import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Btn, ChangeText, Disclaimer, Monogram, Rule, TopTabs } from '../components/UI';
import { compactName, guruById, money, num, weightText } from '../data';
import { useStore } from '../store';
import type { Route } from '../nav';
import type { Holding } from '../types';

type TabKey = 'trades' | 'top' | 'sold';

export function GuruScreen({ id, go, back }: { id: string; go: (r: Route) => void; back: () => void }) {
  const g = guruById(id);
  const { isFollowing, toggleFollow, openPro, pro } = useStore();
  const [tab, setTab] = useState<TabKey>('trades');

  const trades = useMemo(() => {
    if (!g) return [] as Holding[];
    return [...g.holdings]
      .filter((h) => h.change !== 'unchanged')
      .sort((a, b) => {
        const w = (h: Holding) => Math.abs((h.sharesDelta ?? 0)) * h.weight;
        return w(b) - w(a);
      });
  }, [g]);

  if (!g) {
    return (
      <View style={{ padding: S.screenX }}>
        <Text style={T.body}>구루 정보를 찾지 못했습니다.</Text>
      </View>
    );
  }

  const following = isFollowing(g.id);
  const r = g.return13f;
  const shownWeight = g.holdings.reduce((s, h) => s + h.weight, 0);

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
      <View style={styles.nav}>
        <Pressable onPress={back} hitSlop={8}>
          <Text style={styles.navText}>‹ 뒤로</Text>
        </Pressable>
        <Pressable onPress={() => (pro ? go({ name: 'settings' }) : openPro('alerts'))} hitSlop={8}>
          <Text style={styles.navText}>{pro ? '알림 설정' : '알림'}</Text>
        </Pressable>
      </View>

      <View style={styles.head}>
        <Monogram name={g.nameKo} fund={g.fundShort} size={78} tone="ink" />
        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text style={T.h1}>{g.nameKo}</Text>
          <Text style={[T.meta, { marginTop: 5 }]} numberOfLines={2}>
            {g.fund} · 랭킹 {g.rank}위
          </Text>
          <Text style={[T.meta, { marginTop: 2 }]}>{g.nameEn}</Text>
        </View>
      </View>

      <View style={{ paddingHorizontal: S.screenX, marginTop: 16 }}>
        <Btn
          label={following ? '팔로잉' : '팔로우'}
          variant={following ? 'outline' : 'solid'}
          onPress={() => toggleFollow(g.id)}
        />
        <Text style={[T.meta, { textAlign: 'center', marginTop: 7 }]}>
          {following
            ? '이 구루의 새 13F가 나오면 알려 드립니다'
            : pro
              ? '팔로우하면 이 구루의 매매 변동을 모아 봅니다'
              : '무료 버전은 구루 1명까지 팔로우할 수 있습니다'}
        </Text>
      </View>

      <Rule style={{ marginHorizontal: S.screenX, marginTop: 18 }} />
      <View style={styles.stats}>
        <Stat label="13F 포트폴리오" value={g.totalValueLabel ?? money(g.totalValue)} />
        <View style={styles.vRule} />
        <Stat label="공시 종목" value={g.positionCount ? num(g.positionCount) : '—'} />
        <View style={styles.vRule} />
        <Stat label="기준일" value={g.reportDate ? g.reportDate.slice(2).replace(/-/g, '.') : '—'} />
      </View>
      <Rule style={{ marginHorizontal: S.screenX }} />

      <View style={{ paddingHorizontal: S.screenX }}>
        <Text style={[T.micro, { marginTop: 22 }]}>수익률</Text>
        <View style={{ marginTop: 10 }}>
          <ReturnRow
            label="공개 연평균"
            sub={g.cagrPeriod ?? '기간 미상'}
            value={g.cagr == null ? '—' : `${g.cagr}%`}
            strong
          />
          <Rule />
          <ReturnRow
            label="13F 상위 보유 · 1년"
            sub={r?.oneYear == null ? '보유 종목 가격 미확보' : `포트폴리오의 ${(r.coverageOneYear * 100).toFixed(0)}%만 가격 반영`}
            value={r?.oneYear == null ? '—' : `${r.oneYear > 0 ? '+' : ''}${r.oneYear}%`}
          />
          <Rule />
          <ReturnRow
            label="13F 상위 보유 · 이번 분기"
            sub="6월 말 → 9월 말"
            value={r?.quarter == null ? '—' : `${r.quarter > 0 ? '+' : ''}${r.quarter}%`}
          />
          <Rule />
        </View>
        {g.cagrBasis ? (
          <Text style={[T.meta, { marginTop: 10 }]}>
            공개 연평균은 {g.cagrBasis}입니다. 13F 계산값은 상위 {g.holdingsShown ?? g.holdings.length}종목(포트폴리오의
            {(shownWeight * 100).toFixed(0)}%) 중 가격을 확인한 부분을 금액 비중으로 가중한 추정치입니다.
          </Text>
        ) : (
          <Text style={[T.meta, { marginTop: 10 }]}>
            이 구루의 공개 연평균 수익률은 널리 확정된 값이 없어 13F 계산값으로 순위를 정합니다.
          </Text>
        )}

        {g.note ? (
          <View style={styles.note}>
            <Text style={{ fontSize: 11.5, lineHeight: 17, color: C.inkMute }}>{g.note}</Text>
          </View>
        ) : null}
        {g.dataNote ? (
          <View style={styles.note}>
            <Text style={{ fontSize: 11.5, lineHeight: 17, color: C.inkMute }}>{g.dataNote}</Text>
          </View>
        ) : null}

        <View style={{ marginTop: 20 }}>
          <TopTabs
            tabs={[
              { key: 'trades', label: '최근 매매' },
              { key: 'top', label: '보유 상위' },
              ...(g.soldOut && g.soldOut.length ? [{ key: 'sold' as TabKey, label: '전량 매도' }] : []),
            ]}
            value={tab}
            onChange={setTab}
          />
        </View>
        <Rule />
        {g.holdings.length === 0 ? (
          <Text style={[T.meta, { paddingVertical: 20 }]}>
            13F 공시가 없어 보유 종목을 표시할 수 없습니다.
          </Text>
        ) : tab === 'sold' ? (
          (g.soldOut ?? []).map((s, i) => (
            <View key={`${s.cusip}-${i}`}>
              <View style={styles.holdRow}>
                <View style={{ width: 58 }}>
                  <Text style={[T.bodySm, { color: C.ink, fontWeight: '700' }]}>{s.titleOfClass || '—'}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[T.body, { fontSize: 13.5 }]} numberOfLines={1}>
                    {compactName(s.issuer)}
                  </Text>
                  <Text style={[T.meta, { marginTop: 2 }]}>지난 분기 {money(s.prevValue)}</Text>
                </View>
                <ChangeText change="sold" />
              </View>
              <Rule />
            </View>
          ))
        ) : (
          (tab === 'trades' && trades.length > 0 ? trades : g.holdings).slice(0, 20).map((h, i) => (
            <View key={`${h.cusip}-${i}`}>
              <Pressable
                style={styles.holdRow}
                onPress={() => go({ name: 'stock', cusip: h.cusip })}
              >
                <View style={{ width: 58 }}>
                  <Text style={[T.bodySm, { color: C.ink, fontWeight: '700' }]} numberOfLines={1}>
                    {h.ticker ?? '—'}
                  </Text>
                  <Text style={{ fontSize: 10, color: C.inkFaint, marginTop: 1 }}>{h.titleOfClass || ''}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[T.body, { fontSize: 13.5 }]} numberOfLines={1}>
                    {compactName(h.issuer)}
                  </Text>
                  <Text style={[T.meta, { marginTop: 2 }]}>
                    비중 {weightText(h.weight)} · {money(h.value)}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <ChangeText change={h.change} delta={h.sharesDelta} />
                  <Text style={{ fontSize: 10, color: C.inkFaint, marginTop: 3 }}>
                    {(h.shares / 1e6).toFixed(1)}M주
                  </Text>
                </View>
              </Pressable>
              <Rule />
            </View>
          ))
        )}
        {tab === 'trades' && trades.length === 0 && g.holdings.length > 0 ? (
          <Text style={[T.meta, { paddingVertical: 16 }]}>이번 분기 변동이 보고되지 않았습니다.</Text>
        ) : null}
        {g.holdingsTotal && g.holdingsTotal > g.holdings.length ? (
          <Text style={[T.meta, { marginTop: 12 }]}>
            전체 {g.holdingsTotal}개 종목 중 상위 {g.holdings.length}개를 표시합니다.
          </Text>
        ) : null}
      </View>

      <Disclaimer />
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, paddingVertical: 14, paddingHorizontal: 2 }}>
      <Text style={{ fontSize: 9.5, letterSpacing: 0.7, color: C.inkFaint }}>{label}</Text>
      <Text style={[T.numSm, { marginTop: 4, fontSize: 15 }]}>{value}</Text>
    </View>
  );
}

function ReturnRow({
  label,
  sub,
  value,
  strong,
}: {
  label: string;
  sub: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View style={styles.returnRow}>
      <View style={{ flex: 1 }}>
        <Text style={[T.body, { fontSize: 13.5, fontWeight: strong ? '700' : '400' }]}>{label}</Text>
        <Text style={[T.meta, { marginTop: 2 }]}>{sub}</Text>
      </View>
      <Text style={[T.num, { fontSize: strong ? 21 : 18, color: strong ? C.ink : C.navy }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  nav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: S.screenX,
    paddingTop: 14,
    paddingBottom: 10,
  },
  navText: { fontSize: 12.5, color: C.ink, letterSpacing: 0.2 },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.screenX, paddingTop: 8 },
  stats: { flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: S.screenX },
  vRule: { width: S.rule, backgroundColor: C.rule, marginVertical: 12 },
  returnRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13 },
  note: {
    marginTop: 12,
    borderLeftWidth: 2,
    borderLeftColor: C.gold,
    paddingLeft: 10,
    paddingVertical: 2,
  },
  holdRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 10 },
});
