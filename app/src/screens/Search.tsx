import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { C, S, T } from '../theme';
import {
  Avatar,
  Card,
  Disclaimer,
  Empty,
  IconButton,
  Pill,
  SectionTitle,
  TickerBadge,
} from '../components/UI';
import { Icon } from '../components/Icon';
import { compactName, data, rankedGurus, searchStocks, topByHolders } from '../data';
import { sectorOf } from '../data/sectors';
import { useStore } from '../store';
import type { Route } from '../nav';

export function SearchScreen({ go }: { go: (r: Route) => void }) {
  const { submitSearch, removeRecent, recent, pro, searchesLeft, openPro, isWatched, toggleWatch } = useStore();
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
      (g) => g.nameKo.includes(query) || g.nameEn.toLowerCase().includes(q) || g.fund.toLowerCase().includes(q),
    );
  }, [query]);
  const leaders = topByHolders(5);

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
      <View style={{ paddingHorizontal: S.screenX, paddingTop: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={T.display}>종목 검색</Text>
          <IconButton name="bell" onPress={() => go({ name: 'settings' })} accessibilityLabel="알림" />
        </View>

        <View style={styles.field}>
          <Icon name="search" size={18} color={C.textSub} strokeWidth={2} />
          <TextInput
            value={text}
            onChangeText={(v) => {
              setText(v);
              if (!v) setQuery('');
            }}
            onSubmitEditing={() => run(text)}
            placeholder="엔비디아, NVDA, 버핏"
            placeholderTextColor={C.textFaint}
            style={styles.input}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel="종목 검색"
          />
          {text ? (
            <Pressable
              onPress={() => {
                setText('');
                setQuery('');
              }}
              hitSlop={8}
              accessibilityLabel="입력 지우기"
            >
              <Icon name="close" size={16} color={C.textFaint} strokeWidth={2.2} />
            </Pressable>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
          <Text style={[T.meta, { fontSize: 11.5 }]}>
            {pro ? 'Pro · 검색 제한 없음' : searchesLeft > 0 ? `무료 검색 ${searchesLeft}회 남음 · 하루 2회` : '무료 검색을 다 썼습니다 · 하루 2회'}
          </Text>
          {!pro ? (
            <Pressable onPress={() => openPro('search')} hitSlop={6}>
              <Text style={{ fontSize: 11.5, color: C.greenBright, fontWeight: '700' }}>무제한으로 →</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {!query ? (
        <>
          {recent.length > 0 ? (
            <View style={{ paddingHorizontal: S.screenX }}>
              <SectionTitle label="RECENT SEARCHES · 최근 검색" />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {recent.map((r) => (
                  <View key={r} style={styles.chip}>
                    <Pressable onPress={() => { setText(r); run(r); }} hitSlop={4}>
                      <Text style={{ fontSize: 12.5, color: C.text, fontWeight: '600' }}>{r}</Text>
                    </Pressable>
                    <Pressable onPress={() => removeRecent(r)} hitSlop={8} accessibilityLabel={`${r} 지우기`}>
                      <Icon name="close" size={13} color={C.textFaint} strokeWidth={2.2} />
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <View style={{ paddingHorizontal: S.screenX }}>
            <SectionTitle label="구루가 가장 많이 가진 종목" />
            <Card pad={0}>
              {leaders.map((s, i) => {
                const watched = isWatched(s.cusip);
                return (
                  <View key={s.cusip}>
                    {i > 0 ? <View style={[styles.rowRule, { marginLeft: 62 }]} /> : null}
                    <View style={styles.row}>
                      <Pressable
                        style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                        onPress={() => go({ name: 'stock', cusip: s.cusip })}
                        accessibilityLabel={`${compactName(s.issuer)} 종목`}
                      >
                        <TickerBadge ticker={s.ticker} sector={sectorOf(s.ticker, s.issuer)} size={34} />
                        <View style={{ flex: 1, marginLeft: 11 }}>
                          <Text style={[T.h3, { fontSize: 14 }]} numberOfLines={1}>
                            {compactName(s.issuer)}
                          </Text>
                          <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]}>
                            {s.ticker ?? '—'} · {s.holderCount}명 보유
                          </Text>
                        </View>
                      </Pressable>
                      <Pressable
                        onPress={() => toggleWatch(s.cusip)}
                        hitSlop={6}
                        accessibilityLabel={`${compactName(s.issuer)} 관심 종목`}
                        style={[styles.plus, watched && { backgroundColor: C.greenBg, borderColor: 'transparent' }]}
                      >
                        <Icon
                          name={watched ? 'check' : 'plus'}
                          size={15}
                          color={watched ? C.greenBright : C.textSub}
                          strokeWidth={2.3}
                        />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </Card>
          </View>

          <View style={{ paddingHorizontal: S.screenX }}>
            <SectionTitle label="많이 찾는 구루" />
            <Card pad={0}>
              {rankedGurus()
                .slice(0, 4)
                .map((g, i) => (
                  <View key={g.id}>
                    {i > 0 ? <View style={[styles.rowRule, { marginLeft: 62 }]} /> : null}
                    <Pressable
                      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                      onPress={() => go({ name: 'guru', id: g.id })}
                      accessibilityLabel={`${g.nameKo} 상세`}
                    >
                      <Avatar name={g.nameEn || g.nameKo} guruId={g.id} size={38} />
                      <View style={{ flex: 1, marginLeft: 11 }}>
                        <Text style={[T.h3, { fontSize: 14 }]}>{g.nameKo}</Text>
                        <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]} numberOfLines={1}>
                          {g.fund}
                        </Text>
                      </View>
                      <Pill label={g.cagr != null ? `연 ${g.cagr}%` : '13F'} tone={g.cagr != null ? 'green' : 'neutral'} />
                    </Pressable>
                  </View>
                ))}
            </Card>
          </View>
        </>
      ) : (
        <View style={{ paddingHorizontal: S.screenX }}>
          {results.length === 0 && guruHits.length === 0 ? (
            <Empty title="검색 결과가 없습니다" body={`'${query}'와 맞는 종목·구루를 찾지 못했습니다. 티커로 다시 시도해 보세요.`} />
          ) : null}

          {results.length > 0 ? (
            <>
              <SectionTitle label={`COMPANIES · 종목 ${results.length}건`} />
              <Card pad={0}>
                {results.map((s, i) => {
                  const watched = isWatched(s.cusip);
                  return (
                    <View key={s.cusip}>
                      {i > 0 ? <View style={[styles.rowRule, { marginLeft: 62 }]} /> : null}
                      <View style={styles.row}>
                        <Pressable
                          style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                          onPress={() => go({ name: 'stock', cusip: s.cusip })}
                          accessibilityLabel={`${compactName(s.issuer)} 종목`}
                        >
                          <TickerBadge ticker={s.ticker} sector={sectorOf(s.ticker, s.issuer)} size={34} />
                          <View style={{ flex: 1, marginLeft: 11 }}>
                            <Text style={[T.h3, { fontSize: 14 }]} numberOfLines={1}>
                              {compactName(s.issuer)}
                            </Text>
                            <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]} numberOfLines={1}>
                              {s.ticker ?? '—'} · {s.holderCount}명 보유 · 매수 {s.buyers} / 매도 {s.sellers}
                            </Text>
                          </View>
                        </Pressable>
                        <Pressable
                          onPress={() => toggleWatch(s.cusip)}
                          hitSlop={6}
                          accessibilityLabel={`${compactName(s.issuer)} 관심 종목`}
                          style={[styles.plus, watched && { backgroundColor: C.greenBg, borderColor: 'transparent' }]}
                        >
                          <Icon
                            name={watched ? 'check' : 'plus'}
                            size={15}
                            color={watched ? C.greenBright : C.textSub}
                            strokeWidth={2.3}
                          />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </Card>
            </>
          ) : null}

          {guruHits.length > 0 ? (
            <>
              <SectionTitle label={`GURUS · 구루 ${guruHits.length}명`} />
              <Card pad={0}>
                {guruHits.map((g, i) => (
                  <View key={g.id}>
                    {i > 0 ? <View style={[styles.rowRule, { marginLeft: 62 }]} /> : null}
                    <Pressable
                      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                      onPress={() => go({ name: 'guru', id: g.id })}
                      accessibilityLabel={`${g.nameKo} 상세`}
                    >
                      <Avatar name={g.nameEn || g.nameKo} guruId={g.id} size={38} />
                      <View style={{ flex: 1, marginLeft: 11 }}>
                        <Text style={[T.h3, { fontSize: 14 }]}>{g.nameKo}</Text>
                        <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]}>
                          {g.fundShort} · 랭킹 {g.rank}위
                        </Text>
                      </View>
                      <Pill label={g.cagr != null ? `공개 ${g.cagr}%` : '13F'} tone={g.cagr != null ? 'green' : 'neutral'} />
                    </Pressable>
                  </View>
                ))}
              </Card>
            </>
          ) : null}
        </View>
      )}

      <Text style={[T.meta, { paddingHorizontal: S.screenX, paddingTop: 18, fontSize: 11.5 }]}>
        {data.stocks.length}개 종목 · {data.gurusWithData}개 펀드 13F 기준
      </Text>
      <Disclaimer />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: S.pill,
    paddingHorizontal: 14,
    height: 46,
    marginTop: 16,
  },
  input: {
    flex: 1,
    minWidth: 0,
    outlineWidth: 0,
    outlineStyle: 'none',
    fontSize: 14,
    color: C.text,
    paddingVertical: 0,
  } as object,
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: C.surfaceAlt,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: S.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 14 },
  rowRule: { height: S.rule, backgroundColor: C.border },
  plus: {
    width: 30,
    height: 30,
    borderRadius: S.pill,
    borderWidth: 1,
    borderColor: C.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
