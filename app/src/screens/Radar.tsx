import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, F, S, T } from '../theme';
import { AdSlot, Btn, Disclaimer, Monogram, Rule, SectionHead, ChangeText } from '../components/UI';
import { compactName, data, latestLabel, money, weightText } from '../data';
import { useStore } from '../store';
import type { Route } from '../nav';

export function RadarScreen({ go }: { go: (r: Route) => void }) {
  const { pro, openPro, follows } = useStore();
  const hero = data.consensus[0];
  const rest = data.consensus.slice(1);
  const visible = pro ? rest : rest.slice(0, 4);
  const locked = pro ? 0 : Math.max(0, rest.length - visible.length);
  const followed = data.gurus.filter((g) => follows.includes(g.id) && g.holdings.length > 0);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
      <View style={styles.top}>
        <Text style={T.micro}>{latestLabel()} · SEC EDGAR</Text>
        <Text style={[T.display, { marginTop: 10 }]}>
          구루들은 지금{'\n'}무엇을 사고 있나
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 10 }}>
          <Text style={T.meta}>
            {data.gurusWithData}개 펀드 · {data.consensus.length}개 종목 ·{' '}
            {data.bulk.length}건 대량지분
          </Text>
        </View>
      </View>
      <Rule style={{ marginHorizontal: S.screenX, marginTop: 16 }} />

      {hero ? (
        <Pressable style={styles.hero} onPress={() => go({ name: 'stock', cusip: hero.cusip })}>
          <Text style={T.micro}>여러 구루가 함께 산 종목</Text>
          <Text style={[T.display, { fontSize: 26, lineHeight: 33, marginTop: 9 }]}>
            {compactName(hero.issuer)}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 8 }}>
            <Text style={[T.meta, { color: C.navy, fontWeight: '700' }]}>{hero.ticker ?? '—'}</Text>
            <Text style={T.meta}>·</Text>
            <Text style={[T.meta, { color: C.navy, fontWeight: '700' }]}>구루 {hero.buyerCount}명 매수</Text>
            <Text style={T.meta}>·</Text>
            <Text style={T.meta}>{hero.totalValueLabel}</Text>
          </View>
          <View style={styles.heroAvatars}>
            {hero.buyers.slice(0, 8).map((b) => (
              <View key={b.guruId} style={{ alignItems: 'center', width: 52 }}>
                <Monogram name={b.nameKo} size={34} />
                <Text numberOfLines={1} style={{ fontSize: 9.5, color: C.inkMute, marginTop: 4 }}>
                  {b.nameKo.split(' ').pop()}
                </Text>
              </View>
            ))}
          </View>
          <Rule />
          {hero.buyers.slice(0, 3).map((b) => (
            <View key={b.guruId} style={styles.heroLine}>
              <Text style={[T.bodySm, { flex: 1 }]} numberOfLines={1}>
                {b.nameKo} <Text style={{ color: C.inkFaint }}>{b.fundShort}</Text>
              </Text>
              <Text style={[T.meta, { marginRight: 10 }]}>{weightText(b.weight)} 비중</Text>
              <ChangeText change={b.change} delta={b.sharesDelta} />
            </View>
          ))}
        </Pressable>
      ) : null}

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionHead label="동시 매수 레이더" right={pro ? undefined : 'Pro 전체 보기'} onRight={() => openPro('radar')} />
        <Rule />
        {visible.map((c, i) => (
          <View key={c.cusip}>
            <Pressable style={styles.row} onPress={() => go({ name: 'stock', cusip: c.cusip })}>
              <View style={{ width: 26 }}>
                <Text style={{ fontFamily: F.serifBold, fontSize: 13, color: C.inkFaint }}>
                  {String(i + 2).padStart(2, '0')}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[T.h3, { fontSize: 14.5 }]} numberOfLines={1}>
                  {compactName(c.issuer)}
                </Text>
                <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>
                  {c.ticker ? `${c.ticker} · ` : ''}
                  {c.buyers
                    .slice(0, 3)
                    .map((b) => b.nameKo.split(' ').pop())
                    .join(', ')}
                  {c.buyers.length > 3 ? ` 외 ${c.buyers.length - 3}` : ''}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[T.numSm, { color: C.navy }]}>{c.buyerCount}명</Text>
                <Text style={[T.meta, { marginTop: 2 }]}>{c.totalValueLabel}</Text>
              </View>
            </Pressable>
            <Rule />
          </View>
        ))}
        {locked > 0 ? (
          <Pressable onPress={() => openPro('radar')} style={styles.locked}>
            <Text style={T.bodySm}>
              나머지 {locked}개 종목은 Pro에서 전체 열람합니다.
            </Text>
            <Text style={{ fontSize: 11.5, color: C.navy, fontWeight: '700', marginTop: 4 }}>
              레이더 전체 보기 →
            </Text>
          </Pressable>
        ) : null}

        {followed.length > 0 ? (
          <>
            <SectionHead label="팔로우한 구루의 최근 매수" />
            <Rule />
            {followed.slice(0, 4).map((g) => {
              const buys = g.holdings.filter((h) => h.change === 'new' || h.change === 'increase').slice(0, 1);
              const h = buys[0] ?? g.holdings[0];
              if (!h) return null;
              return (
                <View key={g.id}>
                  <Pressable style={styles.row} onPress={() => go({ name: 'guru', id: g.id })}>
                    <Monogram name={g.nameKo} size={34} />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={[T.h3, { fontSize: 14 }]}>{g.nameKo}</Text>
                      <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>
                        {h.change === 'new' ? '신규 매수' : '비중 확대'} · {compactName(h.issuer)} {weightText(h.weight)}
                      </Text>
                    </View>
                    <ChangeText change={h.change} delta={h.sharesDelta} />
                  </Pressable>
                  <Rule />
                </View>
              );
            })}
          </>
        ) : null}

        <SectionHead label="13D · 13G 대량지분 변동" />
        <Rule />
        {data.bulk.slice(0, 6).map((b) => (
          <View key={b.accession}>
            <View style={styles.bulkRow}>
              <View style={{ width: 64 }}>
                <Text style={{ fontSize: 11.5, color: C.inkMute }}>{b.filedDate.slice(5).replace('-', '.')}</Text>
                <Text style={{ fontSize: 10, color: C.inkFaint, marginTop: 2 }}>
                  {b.form.replace(' (수정)', '')}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[T.bodySm, { color: C.ink, fontWeight: '600' }]} numberOfLines={1}>
                  {b.issuer ?? '대상 회사 미확인'}
                  {b.percent ? ` ${b.percent}%` : ''}
                </Text>
                <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>
                  {b.nameKo} · {b.fundShort}
                </Text>
              </View>
            </View>
            <Rule />
          </View>
        ))}
        {data.bulk.length === 0 ? <Text style={[T.meta, { paddingVertical: 14 }]}>최근 대량지분 변동이 없습니다.</Text> : null}
      </View>

      {!pro ? <AdSlot onUpgrade={() => openPro('general')} /> : null}
      <Disclaimer />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: S.screenX, paddingTop: 18 },
  hero: {
    marginHorizontal: S.screenX,
    marginTop: 18,
    borderWidth: 1,
    borderColor: C.ruleStrong,
    padding: 16,
  },
  heroAvatars: { flexDirection: 'row', gap: 10, marginTop: 16, marginBottom: 14, flexWrap: 'wrap' },
  heroLine: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    gap: 12,
  },
  locked: {
    borderWidth: 1,
    borderColor: C.rule,
    padding: 14,
    marginTop: 14,
  },
  bulkRow: { flexDirection: 'row', paddingVertical: 11, gap: 12 },
});
