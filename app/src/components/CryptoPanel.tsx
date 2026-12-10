import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Card, Pill, SectionTitle, TickerBadge } from './UI';
import { Icon } from './Icon';
import { data } from '../data';
import { koName } from '../data/ko';
import { sectorOf } from '../data/sectors';
import { loadQuotes, loadTreasury, percentText, priceText, type MarketChart, type Treasury } from '../lib/market';
import type { Route } from '../nav';

const BTC_ETFS = ['IBIT', 'FBTC', 'GBTC', 'ARKB'];
const ETH_ETFS = ['ETHA', 'ETHE', 'FETH'];
const RELATED: Record<string, string[]> = {
  'BTC-USD': ['MSTR', 'COIN', 'MARA'],
  'ETH-USD': ['COIN', 'BMNR', 'SBET'],
};

function compactUsd(v: number): string {
  if (v >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(0)}M`;
  return `$${v.toFixed(0)}`;
}

/**
 * 코인 상세의 기관·상장사 트레저리(CoinGecko)와 현물 ETF·관련주 13F 섹션.
 * 알트코인은 공식 집계가 없어 '공시 없음'을 정직하게 안내한다.
 */
export function CryptoPanel({
  symbol,
  go,
}: {
  symbol: string;
  go: (r: Route) => void;
}) {
  const isBtc = symbol === 'BTC-USD';
  const isEth = symbol === 'ETH-USD';
  const tracked = isBtc || isEth;
  const coin = isBtc ? 'bitcoin' : 'ethereum';
  const [treasury, setTreasury] = useState<Treasury | null>(null);
  const [loading, setLoading] = useState(tracked);
  const related = useMemo(() => [...(isBtc ? BTC_ETFS : isEth ? ETH_ETFS : []), ...(RELATED[symbol] ?? [])], [symbol, isBtc, isEth]);
  const [quotes, setQuotes] = useState<Record<string, MarketChart | null>>({});

  useEffect(() => {
    if (!tracked) return;
    let alive = true;
    setLoading(true);
    loadTreasury(coin).then((t) => {
      if (!alive) return;
      setTreasury(t);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [coin, tracked]);

  const quoteKey = related.join(',');
  useEffect(() => {
    if (!quoteKey) return;
    let alive = true;
    loadQuotes(quoteKey.split(',')).then((q) => {
      if (alive) setQuotes(q);
    });
    return () => {
      alive = false;
    };
  }, [quoteKey]);

  if (!tracked) {
    return (
      <Card style={{ marginHorizontal: S.screenX, marginTop: 12 }} pad={16}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <Icon name="lock" size={15} color={C.textSub} strokeWidth={2} />
          <Text style={[T.h3, { fontSize: 14 }]}>상장사·13F 공식 공시 없음</Text>
        </View>
        <Text style={{ fontSize: 12.5, lineHeight: 19, color: C.textSub, marginTop: 8 }}>
          알트코인은 상장사 트레저리나 13F 기관 보유 집계가 공식적으로 없습니다. 이 화면은 Yahoo Finance
          시세·차트만 제공합니다.
        </Text>
        <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 6 }}>
          BTC·ETH만 상장사 보유(CoinGecko)와 현물 ETF 13F를 함께 볼 수 있습니다.
        </Text>
      </Card>
    );
  }

  const unit = isBtc ? 'BTC' : 'ETH';

  return (
    <>
      <Card style={{ marginHorizontal: S.screenX, marginTop: 12 }} pad={16}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[T.h3, { fontSize: 14 }]}>기관·상장사 보유</Text>
          <Pill label="CoinGecko" tone="neutral" />
        </View>
        {loading && !treasury ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 18 }}>
            <ActivityIndicator size="small" color={C.amber} />
            <Text style={[T.meta, { fontSize: 11.5 }]}>보유 현황을 불러오는 중…</Text>
          </View>
        ) : treasury ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 12 }}>
              <Text style={{ fontSize: 24, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'], letterSpacing: -0.5 }}>
                {treasury.totalHoldings.toLocaleString('en-US', { maximumFractionDigits: 0 })}
              </Text>
              <Text style={{ fontSize: 13, fontWeight: '600', color: C.textSub, marginLeft: 5, marginBottom: 3 }}>
                {unit}
              </Text>
              <Text style={{ fontSize: 12, color: C.textSub, marginLeft: 10, marginBottom: 4 }}>
                {compactUsd(treasury.totalValueUsd)}
              </Text>
            </View>
            <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 2 }}>
              상장사·기관이 공시한 {unit} 보유 합계 · 전체 발행량의 약{' '}
              {((treasury.totalHoldings / (isBtc ? 19_800_000 : 120_700_000)) * 100).toFixed(2)}%
            </Text>

            <View style={{ height: S.rule, backgroundColor: C.border, marginTop: 12 }} />
            {treasury.companies.slice(0, 6).map((c, i) => (
              <View key={`${c.symbol}-${i}`}>
                {i > 0 ? <View style={{ height: S.rule, backgroundColor: C.border }} /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 9 }}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '600', color: C.text }} numberOfLines={1}>
                      {c.name}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 1 }}>
                      {c.symbol || '비상장'} · {c.country || '—'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] }}>
                      {c.holdings.toLocaleString('en-US', { maximumFractionDigits: 0 })} {unit}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: C.textSub, marginTop: 1, fontVariant: ['tabular-nums'] }}>
                      발행량 {c.pctSupply.toFixed(2)}%
                    </Text>
                  </View>
                </View>
              </View>
            ))}
            <Text style={{ fontSize: 10, lineHeight: 15, color: C.textFaint, marginTop: 10 }}>
              CoinGecko가 상장사·기관 공시를 모은 집계입니다. 13F(미국 기관)와 달리 각사 자기 공시 기준이라
              한국·일본 상장사도 포함됩니다.
            </Text>
          </>
        ) : (
          <Text style={{ fontSize: 12, color: C.textSub, paddingVertical: 14 }}>
            보유 현황을 불러오지 못했습니다. 시세·차트는 위에서 볼 수 있습니다.
          </Text>
        )}
      </Card>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label="ETF · 관련주 시세" />
        <Card pad={0}>
          {related.map((t, i) => {
            const q = quotes[t];
            const stock = data.stocks.find((s) => s.ticker === t);
            const pct = q?.changePercent ?? null;
            const tone = pct == null ? C.textSub : pct >= 0 ? C.greenBright : C.redBright;
            return (
              <View key={t}>
                {i > 0 ? <View style={{ height: S.rule, backgroundColor: C.border, marginLeft: 58 }} /> : null}
                <Pressable
                  onPress={() => go({ name: 'stock', symbol: t, label: koName(t) ?? q?.name ?? t })}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14, opacity: pressed ? 0.7 : 1 })}
                  accessibilityLabel={`${t} 종목`}
                >
                  <TickerBadge ticker={t} sector={sectorOf(t, q?.name ?? t)} size={32} />
                  <View style={{ flex: 1, marginLeft: 11, marginRight: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '600', color: C.text }} numberOfLines={1}>
                      {koName(t) ?? q?.shortName ?? q?.name ?? t}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 1 }} numberOfLines={1}>
                      {t}
                      {stock ? ` · 구루 ${stock.holderCount}명 보유` : ' · 13F 없음'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] }}>
                      {q?.price != null ? priceText(q.price, q.currency) : '—'}
                    </Text>
                    <Text style={{ fontSize: 10.5, fontWeight: '600', color: tone, marginTop: 1, fontVariant: ['tabular-nums'] }}>
                      {q?.price != null ? percentText(pct) : ''}
                    </Text>
                  </View>
                  <Icon name="chevronRight" size={14} color={C.textFaint} />
                </Pressable>
              </View>
            );
          })}
        </Card>
        <Text style={{ fontSize: 10.5, lineHeight: 16, color: C.textFaint, marginTop: 10 }}>
          현물 ETF와 관련주는 미국 상장 종목이라 13F 대상입니다. 각 행을 누르면 종목 차트와 구루 보유를 볼 수
          있습니다.
        </Text>
      </View>
    </>
  );
}
