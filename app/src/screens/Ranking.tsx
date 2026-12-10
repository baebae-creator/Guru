import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Avatar, Card, Disclaimer, Pill, SegmentedPills } from '../components/UI';
import { data, rankedGurus } from '../data';
import { useStore } from '../store';
import type { Route } from '../nav';
import type { Guru } from '../types';

type Mode = 'cagr' | 'y1' | 'q';
type Filter = 'all' | '13f' | 'form4';

function compactUsd(v: number | null | undefined): string {
  if (v == null) return '—';
  if (v >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(0)}M`;
  return `$${v.toFixed(0)}`;
}

export function RankingScreen({ go }: { go: (r: Route) => void }) {
  const [mode, setMode] = useState<Mode>('cagr');
  const [filter, setFilter] = useState<Filter>('all');
  const { follows } = useStore();
  const gurus = rankedGurus();

  const f13 = useMemo(() => gurus.filter((g) => g.kind !== 'form4'), [gurus]);
  const f4g = useMemo(() => gurus.filter((g) => g.form4), [gurus]);

  const value = (g: Guru): number | null => {
    if (mode === 'cagr') return g.cagr;
    if (mode === 'y1') return g.return13f?.oneYear ?? null;
    return g.return13f?.quarter ?? null;
  };

  const list = useMemo(() => {
    if (filter === 'form4') {
      return [...f4g].sort((a, b) => (b.form4?.marketValue ?? -1) - (a.form4?.marketValue ?? -1));
    }
    const src = filter === '13f' ? f13 : [...f13, ...f4g.filter((g) => g.kind === 'form4')];
    return [...src].sort((a, b) => {
      const av = value(a);
      const bv = value(b);
      if (av == null && bv == null) return a.rank - b.rank;
      if (av == null) return 1;
      if (bv == null) return -1;
      return bv - av;
    });
  }, [filter, mode, f13, f4g]);

  const withCagr = gurus.filter((g) => g.cagr != null);
  const noCagr = gurus.filter((g) => g.cagr == null && g.kind !== 'form4');
  const noData = f13.filter((g) => g.return13f?.oneYear == null).length;

  const unit = mode === 'cagr' ? '연평균' : mode === 'y1' ? '최근 1년' : '이번 분기';

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
      <View style={styles.top}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <Text style={T.display}>구루 랭킹</Text>
          <Pill label={`${gurus.length}명`} tone="neutral" size="md" />
        </View>
        <Text style={[T.micro, { marginTop: 8 }]}>
          SEC 13F {f13.length}명 · Form 4 {f4g.length}명 · {data.latestReportDate}
        </Text>

        <View style={{ marginTop: 14 }}>
          <SegmentedPills
            tabs={[
              { key: 'all', label: `전체 ${gurus.length}` },
              { key: '13f', label: `13F ${f13.length}` },
              { key: 'form4', label: `Form 4 ${f4g.length}` },
            ]}
            value={filter}
            onChange={setFilter}
          />
        </View>

        {filter !== 'form4' ? (
          <View style={{ marginTop: 10 }}>
            <SegmentedPills
              tabs={[
                { key: 'cagr', label: '공개 연평균' },
                { key: 'y1', label: '13F 1년' },
                { key: 'q', label: '분기' },
              ]}
              value={mode}
              onChange={setMode}
            />
          </View>
        ) : null}

        <Text style={[T.meta, { marginTop: 10, fontSize: 11.5 }]}>
          {filter === 'form4'
            ? 'SEC Form 4에 신고된 내부자 보유 지분 가치 순입니다. Form 4는 변동 공시라 전체 지분이 아닐 수 있습니다.'
            : mode === 'cagr'
              ? '역사상 공개된 연평균 수익률 순입니다. 기간이 달라 같은 잣대는 아닙니다.'
              : mode === 'y1'
                ? '13F 상위 보유 종목을 금액 비중으로 가중한 최근 1년 가격 수익률입니다.'
                : '6월 말 → 9월 말, 13F 상위 보유 종목의 분기 가격 수익률입니다.'}
        </Text>
      </View>

      <View style={{ paddingHorizontal: S.screenX, paddingTop: 14, gap: 8 }}>
        {list.map((g, i) => {
          const isF4 = filter === 'form4' || g.kind === 'form4';
          const f4v = g.form4?.marketValue ?? null;
          const main = isF4 ? f4v ?? null : value(g);
          const r = g.return13f;
          const sub = isF4
            ? `${g.form4?.relationship ?? '내부자'}`
            : mode === 'cagr'
              ? `${g.cagrPeriod ?? '기간 미상'}`
              : r == null
                ? '13F 계산 불가'
                : `표본 ${((mode === 'y1' ? r.coverageOneYear : r.coverageQuarter) * 100).toFixed(0)}%`;
          const isFollow = follows.includes(g.id);
          const medal = i === 0 ? C.amber : i === 1 ? '#CBD5E1' : i === 2 ? '#B45309' : C.textFaint;
          const mainColor = isF4 ? C.text : main == null ? C.textFaint : main >= 0 ? C.greenBright : C.redBright;
          return (
            <Pressable
              key={g.id}
              onPress={() => go({ name: 'guru', id: g.id })}
              accessibilityLabel={`${g.nameKo} 상세`}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}
            >
              <View style={{ width: 20 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: medal, fontVariant: ['tabular-nums'] }}>
                  {i + 1}
                </Text>
              </View>
              <Avatar name={g.nameEn || g.nameKo} guruId={g.id} size={42} />
              <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[T.h3, { fontSize: 14.5, flexShrink: 1 }]} numberOfLines={1}>
                    {g.nameKo}
                  </Text>
                  {isF4 && filter !== 'form4' ? <Pill label="FORM 4" tone="amber" /> : null}
                  {isFollow ? <Pill label="팔로잉" tone="green" /> : null}
                </View>
                <Text style={[T.meta, { marginTop: 3, fontSize: 11.5 }]} numberOfLines={1}>
                  {g.fundShort} · {sub}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', minWidth: 70 }}>
                <Text
                  style={{
                    fontSize: 20,
                    fontWeight: '700',
                    color: mainColor,
                    fontVariant: ['tabular-nums'],
                    letterSpacing: -0.4,
                  }}
                >
                  {isF4
                    ? compactUsd(main)
                    : main == null
                      ? '—'
                      : `${main > 0 ? '+' : ''}${main}%`}
                </Text>
                <Text style={{ fontSize: 10, color: C.textFaint, marginTop: 2 }}>
                  {isF4 ? '보유 지분' : unit}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.foot}>
        <Text style={[T.meta, { fontSize: 11.5 }]}>
          공개 연평균 {withCagr.length}명 · 13F 계산 {f13.filter((g) => g.return13f?.oneYear != null).length}명
          {noData > 0 ? ` · 13F 계산 불가 ${noData}명` : ''} · Form 4 {f4g.length}명
        </Text>
        {noCagr.length > 0 ? (
          <Text style={[T.meta, { marginTop: 6, fontSize: 11.5 }]}>
            공개 수익률이 없는 {noCagr.length}명은 13F 계산값으로 줄을 세웁니다.
          </Text>
        ) : null}
        <Text style={[T.meta, { marginTop: 6, fontSize: 11.5 }]}>
          젠슨 황은 NVIDIA 13F와 개인 Form 4에 함께 있어 13F 32명 + Form 4 8명 = 39명입니다.
        </Text>
        <Text style={[T.meta, { marginTop: 6, fontSize: 11.5 }]}>
          Form 4는 내부자가 자기 회사 주식을 사고팔 때 제출하는 공시입니다. 13F 펀드가 없는 창업자·CEO의
          보유·거래를 보여 주며, 13F와 같은 잣대로 비교할 수는 없습니다.
        </Text>
      </View>
      <Disclaimer />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: S.screenX, paddingTop: 18 },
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
  foot: { paddingHorizontal: S.screenX, paddingTop: 16 },
});
