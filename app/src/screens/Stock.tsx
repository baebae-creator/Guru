import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Avatar, Btn, Card, ChangeBadge, Disclaimer, IconButton, Pill } from '../components/UI';
import { FlowBar, PriceChart } from '../components/Charts';
import { CryptoPanel } from '../components/CryptoPanel';
import { ForecastCard } from '../components/ForecastCard';
import { CongressOnStock } from '../components/Congress';
import { Icon } from '../components/Icon';
import { compactName, data, guruName, money, pctText, quarterShort, stockByCusip, stockEstAvg, stockWeightTrend, usd, weightText } from '../data';
import { congressTradesForTicker, memberById } from '../data/congress';
import { koName, koSector } from '../data/ko';
import { sectorLabel, sectorOf, sectorColor } from '../data/sectors';
import {
  amountText,
  axisDate,
  loadChart,
  loadForecast,
  marketTimeText,
  percentText,
  priceText,
  rangeText,
  RANGES,
  type ChartRange,
  type MarketChart,
} from '../lib/market';
import { fmtBp, fmtChange, fmtValue } from '../lib/macroFormat';
import { useTranslate } from '../lib/i18n';
import { useStore } from '../store';
import type { Route } from '../nav';
import type { Forecast } from '../types';

export function StockScreen({
  cusip,
  symbol,
  fallbackName,
  go,
  back,
}: {
  cusip?: string;
  symbol?: string;
  fallbackName?: string;
  go: (r: Route) => void;
  back: () => void;
}) {
  const { isWatched, toggleWatch, proActive, openPro, lang } = useStore();
  const t = useTranslate(lang);
  const s = cusip ? stockByCusip(cusip) : undefined;
  const sym = symbol ?? s?.ticker;
  const key = sym ?? cusip ?? '';
  const watched = isWatched(key);

  const [range, setRange] = useState<ChartRange>('1M');
  const [chart, setChart] = useState<MarketChart | null>(null);
  const [loading, setLoading] = useState(!!sym);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [forecastLoading, setForecastLoading] = useState(!!sym);

  useEffect(() => {
    if (!sym) {
      setLoading(false);
      setChart(null);
      return;
    }
    let alive = true;
    setLoading(true);
    setFailed(false);
    loadChart(sym, range).then((c) => {
      if (!alive) return;
      setChart(c);
      setFailed(!c);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [sym, range, reload]);

  // 애널리스트 목표주가는 기간 차트와 별개로 한 번 받는다(10분 캐시).
  useEffect(() => {
    if (!sym) {
      setForecastLoading(false);
      return;
    }
    let alive = true;
    setForecastLoading(true);
    loadForecast(sym).then((f) => {
      if (!alive) return;
      setForecast(f);
      setForecastLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [sym]);

  const insiders = useMemo(
    () =>
      sym
        ? data.gurus.filter((g) => g.kind === 'form4' && (g.form4?.ticker ?? '').toUpperCase() === sym.toUpperCase())
        : [],
    [sym],
  );

  const crypto = !!sym && sym.endsWith('-USD');
  const displayName = lang === 'en' ? compactName(s?.issuer ?? '') || fallbackName || sym || '' : koName(sym) ?? fallbackName ?? (s ? compactName(s.issuer) : sym ?? cusip ?? '');
  const englishName = s ? compactName(s.issuer) : chart?.name ?? sym ?? '';

  const price = chart?.price ?? null;
  const dailyPct = chart?.changePercent ?? null;
  // 금리 지수(^TNX·^FVX·^TYX·^IRX)는 퍼센트(%)·bp 로, 일반 지수(^GSPC 등)는 통화 기호 없이 숫자로 보여 준다.
  const isYieldIdx = !!sym && /^\^(TNX|TYX|FVX|IRX)$/i.test(sym);
  const isIndex = chart?.instrumentType === 'INDEX';
  const fmtPrice = (v: number | null | undefined): string =>
    isYieldIdx ? fmtValue('yield', v) : isIndex ? fmtValue('index', v) : priceText(v, chart?.currency);
  const fmtDailyChange = (v: number | null | undefined): string =>
    isYieldIdx ? fmtBp((v ?? 0) * 100) : isIndex ? fmtChange('index', v) : amountText(v, chart?.currency);
  const up = (dailyPct ?? 0) >= 0;
  const tone = dailyPct == null ? C.textSub : up ? C.greenBright : C.redBright;

  const periodPct = useMemo(() => {
    if (!chart || chart.points.length < 2) return null;
    const first = chart.points[0].c;
    const last = chart.points[chart.points.length - 1].c;
    if (!first) return null;
    return ((last - first) / first) * 100;
  }, [chart]);
  const lineColor = (periodPct ?? dailyPct ?? 0) >= 0 ? C.green : C.red;

  if (!s && !sym) {
    return (
      <View style={{ padding: S.screenX }}>
        <Text style={T.body}>{t('stock.notFound')}</Text>
      </View>
    );
  }

  const sector = s ? sectorOf(s.ticker, s.issuer) : koSector(sym) ?? chart?.exchange ?? 'Other';
  const color = sectorColor(sector);
  const bought = s ? s.holders.filter((h) => h.change === 'new' || h.change === 'increase') : [];
  const sold = s ? s.holders.filter((h) => h.change === 'decrease') : [];
  const held = s ? s.holders.filter((h) => h.change === 'unchanged') : [];
  const boughtValue = bought.reduce((a, h) => a + h.value, 0);
  const soldValue = sold.reduce((a, h) => a + h.value, 0);
  const congressTrades = useMemo(() => congressTradesForTicker(sym), [sym]);
  const avgInfo = s ? stockEstAvg(s) : null;
  const avgNowPct = avgInfo?.avg != null && price != null ? (price / avgInfo.avg - 1) * 100 : null;
  const weightTrend = s ? stockWeightTrend(s) : [];

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
      <View style={styles.nav}>
        <IconButton name="arrowLeft" onPress={back} accessibilityLabel={t('stock.back')} />
        <IconButton
          name="bookmark"
          active={watched}
          color={watched ? C.amber : C.text}
          onPress={() => toggleWatch(key)}
          accessibilityLabel={t('stock.watch')}
        />
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={[T.display, { fontSize: 26, letterSpacing: -0.5 }]}>{sym ?? cusip}</Text>
            <Text style={[T.meta, { marginTop: 3 }]} numberOfLines={1}>
              {displayName}
              {englishName && englishName !== displayName ? ` · ${englishName}` : ''}
            </Text>
          </View>
          {s ? (
            <Pill label={t('common.holders', { n: s.holderCount })} tone="green" size="md" />
          ) : crypto ? (
            <Pill label={t('stock.coin24')} tone="amber" size="md" />
          ) : (
            <Pill label={t('stock.no13f')} tone="outline" size="md" />
          )}
        </View>

        <View style={{ flexDirection: 'row', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
          <View style={[styles.sectorPill, { backgroundColor: `${color}26`, borderColor: `${color}66` }]}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
            <Text style={{ fontSize: 11.5, fontWeight: '700', color }}>
              {s || koSector(sym) ? sectorLabel(sector, lang) : chart?.exchangeName || t('stock.currency')}
            </Text>
          </View>
          {chart ? <Pill label={chart.currency} tone="neutral" /> : null}
          {chart && chart.instrumentType !== 'CRYPTOCURRENCY' ? (
            <Pill
              label={
                chart.instrumentType === 'ETF' ? t('stock.etf') : chart.instrumentType === 'INDEX' ? t('stock.index') : t('stock.equity')
              }
              tone="neutral"
            />
          ) : null}
          {s ? <Pill label={`CUSIP ${s.cusip}`} tone="neutral" /> : null}
        </View>
      </View>

      {/* ── 실시간 시세 + 차트 ─────────────────────────────────────────── */}
      <Card style={{ marginHorizontal: S.screenX, marginTop: 16 }} pad={16}>
        {!sym ? (
          <Text style={[T.meta, { paddingVertical: 18 }]}>{t('stock.noTicker')}</Text>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                {loading && !chart ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
                    <ActivityIndicator size="small" color={C.greenBright} />
                    <Text style={[T.meta, { fontSize: 12 }]}>{t('stock.loadingQuote')}</Text>
                  </View>
                ) : (
                  <>
                    <Text style={[T.numLg, { color: C.text }]}>{fmtPrice(price)}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 }}>
                      <Text style={{ fontSize: 13.5, fontWeight: '700', color: tone, fontVariant: ['tabular-nums'] }}>
                        {fmtDailyChange(chart?.change)}
                      </Text>
                      <View
                        style={{
                          backgroundColor: dailyPct == null ? C.surfaceAlt : up ? C.greenBg : C.redBg,
                          borderRadius: S.pill,
                          paddingHorizontal: 8,
                          paddingVertical: 2,
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: tone, fontVariant: ['tabular-nums'] }}>
                          {percentText(dailyPct)}
                        </Text>
                      </View>
                    </View>
                  </>
                )}
              </View>
              {periodPct != null ? (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontSize: 11, color: C.textFaint }}>
                    {t('stock.rangeReturn', { range: RANGES.find((r) => r.key === range)?.key ?? range })}
                  </Text>
                  <Text
                    style={{
                      fontSize: 15,
                      fontWeight: '700',
                      color: periodPct >= 0 ? C.greenBright : C.redBright,
                      marginTop: 2,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {percentText(periodPct)}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={{ flexDirection: 'row', gap: 4, marginTop: 14, marginBottom: 6 }}>
              {RANGES.map((r) => {
                const on = r.key === range;
                return (
                  <Pressable
                    key={r.key}
                    onPress={() => setRange(r.key)}
                    accessibilityLabel={`${t('stock.rangeReturn', { range: r.key })}`}
                    style={{
                      flex: 1,
                      paddingVertical: 6,
                      borderRadius: S.pill,
                      alignItems: 'center',
                      backgroundColor: on ? C.surfaceHi : 'transparent',
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: on ? C.text : C.textFaint }}>{r.key}</Text>
                  </Pressable>
                );
              })}
            </View>

            {failed ? (
              <View style={{ height: 176, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                <Text style={[T.meta, { fontSize: 12 }]}>{t('stock.quoteFailed')}</Text>
                <Btn label={t('common.retry')} variant="outline" small onPress={() => setReload((n) => n + 1)} />
              </View>
            ) : loading && !chart ? (
              <View style={{ height: 176, alignItems: 'center', justifyContent: 'center' }}>
                <ActivityIndicator color={C.textFaint} />
              </View>
            ) : chart ? (
              <PriceChart
                points={chart.points}
                color={lineColor}
                currency={chart.currency}
                range={range}
                height={184}
                formatDate={(ts) => axisDate(ts, range)}
                formatPrice={(v) => fmtPrice(v)}
              />
            ) : null}

            {chart ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
                <Text style={{ fontSize: 10.5, color: C.textFaint }}>
                  {t('stock.asOf', { exchange: chart.exchangeName || chart.exchange, time: marketTimeText(chart.marketTime) })}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  <Icon name="trendUp" size={11} color={C.textFaint} />
                  <Text style={{ fontSize: 10.5, color: C.textFaint }}>
                    {t('stock.delayed', { source: chart.source })}
                  </Text>
                </View>
              </View>
            ) : null}

            <View style={styles.quoteRule} />
            <View style={{ flexDirection: 'row' }}>
              <MiniStat label={t('stock.prevClose')} value={fmtPrice(chart?.prevClose ?? null)} />
              <MiniStat label={t('stock.dayHigh')} value={fmtPrice(chart?.dayHigh ?? null)} />
              <MiniStat label={t('stock.dayLow')} value={fmtPrice(chart?.dayLow ?? null)} />
            </View>
            {chart?.high52 != null && chart?.low52 != null ? (
              <>
                <View style={styles.quoteRule} />
                <View style={{ flexDirection: 'row' }}>
                  <MiniStat label={t('stock.high52')} value={fmtPrice(chart.high52)} />
                  <MiniStat label={t('stock.low52')} value={fmtPrice(chart.low52)} />
                  <MiniStat
                    label={t('stock.volume')}
                    value={
                      chart.volume == null
                        ? '—'
                        : chart.volume >= 1e6
                          ? `${(chart.volume / 1e6).toFixed(1)}M`
                          : rangeText(chart.volume, chart.currency)
                    }
                  />
                </View>
              </>
            ) : null}
          </>
        )}
      </Card>

      {/* ── 애널리스트 목표주가 컨센서스 ─────────────────────────────── */}
      {sym ? (
        <ForecastCard
          forecast={forecast}
          loading={forecastLoading}
          price={price}
          currency={chart?.currency}
          holders={s?.holderCount}
          lang={lang}
        />
      ) : null}

      {/* ── 코인: 기관·상장사 보유 + ETF·관련주 ───────────────────────── */}
      {crypto && sym ? <CryptoPanel symbol={sym} go={go} /> : null}

      {/* ── 13F 보유가 없을 때 ─────────────────────────────────────────── */}
      {!s && !crypto ? (
        <Card style={{ marginHorizontal: S.screenX, marginTop: 12 }} pad={16}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <Icon name="search" size={15} color={C.amber} strokeWidth={2.2} />
            <Text style={[T.h3, { fontSize: 14 }]}>{t('stock.noHoldersTitle')}</Text>
          </View>
          <Text style={{ fontSize: 12.5, lineHeight: 19, color: C.textSub, marginTop: 8 }}>
            {t('stock.noHoldersBody', { n: data.gurusWithData })}
          </Text>
          <Text style={{ fontSize: 11.5, lineHeight: 17, color: C.textFaint, marginTop: 6 }}>
            {sym?.includes('.KS') || sym?.includes('.KQ') ? t('stock.krNote') : t('stock.notReported')}
          </Text>
          <Pressable
            onPress={() => toggleWatch(key)}
            style={({ pressed }) => [
              styles.watchBtn,
              {
                borderColor: watched ? C.amber : C.borderStrong,
                backgroundColor: watched ? C.amberBg : 'transparent',
                opacity: pressed ? 0.75 : 1,
              },
            ]}
            accessibilityLabel={t('stock.watchAdd')}
          >
            <Icon name={watched ? 'check' : 'plus'} size={15} color={watched ? C.amber : C.text} strokeWidth={2.3} />
            <Text style={{ fontSize: 13, fontWeight: '700', color: watched ? C.amber : C.text }}>
              {watched ? t('stock.watchAdded') : t('stock.watchAdd')}
            </Text>
          </Pressable>
          <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 7 }}>
            {proActive ? t('stock.watchPro') : t('stock.watchProOnly')}
          </Text>
        </Card>
      ) : null}

      {/* ── 의회 거래 공시 ─────────────────────────────────────────────── */}
      {congressTrades.length ? (
        <CongressOnStock
          trades={congressTrades}
          member={(id) => memberById(id)}
          lang={lang}
          onPressMember={(id) => go({ name: 'congress', id })}
        />
      ) : null}

      {/* ── 이 종목을 보유한 Form 4 내부자 ────────────────────────────── */}
      {insiders.length > 0 ? (
        <View style={{ paddingHorizontal: S.screenX }}>
          <Card style={{ marginTop: 12 }} pad={0}>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 }}
            >
              <Text style={[T.h3, { fontSize: 14 }]}>{t('stock.form4Insiders')}</Text>
              <Pill label="SEC Form 4" tone="amber" />
            </View>
            <View style={[styles.rule, { marginHorizontal: 16 }]} />
            {insiders.map((g, i) => (
              <View key={g.id}>
                {i > 0 ? <View style={[styles.rule, { marginLeft: 60 }]} /> : null}
                <Pressable
                  style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                  onPress={() => go({ name: 'guru', id: g.id })}
                  accessibilityLabel={`${guruName(g, lang)} — ${t('guru.titleInsider')}`}
                >
                  <Avatar name={g.nameEn || g.nameKo} guruId={g.id} size={32} />
                  <View style={{ flex: 1, marginLeft: 11 }}>
                    <Text style={[T.body, { fontSize: 13, fontWeight: '600' }]}>{guruName(g, lang)}</Text>
                    <Text style={[T.meta, { marginTop: 2, fontSize: 10.5 }]}>
                      {g.form4?.relationship} · {t('stock.sharesHeld', { n: (g.form4?.sharesOwned ?? 0).toLocaleString('en-US') })}
                    </Text>
                  </View>
                  <Icon name="chevronRight" size={15} color={C.textFaint} />
                </Pressable>
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      {/* ── 13F 상세 ─────────────────────────────────────────────────── */}
      {s ? (
        <>
          <Card style={{ marginHorizontal: S.screenX, marginTop: 12 }} pad={16}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[T.h3, { fontSize: 14 }]}>{t('stock.flow')}</Text>
              <Icon name="trendUp" size={16} color={C.textFaint} />
            </View>
            <View style={{ marginTop: 14 }}>
              <FlowBar sold={soldValue} bought={boughtValue} height={14} />
            </View>
            <View style={{ flexDirection: 'row', marginTop: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 19, fontWeight: '700', color: C.redBright, fontVariant: ['tabular-nums'] }}>
                  {money(soldValue)}
                </Text>
                <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]}>{t('stock.soldBy', { n: sold.length })}</Text>
              </View>
              <View style={{ flex: 1, alignItems: 'flex-end' }}>
                <Text style={{ fontSize: 19, fontWeight: '700', color: C.greenBright, fontVariant: ['tabular-nums'] }}>
                  {money(boughtValue)}
                </Text>
                <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]}>{t('stock.boughtBy', { n: bought.length })}</Text>
              </View>
            </View>
            <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 10 }}>{t('stock.heldBy', { n: held.length })}</Text>
          </Card>

          {avgInfo?.avg != null ? (
            <Card style={{ marginHorizontal: S.screenX, marginTop: 12 }} pad={16}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={[T.h3, { fontSize: 14 }]}>{t('stock.estAvgTitle')}</Text>
                <Pill label={t('stock.estAvgCoverage', { n: Math.round(avgInfo.coverage * 100) })} tone="neutral" />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[T.numLg, { color: C.text }]}>{usd(avgInfo.avg)}</Text>
                  <Text style={[T.meta, { marginTop: 3, fontSize: 11 }]} numberOfLines={2}>
                    {t('stock.estAvgSub')}
                  </Text>
                </View>
                {avgNowPct != null ? (
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: '700',
                      color: avgNowPct >= 0 ? C.greenBright : C.redBright,
                      fontVariant: ['tabular-nums'],
                      marginLeft: 8,
                      flexShrink: 0,
                    }}
                  >
                    {t('stock.estAvgVsNow', { p: pctText(avgNowPct) })}
                  </Text>
                ) : null}
              </View>
              <Text style={[T.meta, { marginTop: 10, fontSize: 11 }]}>{t('stock.estAvgNote')}</Text>
            </Card>
          ) : null}

          {weightTrend.length > 1 ? (
            <Card style={{ marginHorizontal: S.screenX, marginTop: 12 }} pad={16}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={[T.h3, { fontSize: 14 }]}>{t('stock.weightTrend')}</Text>
                <Text style={[T.meta, { fontSize: 11 }]}>{t('common.people', { n: weightTrend[weightTrend.length - 1].n })}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 16 }}>
                {weightTrend.map((p, i) => {
                  const max = Math.max(...weightTrend.map((x) => x.w), 1e-9);
                  const h = Math.max(4, Math.round((p.w / max) * 70));
                  const latest = i === weightTrend.length - 1;
                  return (
                    <View key={p.d} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: 96 }}>
                      <Text style={{ fontSize: 9.5, color: latest ? C.text : C.textFaint, fontVariant: ['tabular-nums'], marginBottom: 4 }}>
                        {p.n}
                      </Text>
                      <View style={{ width: '100%', height: h, borderRadius: 4, backgroundColor: latest ? C.greenBright : C.surfaceHi }} />
                      <Text style={{ fontSize: 9.5, color: latest ? C.text : C.textFaint, marginTop: 5 }}>{quarterShort(p.d)}</Text>
                    </View>
                  );
                })}
              </View>
              <Text style={[T.meta, { marginTop: 10, fontSize: 11 }]}>{t('stock.weightTrendNote')}</Text>
            </Card>
          ) : null}

          <View style={{ paddingHorizontal: S.screenX }}>
            <Card style={{ marginTop: 12 }} pad={0}>
              <View
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 }}
              >
                <Text style={[T.h3, { fontSize: 14 }]}>{t('stock.topHolders')}</Text>
                <Text style={[T.meta, { fontSize: 11 }]}>{t('stock.byWeight', { n: s.holderCount })}</Text>
              </View>
              <View style={[styles.rule, { marginHorizontal: 16 }]} />
              <View style={{ flexDirection: 'row', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 }}>
                <Text style={[styles.th, { flex: 1 }]}>{t('stock.thInvestor')}</Text>
                <Text style={[styles.th, { width: 58, textAlign: 'right' }]}>{t('stock.thWeight')}</Text>
                <Text style={[styles.th, { width: 78, textAlign: 'right' }]}>{t('stock.thChange')}</Text>
              </View>
              {s.holders.map((h, i) => (
                <View key={h.guruId}>
                  {i > 0 ? <View style={[styles.rule, { marginLeft: 60 }]} /> : null}
                  <Pressable
                    style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                    onPress={() => go({ name: 'guru', id: h.guruId })}
                    accessibilityLabel={t('guru.title')}
                  >
                    <Avatar name={lang === 'en' ? guruName(data.gurus.find((g) => g.id === h.guruId), 'en') : h.nameKo} guruId={h.guruId} size={32} />
                    <View style={{ flex: 1, marginLeft: 11, marginRight: 6 }}>
                      <Text style={[T.body, { fontSize: 13, fontWeight: '600' }]} numberOfLines={1}>
                        {lang === 'en' ? guruName(data.gurus.find((g) => g.id === h.guruId), 'en') : h.nameKo}
                      </Text>
                      <Text style={[T.meta, { marginTop: 2, fontSize: 10.5 }]} numberOfLines={1}>
                        {h.fundShort}
                      </Text>
                      {h.estAvg != null ? (
                        <Text style={{ fontSize: 10, color: C.textFaint, marginTop: 2 }} numberOfLines={1}>
                          {t('stock.estAvgNow', { p: usd(h.estAvg) })}
                          {h.premiumPct != null ? (
                            <Text style={{ color: h.premiumPct >= 0 ? C.greenBright : C.redBright, fontWeight: '700' }}>
                              {` · ${pctText(h.premiumPct)}`}
                            </Text>
                          ) : null}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={{ width: 54, textAlign: 'right', fontSize: 13, fontWeight: '600', color: C.text, fontVariant: ['tabular-nums'] }}>
                      {weightText(h.weight)}
                    </Text>
                    <View style={{ width: 78, alignItems: 'flex-end' }}>
                      <ChangeBadge change={h.change} delta={h.sharesDelta} />
                    </View>
                  </Pressable>
                </View>
              ))}
            </Card>
          </View>

          <View style={{ paddingHorizontal: S.screenX }}>
            <Card style={{ marginTop: 12 }} pad={0}>
              <InfoRow k={t('stock.totalReported')} v={s.totalValueLabel} />
              <View style={styles.rule} />
              <InfoRow k={t('stock.boughtThisQ')} v={t('common.people', { n: bought.length })} tone={C.greenBright} />
              <View style={styles.rule} />
              <InfoRow k={t('stock.newBuyers')} v={t('common.people', { n: s.newBuyers ?? 0 })} tone={C.greenBright} />
              <View style={styles.rule} />
              <InfoRow k={t('stock.soldThisQ')} v={t('common.people', { n: sold.length })} tone={C.redBright} />
              <View style={styles.rule} />
              <InfoRow k={t('stock.heldCount')} v={t('common.people', { n: held.length })} />
            </Card>
          </View>
        </>
      ) : null}

      <Text style={{ fontSize: 10.5, lineHeight: 16, color: C.textFaint, paddingHorizontal: S.screenX, paddingTop: 14 }}>
        {t('stock.marketNote')}
      </Text>
      <Disclaimer />
    </ScrollView>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ fontSize: 10, color: C.textFaint }}>{label}</Text>
      <Text style={{ fontSize: 12.5, fontWeight: '600', color: C.text, marginTop: 3, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function InfoRow({ k, v, tone }: { k: string; v: string; tone?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 16 }}>
      <Text style={[T.bodySm, { flex: 1, fontSize: 12.5 }]}>{k}</Text>
      <Text style={{ fontSize: 13, fontWeight: '700', color: tone ?? C.text, fontVariant: ['tabular-nums'] }}>{v}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  nav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: S.screenX,
    paddingTop: 14,
    paddingBottom: 10,
  },
  sectorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: S.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  th: { fontSize: 10, letterSpacing: 0.4, fontWeight: '600', color: C.textFaint },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 16 },
  rule: { height: S.rule, backgroundColor: C.border },
  quoteRule: { height: S.rule, backgroundColor: C.border, marginTop: 14, marginBottom: 12 },
  watchBtn: {
    marginTop: 12,
    height: 40,
    borderRadius: S.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    outlineWidth: 0,
  } as object,
});
