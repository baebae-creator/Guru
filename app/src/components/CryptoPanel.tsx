import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Card, Pill, SectionTitle, TickerBadge } from './UI';
import { Icon } from './Icon';
import { data } from '../data';
import { koName } from '../data/ko';
import { sectorOf } from '../data/sectors';
import { loadQuotes, loadTreasury, percentText, priceText, type MarketChart, type Treasury } from '../lib/market';
import { useStore } from '../store';
import { useTranslate } from '../lib/i18n';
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
  const { lang } = useStore();
  const t = useTranslate(lang);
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
          <Text style={[T.h3, { fontSize: 14 }]}>{t('crypto.noFilingTitle')}</Text>
        </View>
        <Text style={{ fontSize: 12.5, lineHeight: 19, color: C.textSub, marginTop: 8 }}>{t('crypto.noFilingBody')}</Text>
        <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 6 }}>{t('crypto.noFilingNote')}</Text>
      </Card>
    );
  }

  const unit = isBtc ? 'BTC' : 'ETH';

  return (
    <>
      <Card style={{ marginHorizontal: S.screenX, marginTop: 12 }} pad={16}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[T.h3, { fontSize: 14 }]}>{t('crypto.holdingsTitle')}</Text>
          <Pill label="CoinGecko" tone="neutral" />
        </View>
        {loading && !treasury ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 18 }}>
            <ActivityIndicator size="small" color={C.amber} />
            <Text style={[T.meta, { fontSize: 11.5 }]}>{t('crypto.loadingHoldings')}</Text>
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
              {t('crypto.holdingsSub', {
                unit,
                pct: ((treasury.totalHoldings / (isBtc ? 19_800_000 : 120_700_000)) * 100).toFixed(2),
              })}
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
                      {c.symbol || t('crypto.unlisted')} · {c.country || '—'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] }}>
                      {c.holdings.toLocaleString('en-US', { maximumFractionDigits: 0 })} {unit}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: C.textSub, marginTop: 1, fontVariant: ['tabular-nums'] }}>
                      {t('crypto.supplyPct', { pct: c.pctSupply.toFixed(2) })}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
            <Text style={{ fontSize: 10, lineHeight: 15, color: C.textFaint, marginTop: 10 }}>{t('crypto.holdingsNote')}</Text>
          </>
        ) : (
          <Text style={{ fontSize: 12, color: C.textSub, paddingVertical: 14 }}>{t('crypto.holdingsFailed')}</Text>
        )}
      </Card>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label={t('crypto.etfSection')} />
        <Card pad={0}>
          {related.map((tk, i) => {
            const q = quotes[tk];
            const stock = data.stocks.find((s) => s.ticker === tk);
            const pct = q?.changePercent ?? null;
            const tone = pct == null ? C.textSub : pct >= 0 ? C.greenBright : C.redBright;
            return (
              <View key={tk}>
                {i > 0 ? <View style={{ height: S.rule, backgroundColor: C.border, marginLeft: 58 }} /> : null}
                <Pressable
                  onPress={() => go({ name: 'stock', symbol: tk, label: lang === 'ko' ? koName(tk) ?? q?.name ?? tk : q?.name ?? tk })}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14, opacity: pressed ? 0.7 : 1 })}
                  accessibilityLabel={`${tk} — ${t('stock.watch')}`}
                >
                  <TickerBadge ticker={tk} sector={sectorOf(tk, q?.name ?? tk)} size={32} />
                  <View style={{ flex: 1, marginLeft: 11, marginRight: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '600', color: C.text }} numberOfLines={1}>
                      {lang === 'ko' ? koName(tk) ?? q?.shortName ?? q?.name ?? tk : q?.shortName ?? q?.name ?? tk}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 1 }} numberOfLines={1}>
                      {tk}
                      {stock ? ` · ${t('crypto.holdersLine', { n: stock.holderCount })}` : ` · ${t('crypto.no13fLine')}`}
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
        <Text style={{ fontSize: 10.5, lineHeight: 16, color: C.textFaint, marginTop: 10 }}>{t('crypto.etfNote')}</Text>
      </View>
    </>
  );
}
