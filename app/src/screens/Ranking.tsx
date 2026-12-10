import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, F, S, T } from '../theme';
import { Disclaimer, Monogram, Rule, TopTabs } from '../components/UI';
import { data, rankedGurus } from '../data';
import { useStore } from '../store';
import type { Route } from '../nav';

type Mode = 'cagr' | '13f';

export function RankingScreen({ go }: { go: (r: Route) => void }) {
  const [mode, setMode] = useState<Mode>('cagr');
  const { follows } = useStore();
  const gurus = rankedGurus();
  const withCagr = gurus.filter((g) => g.cagr != null);
  const noCagr = gurus.filter((g) => g.cagr == null);
  const list = mode === 'cagr' ? [...gurus] : [...gurus].sort((a, b) => {
    const av = a.return13f?.oneYear ?? -999;
    const bv = b.return13f?.oneYear ?? -999;
    return bv - av;
  });

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
      <View style={styles.top}>
        <Text style={T.micro}>SEC 13F · {data.latestReportDate}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <Text style={[T.display, { marginTop: 10 }]}>구루 랭킹</Text>
          <Text style={[T.meta, { marginBottom: 8 }]}>{gurus.length}명</Text>
        </View>
        <Text style={[T.bodySm, { marginTop: 6 }]}>
          {mode === 'cagr'
            ? '역사상 공개된 연평균 수익률 순입니다. 기간이 달라 같은 잣대는 아닙니다.'
            : '13F에 공시된 상위 보유 종목을 금액 비중으로 가중한 최근 1년 가격 수익률입니다. 표본은 펀드 포트폴리오에서 가격을 확인한 비중입니다.'}
        </Text>
        <View style={{ marginTop: 14 }}>
          <TopTabs
            tabs={[
              { key: 'cagr', label: '공개 연평균' },
              { key: '13f', label: '13F 계산 1년' },
            ]}
            value={mode}
            onChange={setMode}
          />
        </View>
        <Rule style={{ marginTop: 0 }} />
      </View>

      {list.map((g, i) => {
        const r = g.return13f;
        const main = mode === 'cagr' ? g.cagr : r?.oneYear;
        const sub =
          mode === 'cagr'
            ? r?.oneYear != null
              ? `13F ${r.oneYear > 0 ? '+' : ''}${r.oneYear}% · 1년`
              : g.no13f
                ? '13F 공시 없음'
                : '13F 계산 불가'
            : r?.oneYear == null
              ? g.no13f
                ? '13F 공시 없음'
                : '13F 계산 불가'
              : `공개 ${g.cagr != null ? `${g.cagr}%` : '미공개'} · 표본 ${(r.coverageOneYear * 100).toFixed(0)}%`;
        const isFollow = follows.includes(g.id);
        return (
          <View key={g.id}>
            <Pressable style={styles.row} onPress={() => go({ name: 'guru', id: g.id })}>
              <View style={{ width: 30 }}>
                <Text style={[styles.rank, { color: i < 3 ? C.gold : C.inkFaint }]}>
                  {String(i + 1).padStart(2, '0')}
                </Text>
              </View>
              <Monogram name={g.nameKo} size={42} tone={i === 0 ? 'ink' : 'paper'} />
              <View style={{ flex: 1, marginLeft: 13 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                  <Text style={[T.h3, { fontSize: 15 }]} numberOfLines={1}>
                    {g.nameKo}
                  </Text>
                  <Text
                    style={{ fontSize: 10.5, color: C.inkFaint, flexShrink: 1 }}
                    numberOfLines={1}
                  >
                    {g.fundShort}
                  </Text>
                  {isFollow ? (
                    <View style={styles.followTag}>
                      <Text style={{ fontSize: 9, letterSpacing: 0.6, color: C.navy }}>팔로잉</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[T.meta, { marginTop: 3 }]} numberOfLines={1}>
                  {mode === 'cagr' ? `${g.cagrPeriod ?? '기간 미상'} · ${sub}` : sub}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', minWidth: 68 }}>
                <Text style={[T.num, { fontSize: main == null ? 15 : 20 }]}>
                  {main == null ? '—' : mode === 'cagr' ? `${main}%` : `${main > 0 ? '+' : ''}${main}%`}
                </Text>
                <Text style={{ fontSize: 9.5, letterSpacing: 0.5, color: C.inkFaint, marginTop: 2 }}>
                  {mode === 'cagr' ? '연평균' : '최근 1년'}
                </Text>
              </View>
            </Pressable>
            <Rule />
          </View>
        );
      })}

      <View style={styles.foot}>
        <Text style={T.meta}>
          공개 연평균 {withCagr.length}명 · 13F 계산 {gurus.filter((g) => g.return13f?.oneYear != null).length}명
          {noCagr.length > 0 ? ` · 공개 수익률 미공개 ${noCagr.length}명은 13F 계산값으로 줄을 세웁니다.` : ''}
        </Text>
        <Text style={[T.meta, { marginTop: 8 }]}>
          짐 사이먼스의 13F에는 메달리온 펀드가 아니라 르네상스의 다른 펀드 보유 종목이 나옵니다.
        </Text>
      </View>
      <Disclaimer />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: S.screenX, paddingTop: 18 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: S.screenX },
  rank: { fontFamily: F.serifBold, fontSize: 13 },
  followTag: { borderWidth: 1, borderColor: C.navySoft, paddingHorizontal: 4, paddingVertical: 1 },
  foot: { paddingHorizontal: S.screenX, paddingTop: 16 },
});
