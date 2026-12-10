import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import {
  AdSlot,
  Avatar,
  Card,
  ChangeBadge,
  Disclaimer,
  IconButton,
  Pill,
  SectionTitle,
  TickerBadge,
} from '../components/UI';
import { FlowBar } from '../components/Charts';
import { Icon } from '../components/Icon';
import { compactName, data, flowTotals, guruNameEn, latestLabel, money, weightText } from '../data';
import { sectorOf } from '../data/sectors';
import { useStore } from '../store';
import { loadQuotes, percentText, priceText, type MarketChart } from '../lib/market';
import type { Route } from '../nav';
import type { Guru, Holding } from '../types';

export function RadarScreen({ go }: { go: (r: Route) => void }) {
  const { pro, openPro, follows } = useStore();
  const hero = data.consensus[0];
  const rest = data.consensus.slice(1);
  const visible = pro ? rest : rest.slice(0, 4);
  const locked = pro ? 0 : Math.max(0, rest.length - visible.length);
  const followed = data.gurus.filter((g) => follows.includes(g.id) && g.holdings.length > 0);
  const flow = useMemo(() => flowTotals(), []);

  const recent = useMemo(() => {
    const rows: { g: Guru; h: Holding }[] = [];
    for (const g of data.gurus) {
      const h = g.holdings
        .filter((x) => x.change === 'new' || x.change === 'increase')
        .sort((a, b) => b.value - a.value)[0];
      if (h) rows.push({ g, h });
    }
    return rows.sort((a, b) => b.h.value - a.h.value).slice(0, 4);
  }, []);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
      <View style={styles.top}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={styles.wordmark}>GURU FOLLOW</Text>
          <IconButton
            name="bell"
            onPress={() => (pro ? go({ name: 'settings' }) : openPro('alerts'))}
            accessibilityLabel="알림"
          />
        </View>
        <Text style={[T.micro, { marginTop: 16 }]}>{latestLabel()} · SEC EDGAR</Text>
        <Text style={[T.display, { marginTop: 8 }]}>
          구루들은 지금{'\n'}무엇을 사고 있을까?
        </Text>
        <Text style={[T.meta, { marginTop: 8 }]}>
          {data.gurusWithData}개 펀드 · {data.form4Count ?? 0}명 내부자 · {data.consensus.length}개 종목
        </Text>
      </View>

      {hero ? (
        <Card style={{ marginHorizontal: S.screenX, marginTop: 18 }} pad={16} onPress={() => go({ name: 'stock', cusip: hero.cusip })}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[T.micro, { color: C.amber }]}>HOT · MULTIPLE GURUS</Text>
            <Pill label={`${hero.buyerCount}명 매수`} tone="green" />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 16 }}>
            <TickerBadge ticker={hero.ticker} sector={sectorOf(hero.ticker, hero.issuer)} size={46} />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[T.h2, { fontSize: 18 }]} numberOfLines={2}>
                {compactName(hero.issuer)}
              </Text>
              <Text style={[T.meta, { marginTop: 3 }]} numberOfLines={1}>
                {hero.ticker ?? '—'} · 여러 구루의 공통 보유 종목
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 18 }}>
            <View style={{ flexDirection: 'row', flex: 1, alignItems: 'center' }}>
              {hero.buyers.slice(0, 5).map((b, i) => (
                <View key={b.guruId} style={{ marginLeft: i === 0 ? 0 : -9 }}>
                  <Avatar name={guruNameEn(b.guruId)} guruId={b.guruId} size={28} />
                </View>
              ))}
              <Text style={[T.meta, { marginLeft: 10 }]}>
                {hero.buyers.length > 5 ? `외 ${hero.buyers.length - 5}명` : `${hero.buyers.length}명`}
              </Text>
            </View>
            <Text style={[T.numSm, { fontSize: 14, color: C.text }]}>{hero.totalValueLabel}</Text>
          </View>
        </Card>
      ) : null}

      <CryptoStrip go={go} />

      <Card style={{ marginHorizontal: S.screenX, marginTop: 12 }} pad={16}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[T.micro, { color: C.textSub }]}>QUARTERLY MONEYFLOW</Text>
          <Text style={[T.meta, { fontSize: 11 }]}>{latestLabel()}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 14, gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 20, fontWeight: '700', color: C.greenBright, fontVariant: ['tabular-nums'] }}>
              {money(flow.bought)}
            </Text>
            <Text style={[T.meta, { marginTop: 2 }]}>매수·확대 {flow.buys}건</Text>
          </View>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 20, fontWeight: '700', color: C.redBright, fontVariant: ['tabular-nums'] }}>
              {money(flow.sold)}
            </Text>
            <Text style={[T.meta, { marginTop: 2 }]}>매도·축소 {flow.sells}건</Text>
          </View>
        </View>
        <View style={{ marginTop: 12 }}>
          <FlowBar bought={flow.bought} sold={flow.sold} />
        </View>
        <Text style={[T.meta, { marginTop: 10, fontSize: 11 }]}>
          상위 {data.gurusWithData}개 펀드가 이번 분기 보고한 금액 기준입니다.
        </Text>
      </Card>

      <Form4Strip go={go} />

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label="RECENT PURCHASES · 최근 매수" />
        <Card pad={0}>
          {recent.map(({ g, h }, i) => (
            <View key={g.id}>
              {i > 0 ? <View style={[styles.rowRule, { marginLeft: 64 }]} /> : null}
              <Pressable
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                onPress={() => go({ name: 'guru', id: g.id })}
                accessibilityLabel={`${g.nameKo} 상세`}
              >
                <Avatar name={g.nameEn || g.nameKo} guruId={g.id} size={40} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[T.h3, { fontSize: 14.5 }]} numberOfLines={1}>
                    {g.nameKo}
                  </Text>
                  <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>
                    {h.change === 'new' ? '신규 매수' : '비중 확대'} · {compactName(h.issuer)} {weightText(h.weight)}
                  </Text>
                </View>
                <Icon name="chevronRight" size={17} color={C.textFaint} />
              </Pressable>
            </View>
          ))}
          {recent.length === 0 ? <Text style={[T.meta, { padding: 16 }]}>이번 분기 매수 공시가 없습니다.</Text> : null}
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle
          label="동시 매수 레이더"
          right={pro ? undefined : 'Pro 전체 보기'}
          onRight={() => openPro('radar')}
        />
        <Card pad={0}>
          {visible.map((c, i) => (
            <View key={c.cusip}>
              {i > 0 ? <View style={styles.rowRule} /> : null}
              <Pressable
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                onPress={() => go({ name: 'stock', cusip: c.cusip })}
                accessibilityLabel={`${compactName(c.issuer)} 종목`}
              >
                <Text style={styles.rank}>{String(i + 2).padStart(2, '0')}</Text>
                <TickerBadge ticker={c.ticker} sector={sectorOf(c.ticker, c.issuer)} size={34} />
                <View style={{ flex: 1, marginLeft: 11 }}>
                  <Text style={[T.h3, { fontSize: 14.5 }]} numberOfLines={1}>
                    {compactName(c.issuer)}
                  </Text>
                  <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>
                    {c.ticker ? `${c.ticker} · ` : ''}
                    {c.buyers
                      .slice(0, 2)
                      .map((b) => b.nameKo.split(' ').pop())
                      .join(', ')}
                    {c.buyers.length > 2 ? ` 외 ${c.buyers.length - 2}` : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 5 }}>
                  <Pill label={`${c.buyerCount}명`} tone="green" />
                  <Text style={[T.meta, { fontSize: 11 }]}>{c.totalValueLabel}</Text>
                </View>
              </Pressable>
            </View>
          ))}
        </Card>
        {locked > 0 ? (
          <Card style={{ marginTop: 10, backgroundColor: C.surfaceAlt }} onPress={() => openPro('radar')}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={styles.lockCircle}>
                <Icon name="lock" size={15} color={C.amber} strokeWidth={1.9} />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[T.h3, { fontSize: 13.5 }]}>나머지 {locked}개 종목은 Pro에서 열람</Text>
                <Text style={[T.meta, { marginTop: 2 }]}>동시 매수 레이더 전체 보기</Text>
              </View>
              <Icon name="chevronRight" size={17} color={C.textSub} />
            </View>
          </Card>
        ) : null}
      </View>

      {followed.length > 0 ? (
        <View style={{ paddingHorizontal: S.screenX }}>
          <SectionTitle label="팔로우한 구루의 최근 매수" />
          <Card pad={0}>
            {followed.slice(0, 4).map((g, i) => {
              const buys = g.holdings.filter((h) => h.change === 'new' || h.change === 'increase').slice(0, 1);
              const h = buys[0] ?? g.holdings[0];
              if (!h) return null;
              return (
                <View key={g.id}>
                  {i > 0 ? <View style={[styles.rowRule, { marginLeft: 64 }]} /> : null}
                  <Pressable
                    style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                    onPress={() => go({ name: 'guru', id: g.id })}
                  >
                    <Avatar name={g.nameEn || g.nameKo} guruId={g.id} size={40} />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={[T.h3, { fontSize: 14 }]}>{g.nameKo}</Text>
                      <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>
                        {h.change === 'new' ? '신규 매수' : '비중 확대'} · {compactName(h.issuer)} {weightText(h.weight)}
                      </Text>
                    </View>
                    <ChangeBadge change={h.change} delta={h.sharesDelta} />
                  </Pressable>
                </View>
              );
            })}
          </Card>
        </View>
      ) : null}

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label="13D · 13G 대량지분 변동" />
        <Card pad={0}>
          {data.bulk.slice(0, 6).map((b, i) => (
            <View key={b.accession}>
              {i > 0 ? <View style={[styles.rowRule, { marginLeft: 16 }]} /> : null}
              <View style={styles.bulkRow}>
                <View style={{ width: 46 }}>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: C.text, fontVariant: ['tabular-nums'] }}>
                    {b.filedDate.slice(5).replace('-', '.')}
                  </Text>
                  <Text style={{ fontSize: 10, color: C.textFaint, marginTop: 2 }}>
                    {b.form.replace(' (수정)', '')}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[T.bodySm, { color: C.text, fontWeight: '600' }]} numberOfLines={1}>
                    {compactName(b.issuer ?? '') || '대상 회사 미확인'}
                    {b.percent ? ` ${b.percent}%` : ''}
                  </Text>
                  <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>
                    {b.nameKo} · {b.fundShort}
                  </Text>
                </View>
                {b.percent ? <Pill label={`${b.percent}%`} tone="amber" /> : null}
              </View>
            </View>
          ))}
          {data.bulk.length === 0 ? <Text style={[T.meta, { padding: 16 }]}>최근 대량지분 변동이 없습니다.</Text> : null}
        </Card>
      </View>

      {!pro ? <AdSlot onUpgrade={() => openPro('general')} /> : null}
      <Disclaimer />
    </ScrollView>
  );
}

function Form4Strip({ go }: { go: (r: Route) => void }) {
  const rows = data.gurus
    .filter((g) => g.kind === 'form4' && g.form4)
    .sort((a, b) => (b.totalValue ?? 0) - (a.totalValue ?? 0))
    .slice(0, 4);
  if (!rows.length) return null;
  return (
    <View style={{ paddingHorizontal: S.screenX }}>
      <SectionTitle label="FORM 4 · 내부자 매매" right="전체" onRight={() => go({ name: 'ranking' })} />
      <Card pad={0}>
        {rows.map((g, i) => {
          const txs = g.form4?.transactions ?? [];
          const t = txs.find((x) => x.code === 'P' || x.code === 'S') ?? txs[0];
          return (
            <View key={g.id}>
              {i > 0 ? <View style={[styles.rowRule, { marginLeft: 64 }]} /> : null}
              <Pressable
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                onPress={() => go({ name: 'guru', id: g.id })}
                accessibilityLabel={`${g.nameKo} 상세`}
              >
                <Avatar name={g.nameEn || g.nameKo} guruId={g.id} size={40} />
                <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
                  <Text style={[T.h3, { fontSize: 14.5 }]} numberOfLines={1}>
                    {g.nameKo}
                  </Text>
                  <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>
                    {g.form4?.ticker} · {t ? `${t.label} ${t.shares.toLocaleString('en-US')}주` : '최근 거래 없음'}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] }}>
                    {money(g.totalValue)}
                  </Text>
                  <Text style={{ fontSize: 10, color: C.textFaint, marginTop: 2 }}>보유 지분</Text>
                </View>
              </Pressable>
            </View>
          );
        })}
      </Card>
    </View>
  );
}

const CRYPTO = [
  { sym: 'BTC-USD', ko: '비트코인', short: 'BTC' },
  { sym: 'ETH-USD', ko: '이더리움', short: 'ETH' },
  { sym: 'SOL-USD', ko: '솔라나', short: 'SOL' },
  { sym: 'XRP-USD', ko: '리플', short: 'XRP' },
  { sym: 'DOGE-USD', ko: '도지코인', short: 'DOGE' },
];

/** 홈의 주요 코인 가로 스크롤. 시세는 market-data 프록시에서 한 번에 받는다. */
function CryptoStrip({ go }: { go: (r: Route) => void }) {
  const [quotes, setQuotes] = useState<Record<string, MarketChart | null>>({});
  useEffect(() => {
    let alive = true;
    loadQuotes(CRYPTO.map((c) => c.sym)).then((q) => {
      if (alive) setQuotes(q);
    });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <View style={{ marginTop: 4 }}>
      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle
          label="CRYPTO · 주요 코인"
          right="검색"
          onRight={() => go({ name: 'search' })}
        />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: S.screenX, gap: 9 }}
      >
        {CRYPTO.map((c) => {
          const q = quotes[c.sym];
          const pct = q?.changePercent ?? null;
          const tone = pct == null ? C.textSub : pct >= 0 ? C.greenBright : C.redBright;
          return (
            <Pressable
              key={c.sym}
              onPress={() => go({ name: 'stock', symbol: c.sym, label: c.ko })}
              style={({ pressed }) => ({
                width: 136,
                borderRadius: S.radiusSm,
                borderWidth: 1,
                borderColor: C.border,
                backgroundColor: C.surface,
                padding: 12,
                opacity: pressed ? 0.75 : 1,
              })}
              accessibilityLabel={`${c.ko} 시세`}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <TickerBadge ticker={c.short} sector="Crypto" size={26} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: C.text }} numberOfLines={1}>
                  {c.ko}
                </Text>
              </View>
              <Text style={{ fontSize: 15, fontWeight: '700', color: C.text, marginTop: 10, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
                {q?.price != null ? priceText(q.price, q.currency) : '—'}
              </Text>
              <Text style={{ fontSize: 11, fontWeight: '700', color: tone, marginTop: 2, fontVariant: ['tabular-nums'] }}>
                {q?.price != null ? percentText(pct) : '시세 불러오는 중'}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: S.screenX, paddingTop: 16 },
  wordmark: { fontSize: 13, fontWeight: '800', letterSpacing: 2.2, color: C.text },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  rowRule: { height: S.rule, backgroundColor: C.border },
  rank: {
    width: 26,
    fontSize: 12,
    fontWeight: '700',
    color: C.textFaint,
    fontVariant: ['tabular-nums'],
  },
  bulkRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 16, gap: 10 },
  lockCircle: {
    width: 34,
    height: 34,
    borderRadius: S.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.amberBg,
  },
});
