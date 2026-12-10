import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { C, F, S, T } from '../theme';
import { Disclaimer, Empty, Monogram, Rule, SectionHead } from '../components/UI';
import { compactName, data, rankedGurus, searchStocks, topByHolders } from '../data';
import { useStore } from '../store';
import type { Route } from '../nav';

export function SearchScreen({ go }: { go: (r: Route) => void }) {
  const { submitSearch, recent, pro, searchesLeft, openPro } = useStore();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');

  const run = (q: string) => {
    const v = q.trim();
    if (!v) return;
    if (submitSearch(v) === 'limit') return;
    setQuery(v);
  };

  const results = useMemo(() => (query ? searchStocks(query, 24) : []), [query]);
  const guruHits = useMemo(() => {
    if (!query) return [];
    const q = query.toLowerCase();
    return rankedGurus().filter(
      (g) => g.nameKo.includes(query) || g.fund.toLowerCase().includes(q) || g.nameEn.toLowerCase().includes(q),
    );
  }, [query]);
  const leaders = topByHolders(5);

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
      <View style={{ paddingHorizontal: S.screenX, paddingTop: 18 }}>
        <Text style={T.micro}>티커 · 종목명 · 구루 이름</Text>
        <Text style={[T.display, { marginTop: 10 }]}>종목 검색</Text>

        <View style={styles.field}>
          <TextInput
            value={text}
            onChangeText={(v) => {
              setText(v);
              if (!v) setQuery('');
            }}
            onSubmitEditing={() => run(text)}
            placeholder="엔비디아, NVDA, 버핏"
            placeholderTextColor={C.inkFaint}
            style={styles.input}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel="종목 검색"
          />
          <Pressable onPress={() => run(text)} hitSlop={8} style={{ paddingLeft: 12, paddingBottom: 6 }}>
            <Text style={{ fontSize: 12.5, color: C.navy, fontWeight: '700', letterSpacing: 0.3 }}>검색</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
          <Text style={T.meta}>
            {pro ? 'Pro · 검색 제한 없음' : `무료 검색 ${searchesLeft}회 남음 · 하루 2회`}
          </Text>
          {!pro ? (
            <Text style={[T.meta, { color: C.navy, fontWeight: '600' }]} onPress={() => openPro('search')}>
              무제한으로 →
            </Text>
          ) : null}
        </View>
      </View>

      {!query ? (
        <>
          {recent.length > 0 ? (
            <View style={{ paddingHorizontal: S.screenX }}>
              <SectionHead label="최근 검색" />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingBottom: 4 }}>
                {recent.map((r) => (
                  <Pressable key={r} onPress={() => { setText(r); run(r); }}>
                    <Text style={styles.chipText}>{r}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <View style={{ paddingHorizontal: S.screenX }}>
            <SectionHead label="구루가 가장 많이 가진 종목" />
            <Rule />
            {leaders.map((s, i) => (
              <View key={s.cusip}>
                <Pressable style={styles.row} onPress={() => go({ name: 'stock', cusip: s.cusip })}>
                  <Text style={[styles.rank, { color: i < 3 ? C.gold : C.inkFaint }]}>
                    {String(i + 1).padStart(2, '0')}
                  </Text>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[T.h3, { fontSize: 14.5 }]} numberOfLines={1}>
                      {compactName(s.issuer)}
                    </Text>
                    <Text style={[T.meta, { marginTop: 2 }]}>
                      {s.ticker ?? '—'} · {s.holderCount}명 보유
                    </Text>
                  </View>
                  <Text style={[T.numSm, { color: C.navy }]}>{s.holderCount}명</Text>
                </Pressable>
                <Rule />
              </View>
            ))}
          </View>

          <View style={{ paddingHorizontal: S.screenX }}>
            <SectionHead label="많이 찾는 구루" />
            <Rule />
            {rankedGurus()
              .slice(0, 4)
              .map((g) => (
                <View key={g.id}>
                  <Pressable style={styles.row} onPress={() => go({ name: 'guru', id: g.id })}>
                    <Monogram name={g.nameKo} size={34} />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={[T.h3, { fontSize: 14 }]}>{g.nameKo}</Text>
                      <Text style={[T.meta, { marginTop: 2 }]}>{g.fund}</Text>
                    </View>
                    <Text style={[T.meta]}>{g.cagr != null ? `${g.cagr}%` : '—'}</Text>
                  </Pressable>
                  <Rule />
                </View>
              ))}
          </View>
        </>
      ) : (
        <View style={{ paddingHorizontal: S.screenX }}>
          {results.length === 0 && guruHits.length === 0 ? (
            <Empty title="검색 결과가 없습니다" body={`'${query}'와 맞는 종목·구루를 찾지 못했습니다. 티커로 다시 시도해 보세요.`} />
          ) : null}

          {results.length > 0 ? (
            <>
              <SectionHead label={`종목 ${results.length}건`} />
              <Rule />
              {results.map((s) => (
                <View key={s.cusip}>
                  <Pressable style={styles.row} onPress={() => go({ name: 'stock', cusip: s.cusip })}>
                    <View style={{ width: 62 }}>
                      <Text style={[T.bodySm, { color: C.ink, fontWeight: '700' }]} numberOfLines={1}>
                        {s.ticker ?? '—'}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[T.body, { fontSize: 13.5 }]} numberOfLines={1}>
                        {compactName(s.issuer)}
                      </Text>
                      <Text style={[T.meta, { marginTop: 2 }]}>
                        {s.holderCount}명 보유 · 매수·확대 {s.buyers} / 매도·축소 {s.sellers}
                      </Text>
                    </View>
                    <Text style={[T.numSm, { fontSize: 14, color: C.navy }]}>{s.holderCount}명</Text>
                  </Pressable>
                  <Rule />
                </View>
              ))}
            </>
          ) : null}

          {guruHits.length > 0 ? (
            <>
              <SectionHead label={`구루 ${guruHits.length}명`} />
              <Rule />
              {guruHits.map((g) => (
                <View key={g.id}>
                  <Pressable style={styles.row} onPress={() => go({ name: 'guru', id: g.id })}>
                    <Monogram name={g.nameKo} size={34} />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={[T.h3, { fontSize: 14 }]}>{g.nameKo}</Text>
                      <Text style={[T.meta, { marginTop: 2 }]}>
                        {g.fundShort} · 랭킹 {g.rank}위
                      </Text>
                    </View>
                    <Text style={[T.meta]}>{g.cagr != null ? `공개 ${g.cagr}%` : '—'}</Text>
                  </Pressable>
                  <Rule />
                </View>
              ))}
            </>
          ) : null}
        </View>
      )}

      <Text style={[T.meta, { paddingHorizontal: S.screenX, paddingTop: 18 }]}>
        {data.stocks.length}개 종목 · {data.gurusWithData}개 펀드 13F 기준
      </Text>
      <Disclaimer />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderBottomWidth: 1,
    borderBottomColor: C.ink,
    marginTop: 18,
  },
  input: {
    flex: 1,
    minWidth: 0,
    outlineWidth: 0,
    fontFamily: F.serif,
    fontSize: 19,
    color: C.ink,
    paddingVertical: 6,
    paddingLeft: 0,
  },
  chipText: {
    fontSize: 13,
    color: C.inkSoft,
    textDecorationLine: 'underline',
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13 },
  rank: { fontFamily: F.serifBold, fontSize: 13, width: 26 },
});
