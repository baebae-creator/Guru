import React, { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import {
  Avatar,
  Btn,
  Card,
  ChangeBadge,
  Disclaimer,
  IconButton,
  Pill,
  PillTabs,
  SectionTitle,
  TickerBadge,
} from '../components/UI';
import { Donut, TrendBars } from '../components/Charts';
import { Fresh13DCard } from '../components/Fresh13D';
import { Icon } from '../components/Icon';
import { compactName, fresh13dForGuru, guruById, guruName, money, num, pctText, quarterShort, usd, weightText } from '../data';
import { koName } from '../data/ko';
import { sectorBreakdown, sectorColor, sectorLabel, sectorOf } from '../data/sectors';
import { form4TxLabel, useTranslate } from '../lib/i18n';
import { useStore } from '../store';
import type { Route } from '../nav';
import type { Guru, Holding } from '../types';

type TabKey = 'trades' | 'top' | 'sold';

const fmtInt = (v: number | null | undefined) =>
  v == null ? '—' : v.toLocaleString('en-US', { maximumFractionDigits: 0 });

const ymd = (d: string | null | undefined) => (d ? d.replace(/-/g, '.') : '—');

/** Form 4 거래 금액 표기($141.6B, $8.4M). */
function txValue(v: number | null | undefined, unknown: string): string {
  if (v == null) return unknown;
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(0)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
  return `$${v.toFixed(0)}`;
}

export function GuruScreen({ id, go, back }: { id: string; go: (r: Route) => void; back: () => void }) {
  const g = guruById(id);
  const { isFollowing, toggleFollow, openPro, proActive, lang } = useStore();
  const t = useTranslate(lang);

  if (!g) {
    return (
      <View style={{ padding: S.screenX }}>
        <Text style={T.body}>{t('guru.notFound')}</Text>
      </View>
    );
  }

  const following = isFollowing(g.id);
  const isF4Only = g.kind === 'form4';
  const f4 = g.form4;
  const name = guruName(g, lang);
  const fresh = fresh13dForGuru(g.id).slice(0, 3);

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
      <View style={styles.nav}>
        <IconButton name="arrowLeft" onPress={back} accessibilityLabel={t('common.back')} />
        <Text style={[T.h3, { fontSize: 13.5, color: C.textSub }]} numberOfLines={1}>
          {isF4Only ? t('guru.titleInsider') : t('guru.title')}
        </Text>
        <IconButton
          name="bell"
          active={following}
          color={following ? C.amber : C.text}
          onPress={() => (proActive ? go({ name: 'settings' }) : openPro('alerts'))}
          accessibilityLabel={t('notif.status')}
        />
      </View>

      <View style={styles.head}>
        <Avatar name={g.nameEn || g.nameKo} guruId={g.id} size={62} />
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={T.h1} numberOfLines={1}>
            {name}
          </Text>
          <Text style={[T.meta, { marginTop: 4 }]} numberOfLines={1}>
            {g.fund}
          </Text>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            {!isF4Only ? <Pill label={t('guru.rank', { n: g.rank })} tone="amber" /> : null}
            {f4 ? <Pill label={t('guru.insiderTitle')} tone="purple" /> : null}
            {following ? <Pill label={t('guru.following')} tone="green" /> : null}
          </View>
        </View>
      </View>

      <View style={{ paddingHorizontal: S.screenX, marginTop: 16 }}>
        <Btn
          label={following ? t('guru.following') : t('guru.follow')}
          variant={following ? 'outline' : 'solid'}
          icon={following ? 'check' : 'plus'}
          onPress={() => toggleFollow(g.id)}
        />
        <Text style={[T.meta, { textAlign: 'center', marginTop: 8, fontSize: 11.5 }]}>
          {following
            ? isF4Only
              ? t('guru.followedF4')
              : t('guru.followingHint')
            : proActive
              ? t('guru.followHint')
              : t('guru.freeLimit')}
        </Text>
      </View>

      {fresh.length > 0 ? (
        <View style={{ paddingHorizontal: S.screenX, marginTop: 18 }}>
          <SectionTitle label={t('guru.fresh13d')} right={t('common.all')} onRight={() => go({ name: 'fresh13d' })} />
          <Card pad={0}>
            {fresh.map((b, i) => (
              <View key={b.id ?? `${b.guruId}-${b.accession}-${i}`}>
                {i > 0 ? <View style={[styles.rowRule, { marginLeft: 16 }]} /> : null}
                <Fresh13DCard
                  item={b}
                  lang={lang}
                  compact
                  onPress={() => {
                    if (b.cusip || b.ticker) {
                      go({ name: 'stock', cusip: b.cusip ?? undefined, symbol: b.ticker ?? undefined, label: b.issuer ?? undefined });
                    } else {
                      Linking.openURL(b.url).catch(() => {});
                    }
                  }}
                />
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      {isF4Only && f4 ? <Form4Body g={g} go={go} lang={lang} /> : null}
      {!isF4Only ? <ThirteenFBody g={g} go={go} lang={lang} /> : null}

      {g.note || g.dataNote ? (
        <Card style={{ marginHorizontal: S.screenX, marginTop: 12, backgroundColor: C.surfaceAlt }} pad={14}>
          {/* 편집 메모는 한국어 원문만 있다. 영어 화면에서는 13F 성격을 영문으로 한 줄 적는다. */}
          {lang === 'ko' && g.note ? (
            <View style={{ flexDirection: 'row' }}>
              <View style={styles.noteBar} />
              <Text style={{ flex: 1, fontSize: 11.5, lineHeight: 17, color: C.textSub }}>{g.note}</Text>
            </View>
          ) : null}
          {lang === 'ko' && g.dataNote ? (
            <Text style={{ fontSize: 11.5, lineHeight: 17, color: C.textSub, marginTop: g.note ? 8 : 0 }}>{g.dataNote}</Text>
          ) : null}
          {lang === 'en' ? (
            <View style={{ flexDirection: 'row' }}>
              <View style={styles.noteBar} />
              <Text style={{ flex: 1, fontSize: 11.5, lineHeight: 17, color: C.textSub }}>
                {g.kind === 'form4'
                  ? 'Form 4 reports insider transactions in the issuer’s own stock, filed within two business days.'
                  : `13F snapshot as of ${ymd(g.reportDate)}${g.filingDate ? `, filed ${ymd(g.filingDate)}` : ''}. Positions are reported values and may lag by up to 45 days.`}
              </Text>
            </View>
          ) : null}
        </Card>
      ) : null}

      {!isF4Only && f4 ? <Form4Body g={g} go={go} lang={lang} compact /> : null}

      <Disclaimer />
    </ScrollView>
  );
}

/* ── 13F 상세 ─────────────────────────────────────────────────────────── */

function ThirteenFBody({ g, go, lang }: { g: Guru; go: (r: Route) => void; lang: 'en' | 'ko' }) {
  const t = useTranslate(lang);
  const [tab, setTab] = useState<TabKey>('trades');

  const trades = useMemo(() => {
    return [...g.holdings]
      .filter((h) => h.change !== 'unchanged')
      .sort((a, b) => {
        const w = (h: Holding) => Math.abs(h.sharesDelta ?? 0) * h.weight;
        return w(b) - w(a);
      });
  }, [g]);

  const sectors = useMemo(() => sectorBreakdown(g.holdings), [g]);
  const r = g.return13f;
  const month = (d: string | null | undefined) => (d ? Number(d.slice(5, 7)) : null);
  const qSub =
    g.prevReportDate && g.reportDate
      ? t('guru.qSub', { a: month(g.prevReportDate) ?? '', b: month(g.reportDate) ?? '' })
      : t('guru.qSubFallback');
  const shownWeight = g.holdings.reduce((s, h) => s + h.weight, 0);
  const top = sectors.find((s) => s.sector !== 'Other') ?? sectors[0];
  const shownTotal = sectors.reduce((a, s) => a + s.weight, 0) || 1;
  const share = (w: number) => (w / shownTotal) * 100;

  const legend = useMemo(() => {
    const named = sectors.filter((s) => s.sector !== 'Other');
    const other = sectors.find((s) => s.sector === 'Other');
    if (named.length <= 7 && sectors.length <= 8) return sectors;
    const head = named.slice(0, 6);
    const tail = [...named.slice(6), ...(other ? [other] : [])];
    return [
      ...head,
      {
        sector: 'Other',
        value: tail.reduce((a, s) => a + s.value, 0),
        weight: tail.reduce((a, s) => a + s.weight, 0),
        color: sectorColor('Other'),
      },
    ];
  }, [sectors]);

  const holdingName = (h: Holding) => (lang === 'en' ? compactName(h.issuer) : koName(h.ticker) ?? compactName(h.issuer));

  return (
    <>
      <Card style={{ marginHorizontal: S.screenX, marginTop: 18 }} pad={0}>
        <View style={{ flexDirection: 'row' }}>
          <Metric
            label={t('guru.metric.cagr')}
            value={g.cagr == null ? t('guru.notPublished') : `${g.cagr}%`}
            sub={g.cagrPeriod ?? t('guru.periodUnknown')}
            tone={g.cagr == null ? undefined : 'green'}
          />
          <View style={styles.vRule} />
          <Metric
            label={t('guru.metric.y1')}
            value={r?.oneYear == null ? '—' : `${r.oneYear > 0 ? '+' : ''}${r.oneYear}%`}
            sub={r ? t('guru.priceCoverage', { n: (r.coverageOneYear * 100).toFixed(0) }) : t('guru.noCalc')}
            tone={(r?.oneYear ?? 0) >= 0 ? 'green' : 'red'}
          />
        </View>
        <View style={styles.hRule} />
        <View style={{ flexDirection: 'row' }}>
          <Metric
            label={t('guru.metric.q')}
            value={r?.quarter == null ? '—' : `${r.quarter > 0 ? '+' : ''}${r.quarter}%`}
            sub={qSub}
            tone={(r?.quarter ?? 0) >= 0 ? 'green' : 'red'}
          />
          <View style={styles.vRule} />
          <Metric
            label={t('guru.metric.aum')}
            value={g.totalValueLabel ?? money(g.totalValue)}
            sub={g.positionCount ? `${num(g.positionCount)} ${t('guru.metric.positions')}` : t('guru.periodUnknown')}
          />
        </View>
      </Card>

      {g.history && g.history.length > 1 ? (
        <Card style={{ marginHorizontal: S.screenX, marginTop: 12 }} pad={16}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[T.h3, { fontSize: 14 }]}>{t('guru.trendTitle')}</Text>
            <Text style={[T.meta, { fontSize: 11 }]}>{t('guru.trendValue')}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 16 }}>
            {g.history.map((p, i) => {
              const max = Math.max(...(g.history ?? []).map((x) => x.v), 1);
              const h = Math.max(6, Math.round((p.v / max) * 74));
              const latest = i === g.history!.length - 1;
              return (
                <View key={p.d} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: 104 }}>
                  <Text
                    style={{ fontSize: 9, color: latest ? C.text : C.textFaint, fontVariant: ['tabular-nums'], marginBottom: 4 }}
                    numberOfLines={1}
                  >
                    {money(p.v)}
                  </Text>
                  <View style={{ width: '100%', height: h, borderRadius: 4, backgroundColor: latest ? C.amber : C.surfaceHi }} />
                  <Text style={{ fontSize: 9.5, color: latest ? C.text : C.textFaint, marginTop: 5 }}>{quarterShort(p.d)}</Text>
                </View>
              );
            })}
          </View>
          <Text style={[T.meta, { marginTop: 10, fontSize: 11 }]}>{t('guru.trendNote', { n: g.history.length })}</Text>
        </Card>
      ) : null}

      <Card style={{ marginHorizontal: S.screenX, marginTop: 12 }} pad={16}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[T.h3, { fontSize: 14 }]}>{t('guru.sector')}</Text>
          <Text style={[T.meta, { fontSize: 11 }]}>{t('guru.topPositions', { n: g.holdings.length })}</Text>
        </View>
        <View style={{ alignItems: 'center', marginTop: 14 }}>
          <Donut slices={sectors} size={208} thickness={24}>
            {top ? (
              <>
                <Text style={{ fontSize: 14, fontWeight: '700', color: C.text, letterSpacing: -0.2 }} numberOfLines={1}>
                  {sectorLabel(top.sector, lang)}
                </Text>
                <Text style={{ fontSize: 24, fontWeight: '700', color: C.text, marginTop: 2, fontVariant: ['tabular-nums'] }}>
                  {share(top.weight).toFixed(1)}%
                </Text>
                <Text style={{ fontSize: 11, color: C.textSub, marginTop: 2 }}>{money(top.value)}</Text>
              </>
            ) : null}
          </Donut>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 16 }}>
          {legend.map((sec) => (
            <View key={sec.sector} style={{ width: '50%', flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingRight: 6 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: sec.color }} />
              <Text style={{ flex: 1, fontSize: 11, color: C.textSub, marginLeft: 6 }} numberOfLines={1}>
                {sectorLabel(sec.sector, lang)}
              </Text>
              <Text style={{ fontSize: 11, fontWeight: '600', color: C.text, fontVariant: ['tabular-nums'] }}>
                {share(sec.weight).toFixed(1)}%
              </Text>
            </View>
          ))}
        </View>
        <Text style={[T.meta, { marginTop: 10, fontSize: 11 }]}>
          {t('guru.sectorNote', { n: g.holdings.length, p: (shownWeight * 100).toFixed(0) })}
        </Text>
      </Card>

      <View style={{ paddingHorizontal: S.screenX, marginTop: 18 }}>
        <PillTabs
          tabs={[
            { key: 'trades', label: t('guru.tab.trades') },
            { key: 'top', label: t('guru.tab.top') },
            ...(g.soldOut && g.soldOut.length ? [{ key: 'sold' as TabKey, label: t('guru.tab.sold') }] : []),
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>

      <View style={{ paddingHorizontal: S.screenX, marginTop: 12 }}>
        <Card pad={0}>
          {g.holdings.length === 0 ? (
            <Text style={[T.meta, { padding: 16 }]}>{t('guru.no13f')}</Text>
          ) : tab === 'sold' ? (
            (g.soldOut ?? []).map((so, i) => (
              <View key={`${so.cusip}-${i}`}>
                {i > 0 ? <View style={[styles.rowRule, { marginLeft: 58 }]} /> : null}
                <View style={styles.holdRow}>
                  <TickerBadge ticker={shortLabel(so.issuer)} sector={sectorOf(null, so.issuer)} size={32} />
                  <View style={{ flex: 1, marginLeft: 11 }}>
                    <Text style={[T.body, { fontSize: 13.5 }]} numberOfLines={1}>
                      {compactName(so.issuer)}
                    </Text>
                    <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]}>{t('guru.soldPrev', { v: money(so.prevValue) })}</Text>
                  </View>
                  <ChangeBadge change="sold" />
                </View>
              </View>
            ))
          ) : (
            (tab === 'trades' && trades.length > 0 ? trades : g.holdings).slice(0, 20).map((h, i) => (
              <View key={`${h.cusip}-${i}`}>
                {i > 0 ? <View style={[styles.rowRule, { marginLeft: 58 }]} /> : null}
                <Pressable
                  style={({ pressed }) => [styles.holdRow, { opacity: pressed ? 0.7 : 1 }]}
                  onPress={() => go({ name: 'stock', cusip: h.cusip, symbol: h.ticker })}
                  accessibilityLabel={`${compactName(h.issuer)}`}
                >
                  <TickerBadge ticker={h.ticker ?? shortLabel(h.issuer)} sector={sectorOf(h.ticker, h.issuer)} size={32} />
                  <View style={{ flex: 1, marginLeft: 11 }}>
                    <Text style={[T.body, { fontSize: 13.5 }]} numberOfLines={1}>
                      {holdingName(h)}
                    </Text>
                    <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]}>
                      {t('guru.weightValue', { w: weightText(h.weight), v: money(h.value) })}
                    </Text>
                    {h.estAvg != null ? (
                      <Text style={[T.meta, { marginTop: 2, fontSize: 11 }]} numberOfLines={1}>
                        {t('guru.estAvgShort', { p: usd(h.estAvg) })}
                        {h.premiumPct != null ? (
                          <Text style={{ color: h.premiumPct >= 0 ? C.greenBright : C.redBright, fontWeight: '700' }}>
                            {` · ${pctText(h.premiumPct)}`}
                          </Text>
                        ) : null}
                      </Text>
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <ChangeBadge change={h.change} delta={h.sharesDelta} />
                    {h.trend && h.trend.some((v) => v != null && v > 0) ? (
                      <TrendBars values={h.trend} width={54} height={14} color={C.amber} />
                    ) : (
                      <Text style={{ fontSize: 10, color: C.textFaint, fontVariant: ['tabular-nums'] }}>
                        {(h.shares / 1e6).toFixed(1)}M
                      </Text>
                    )}
                  </View>
                </Pressable>
              </View>
            ))
          )}
          {tab === 'trades' && trades.length === 0 && g.holdings.length > 0 ? (
            <Text style={[T.meta, { padding: 16 }]}>{t('guru.noTrades')}</Text>
          ) : null}
        </Card>
        {g.holdingsTotal && g.holdingsTotal > g.holdings.length ? (
          <Text style={[T.meta, { marginTop: 10, fontSize: 11.5 }]}>
            {t('guru.holdingsNote', { a: g.holdings.length, b: g.holdingsTotal })}
          </Text>
        ) : null}
        {g.holdings.length > 0 ? (
          <Text style={[T.meta, { marginTop: 8, fontSize: 11 }]}>{t('guru.estAvgNote')}</Text>
        ) : null}
        {g.cagrBasis ? (
          <Text style={[T.meta, { marginTop: 10, fontSize: 11.5 }]}>
            {lang === 'ko'
              ? `${t('guru.cagrBasis', { basis: g.cagrBasis })} ${t('guru.calcNote', {
                  n: g.holdingsShown ?? g.holdings.length,
                  p: (shownWeight * 100).toFixed(0),
                })}`
              : `Reported CAGR is based on ${g.cagrPeriod ?? 'the published period'}. The 13F figure is an estimate: price returns of the top ${
                  g.holdingsShown ?? g.holdings.length
                } positions (${(shownWeight * 100).toFixed(0)}% of the portfolio) weighted by position size.`}
          </Text>
        ) : (
          <Text style={[T.meta, { marginTop: 10, fontSize: 11.5 }]}>{t('guru.noCagrNote')}</Text>
        )}
      </View>
    </>
  );
}

/* ── Form 4 상세 ──────────────────────────────────────────────────────── */

const CODE_TONE: Record<string, 'green' | 'red' | 'blue' | 'purple' | 'amber' | 'neutral'> = {
  P: 'green',
  S: 'red',
  A: 'blue',
  M: 'purple',
  F: 'neutral',
  G: 'amber',
};

function Form4Body({ g, go, lang, compact }: { g: Guru; go: (r: Route) => void; lang: 'en' | 'ko'; compact?: boolean }) {
  const t = useTranslate(lang);
  const f = g.form4;
  if (!f) return null;
  const shares = f.sharesOwned || 0;
  const latest = f.transactions.find((x) => x.code === 'P' || x.code === 'S') ?? f.transactions[0];
  const latestTone = latest?.code === 'P' ? 'green' : latest?.code === 'S' ? 'red' : undefined;

  return (
    <>
      {compact ? <Text style={[T.micro, { paddingHorizontal: S.screenX, paddingTop: 22 }]}>{t('guru.insiderTitle')}</Text> : null}
      {compact ? <Text style={[T.h2, { paddingHorizontal: S.screenX, paddingTop: 6 }]}>{t('guru.insiderSection')}</Text> : null}

      <Card style={{ marginHorizontal: S.screenX, marginTop: compact ? 10 : 18 }} pad={0}>
        <View style={{ flexDirection: 'row' }}>
          <Metric
            label={t('guru.metric.shares')}
            value={shares ? fmtInt(shares) : '—'}
            sub={shares ? t('guru.asOf', { d: ymd(f.ownershipAsOf) }) : t('guru.noFullStake')}
          />
          <View style={styles.vRule} />
          <Metric label={t('guru.metric.stakeValue')} value={f.marketValueLabel ?? '—'} sub={t('guru.stakeFormula')} />
        </View>
        <View style={styles.hRule} />
        <View style={{ flexDirection: 'row' }}>
          <Metric label={t('guru.metric.latestFiling')} value={ymd(f.latestDate)} sub={f.ticker} />
          <View style={styles.vRule} />
          <Metric
            label={t('guru.metric.latestTrade')}
            value={latest ? fmtInt(latest.shares) : '—'}
            sub={latest ? `${form4TxLabel(lang, latest.code, latest.label)} · ${ymd(latest.date)}` : t('guru.noTrade')}
            tone={latestTone}
          />
        </View>
      </Card>

      <View style={{ paddingHorizontal: S.screenX, marginTop: 14 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn
            label={t('guru.chart', { ticker: f.ticker })}
            variant="outline"
            small
            icon="trendUp"
            onPress={() => go({ name: 'stock', symbol: f.ticker, label: lang === 'ko' ? koName(f.ticker) ?? f.issuer : f.issuer })}
          />
          {latest?.url ? (
            <Btn
              label={t('guru.secSource')}
              variant="quiet"
              small
              icon="arrowUpRight"
              onPress={() => Linking.openURL(latest.url!).catch(() => {})}
            />
          ) : null}
        </View>
      </View>

      <View style={{ paddingHorizontal: S.screenX, marginTop: 12 }}>
        <Card pad={0}>
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 }}
          >
            <Text style={[T.h3, { fontSize: 14 }]}>{t('guru.recentForm4')}</Text>
            <Pill label="SEC Form 4" tone="amber" />
          </View>
          <View style={[styles.rowRule, { marginHorizontal: 16 }]} />
          {f.transactions.length === 0 ? (
            <Text style={[T.meta, { padding: 16 }]}>{t('guru.noRecentTx')}</Text>
          ) : (
            f.transactions.map((tx, i) => (
              <View key={`${tx.date}-${i}`}>
                {i > 0 ? <View style={[styles.rowRule, { marginLeft: 16 }]} /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 16 }}>
                  <View style={{ width: 52 }}>
                    <Text style={{ fontSize: 11, fontWeight: '600', color: C.textSub, fontVariant: ['tabular-nums'] }}>
                      {tx.date ? tx.date.slice(5).replace('-', '.') : '—'}
                    </Text>
                    <Text style={{ fontSize: 9.5, color: C.textFaint, marginTop: 2 }}>{tx.date?.slice(0, 4) ?? ''}</Text>
                  </View>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Pill label={form4TxLabel(lang, tx.code, tx.label)} tone={CODE_TONE[tx.code] ?? 'neutral'} />
                    <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 4 }} numberOfLines={1}>
                      {tx.security || (tx.derivative ? t('guru.derivative') : t('guru.common'))}
                      {tx.price != null ? ` · $${tx.price.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : ''}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: '700',
                        color: tx.code === 'P' ? C.greenBright : tx.code === 'S' || tx.disposed ? C.redBright : C.textSub,
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      {tx.disposed ? '−' : '+'}
                      {fmtInt(tx.shares)}
                    </Text>
                    <Text style={{ fontSize: 10, color: C.textFaint, marginTop: 2, fontVariant: ['tabular-nums'] }}>
                      {txValue(tx.value, t('guru.noTrade'))}
                      {tx.sharesAfter != null ? t('guru.remaining', { n: fmtInt(tx.sharesAfter) }) : ''}
                    </Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </Card>
        <Text style={[T.meta, { marginTop: 10, fontSize: 11 }]}>{t('guru.form4Note')}</Text>
      </View>
    </>
  );
}

function Metric({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  tone?: 'green' | 'red';
}) {
  const color = tone === 'green' ? C.greenBright : tone === 'red' ? C.redBright : C.text;
  return (
    <View style={{ flex: 1, padding: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Text style={{ fontSize: 10.5, color: C.textSub, fontWeight: '600' }}>{label}</Text>
        {tone ? <Icon name="trendUp" size={11} color={color} strokeWidth={2.4} /> : null}
      </View>
      <Text style={{ fontSize: 20, fontWeight: '700', color, marginTop: 6, letterSpacing: -0.5, fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
      <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 3 }} numberOfLines={1}>
        {sub}
      </Text>
    </View>
  );
}

/** 티커가 없는 공시 종목은 회사명 머리글자로 배지를 만든다. */
function shortLabel(issuer: string): string {
  return compactName(issuer).replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase();
}

const styles = StyleSheet.create({
  nav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: S.screenX,
    paddingTop: 14,
    paddingBottom: 8,
  },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.screenX, paddingTop: 6 },
  vRule: { width: S.rule, backgroundColor: C.border },
  hRule: { height: S.rule, backgroundColor: C.border },
  noteBar: { width: 2, borderRadius: 2, backgroundColor: C.amber, marginRight: 10 },
  holdRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16 },
  rowRule: { height: S.rule, backgroundColor: C.border },
});
