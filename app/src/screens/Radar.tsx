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
import { CongressSection } from '../components/Congress';
import { MarketStrip } from '../components/MarketStrip';
import { compactName, data, flowTotals, fresh13dList, guruName, latestLabel, money, overlapStocks, stockByCusip, weightText } from '../data';
import { Fresh13DCard } from '../components/Fresh13D';
import { congressMembers, recentCongressTrades } from '../data/congress';
import { koName } from '../data/ko';
import { sectorOf } from '../data/sectors';
import { useStore } from '../store';
import { loadQuotes, percentText, priceText, type MarketChart } from '../lib/market';
import { form4TxLabel, useTranslate } from '../lib/i18n';
import type { Route } from '../nav';
import type { Guru, Holding } from '../types';

export function RadarScreen({ go }: { go: (r: Route) => void }) {
  const { proActive, openPro, follows, lang } = useStore();
  const t = useTranslate(lang);
  const pro = proActive;
  const hero = data.consensus[0];
  const rest = data.consensus.slice(1);
  const visible = pro ? rest : rest.slice(0, 4);
  const locked = pro ? 0 : Math.max(0, rest.length - visible.length);
  const followed = data.gurus.filter((g) => follows.includes(g.id) && g.holdings.length > 0);
  const flow = useMemo(() => flowTotals(), []);
  const congressTrades = useMemo(() => recentCongressTrades(4, true), []);
  const fresh = useMemo(() => fresh13dList().slice(0, 4), []);
  const overlapAll = useMemo(() => overlapStocks(), []);
  const overlap = overlapAll.slice(0, 5);

  const openFresh = (b: ReturnType<typeof fresh13dList>[number]) => {
    const stock = b.cusip ? stockByCusip(b.cusip) : undefined;
    if (stock || b.ticker) {
      go({
        name: 'stock',
        cusip: stock?.cusip ?? b.cusip ?? undefined,
        symbol: stock?.ticker ?? b.ticker ?? undefined,
        label: b.issuer ?? undefined,
      });
    } else {
      go({ name: 'guru', id: b.guruId });
    }
  };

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

  const changeText = (c: Holding['change']) =>
    c === 'new' ? t('change.new') : c === 'increase' ? t('change.increase') : t('change.decrease');

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
      {/* 홈 최상단 — 블룸버그식 라이브 티커 스트립(탭하면 MACRO PULSE 상세) */}
      <MarketStrip go={go} />
      <View style={styles.top}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={styles.wordmark}>GURU PICK</Text>
          <IconButton
            name="bell"
            onPress={() => (pro ? go({ name: 'settings' }) : openPro('alerts'))}
            accessibilityLabel={t('notif.status')}
          />
        </View>
        <Text style={[T.micro, { marginTop: 16 }]}>{t('radar.latestFiling', { quarter: latestLabel(lang).replace(' 13F', '') })}</Text>
        <Text style={[T.display, { marginTop: 8 }]}>{t('radar.headline')}</Text>
        <Text style={[T.meta, { marginTop: 8 }]}>
          {t('radar.stats', { funds: data.guruCount, insiders: data.form4Count ?? 0, tickers: data.consensus.length })}
        </Text>
      </View>

      {hero ? (
        <Card style={{ marginHorizontal: S.screenX, marginTop: 18 }} pad={16} onPress={() => go({ name: 'stock', cusip: hero.cusip })}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[T.micro, { color: C.amber }]}>{t('radar.hot')}</Text>
            <Pill label={t('radar.buyers', { n: hero.buyerCount })} tone="green" />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 16 }}>
            <TickerBadge ticker={hero.ticker} sector={sectorOf(hero.ticker, hero.issuer)} size={46} />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[T.h2, { fontSize: 18 }]} numberOfLines={2}>
                {lang === 'en' ? compactName(hero.issuer) : koName(hero.ticker) ?? compactName(hero.issuer)}
              </Text>
              <Text style={[T.meta, { marginTop: 3 }]} numberOfLines={1}>
                {hero.ticker ?? '—'} · {t('radar.commonHolding')}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 18 }}>
            <View style={{ flexDirection: 'row', flex: 1, alignItems: 'center' }}>
              {hero.buyers.slice(0, 5).map((b, i) => (
                <View key={b.guruId} style={{ marginLeft: i === 0 ? 0 : -9 }}>
                  <Avatar name={lang === 'en' ? guruName(data.gurus.find((g) => g.id === b.guruId), 'en') : b.nameKo} guruId={b.guruId} size={28} />
                </View>
              ))}
              <Text style={[T.meta, { marginLeft: 10 }]}>
                {hero.buyers.length > 5
                  ? `+${hero.buyers.length - 5}`
                  : t('common.people', { n: hero.buyers.length })}
              </Text>
            </View>
            <Text style={[T.numSm, { fontSize: 14, color: C.text }]}>{hero.totalValueLabel}</Text>
          </View>
        </Card>
      ) : null}

      <CryptoStrip go={go} lang={lang} />

      <Card style={{ marginHorizontal: S.screenX, marginTop: 12 }} pad={16}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[T.micro, { color: C.textSub }]}>{t('radar.moneyflow')}</Text>
          <Text style={[T.meta, { fontSize: 11 }]}>{latestLabel(lang)}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 14, gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 20, fontWeight: '700', color: C.greenBright, fontVariant: ['tabular-nums'] }}>
              {money(flow.bought)}
            </Text>
            <Text style={[T.meta, { marginTop: 2 }]}>{t('radar.bought', { n: flow.buys })}</Text>
          </View>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 20, fontWeight: '700', color: C.redBright, fontVariant: ['tabular-nums'] }}>
              {money(flow.sold)}
            </Text>
            <Text style={[T.meta, { marginTop: 2 }]}>{t('radar.sold', { n: flow.sells })}</Text>
          </View>
        </View>
        <View style={{ marginTop: 12 }}>
          <FlowBar bought={flow.bought} sold={flow.sold} />
        </View>
        <Text style={[T.meta, { marginTop: 10, fontSize: 11 }]}>{t('radar.flowNote', { n: data.gurusWithData })}</Text>
      </Card>

      <Form4Strip go={go} lang={lang} />

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label={t('radar.recent')} />
        <Card pad={0}>
          {recent.map(({ g, h }, i) => (
            <View key={g.id}>
              {i > 0 ? <View style={[styles.rowRule, { marginLeft: 64 }]} /> : null}
              <Pressable
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                onPress={() => go({ name: 'guru', id: g.id })}
                accessibilityLabel={`${guruName(g, lang)} — ${t('guru.title')}`}
              >
                <Avatar name={g.nameEn || g.nameKo} guruId={g.id} size={40} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[T.h3, { fontSize: 14.5 }]} numberOfLines={1}>
                    {guruName(g, lang)}
                  </Text>
                  <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>
                    {changeText(h.change)} · {lang === 'en' ? compactName(h.issuer) : koName(h.ticker) ?? compactName(h.issuer)}{' '}
                    {weightText(h.weight)}
                  </Text>
                </View>
                <Icon name="chevronRight" size={17} color={C.textFaint} />
              </Pressable>
            </View>
          ))}
          {recent.length === 0 ? <Text style={[T.meta, { padding: 16 }]}>{t('radar.emptyRecent')}</Text> : null}
        </Card>
      </View>

      <CongressSection
        members={congressMembers}
        trades={congressTrades}
        lang={lang}
        onPressAll={() => go({ name: 'congressList' })}
        onPressMember={(id) => go({ name: 'congress', id })}
        onPressStock={(tr) => tr.t && go({ name: 'stock', symbol: tr.t ?? undefined, label: tr.a })}
      />

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label={t('radar.radar')} right={pro ? undefined : t('radar.seeAllPro')} onRight={() => openPro('radar')} />
        <Card pad={0}>
          {visible.map((c, i) => (
            <View key={c.cusip}>
              {i > 0 ? <View style={styles.rowRule} /> : null}
              <Pressable
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                onPress={() => go({ name: 'stock', cusip: c.cusip })}
                accessibilityLabel={`${compactName(c.issuer)}`}
              >
                <Text style={styles.rank}>{String(i + 2).padStart(2, '0')}</Text>
                <TickerBadge ticker={c.ticker} sector={sectorOf(c.ticker, c.issuer)} size={34} />
                <View style={{ flex: 1, marginLeft: 11 }}>
                  <Text style={[T.h3, { fontSize: 14.5 }]} numberOfLines={1}>
                    {lang === 'en' ? compactName(c.issuer) : koName(c.ticker) ?? compactName(c.issuer)}
                  </Text>
                  <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>
                    {c.ticker ? `${c.ticker} · ` : ''}
                    {c.buyers
                      .slice(0, 2)
                      .map((b) => (lang === 'en' ? guruName(data.gurus.find((g) => g.id === b.guruId), 'en') : b.nameKo))
                      .join(', ')}
                    {c.buyers.length > 2 ? ` +${c.buyers.length - 2}` : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 5 }}>
                  <Pill label={t('common.people', { n: c.buyerCount })} tone="green" />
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
                <Text style={[T.h3, { fontSize: 13.5 }]}>{t('radar.lockedTitle', { n: locked })}</Text>
                <Text style={[T.meta, { marginTop: 2 }]}>{t('radar.lockedBody')}</Text>
              </View>
              <Icon name="chevronRight" size={17} color={C.textSub} />
            </View>
          </Card>
        ) : null}
      </View>

      {followed.length > 0 ? (
        <View style={{ paddingHorizontal: S.screenX }}>
          <SectionTitle label={t('radar.followed')} />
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
                      <Text style={[T.h3, { fontSize: 14 }]}>{guruName(g, lang)}</Text>
                      <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>
                        {changeText(h.change)} · {lang === 'en' ? compactName(h.issuer) : koName(h.ticker) ?? compactName(h.issuer)}{' '}
                        {weightText(h.weight)}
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
        <SectionTitle
          label={t('radar.fresh13d')}
          right={t('radar.fresh13dAll')}
          onRight={() => go({ name: 'fresh13d' })}
        />
        <Card pad={0}>
          {fresh.map((b, i) => (
            <View key={b.id ?? `${b.guruId}-${b.accession}-${i}`}>
              {i > 0 ? <View style={styles.rowRule} /> : null}
              <Fresh13DCard item={b} lang={lang} compact onPress={() => openFresh(b)} />
            </View>
          ))}
          {fresh.length === 0 ? <Text style={[T.meta, { padding: 16 }]}>{t('radar.bulkEmpty')}</Text> : null}
        </Card>
        <Text style={[T.meta, { marginTop: 8, fontSize: 11 }]}>{t('radar.freshNote')}</Text>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle
          label={t('radar.overlap')}
          right={t('radar.overlapAll')}
          onRight={() => go({ name: 'overlap' })}
        />
        <Card pad={0}>
          {overlap.map((o, i) => (
            <View key={o.cusip}>
              {i > 0 ? <View style={styles.rowRule} /> : null}
              <Pressable
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                onPress={() => go({ name: 'stock', cusip: o.cusip, symbol: o.ticker })}
                accessibilityLabel={`${compactName(o.issuer)} — ${t('overlap.title')}`}
              >
                <Text style={styles.rank}>{String(i + 1).padStart(2, '0')}</Text>
                <TickerBadge ticker={o.ticker} sector={sectorOf(o.ticker, o.issuer)} size={34} />
                <View style={{ flex: 1, marginLeft: 11 }}>
                  <Text style={[T.h3, { fontSize: 14.5 }]} numberOfLines={1}>
                    {lang === 'en' ? compactName(o.issuer) : koName(o.ticker) ?? compactName(o.issuer)}
                  </Text>
                  <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>
                    {o.ticker ? `${o.ticker} · ` : ''}
                    {t('overlap.holders', { n: o.holderCount })} · {t('radar.overlapNew', { n: o.newBuyerCount })}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 5 }}>
                  <Pill label={t('overlap.buying', { n: o.buyerCount })} tone="green" />
                  <Text style={[T.meta, { fontSize: 11 }]}>{o.totalValueLabel}</Text>
                </View>
              </Pressable>
            </View>
          ))}
        </Card>
        <Text style={[T.meta, { marginTop: 8, fontSize: 11 }]}>
          {t('radar.overlapNote', { n: overlapAll.length })}
        </Text>
      </View>

      {!pro ? <AdSlot onUpgrade={() => openPro('general')} /> : null}
      <Disclaimer />
    </ScrollView>
  );
}

function Form4Strip({ go, lang }: { go: (r: Route) => void; lang: 'en' | 'ko' }) {
  const t = useTranslate(lang);
  const rows = data.gurus
    .filter((g) => g.kind === 'form4' && g.form4)
    .sort((a, b) => (b.totalValue ?? 0) - (a.totalValue ?? 0))
    .slice(0, 4);
  if (!rows.length) return null;
  return (
    <View style={{ paddingHorizontal: S.screenX }}>
      <SectionTitle
        label={t('radar.form4')}
        right={t('radar.form4All')}
        onRight={() => go({ name: 'ranking' })}
      />
      <Card pad={0}>
        {rows.map((g, i) => {
          const txs = g.form4?.transactions ?? [];
          const tx = txs.find((x) => x.code === 'P' || x.code === 'S') ?? txs[0];
          return (
            <View key={g.id}>
              {i > 0 ? <View style={[styles.rowRule, { marginLeft: 64 }]} /> : null}
              <Pressable
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                onPress={() => go({ name: 'guru', id: g.id })}
                accessibilityLabel={`${guruName(g, lang)} — ${t('guru.titleInsider')}`}
              >
                <Avatar name={g.nameEn || g.nameKo} guruId={g.id} size={40} />
                <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
                  <Text style={[T.h3, { fontSize: 14.5 }]} numberOfLines={1}>
                    {guruName(g, lang)}
                  </Text>
                  <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>
                    {g.form4?.ticker} · {tx ? `${form4TxLabel(lang, tx.code, tx.label)} ${tx.shares.toLocaleString('en-US')}` : t('radar.form4NoTrade')}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] }}>
                    {money(g.totalValue)}
                  </Text>
                  <Text style={{ fontSize: 10, color: C.textFaint, marginTop: 2 }}>{t('radar.positionValue')}</Text>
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
  { sym: 'BTC-USD', en: 'Bitcoin', ko: '비트코인', short: 'BTC' },
  { sym: 'ETH-USD', en: 'Ethereum', ko: '이더리움', short: 'ETH' },
  { sym: 'SOL-USD', en: 'Solana', ko: '솔라나', short: 'SOL' },
  { sym: 'XRP-USD', en: 'XRP', ko: '리플', short: 'XRP' },
  { sym: 'DOGE-USD', en: 'Dogecoin', ko: '도지코인', short: 'DOGE' },
];

/** 홈의 주요 코인 가로 스크롤. 시세는 market-data 프록시에서 한 번에 받는다. */
function CryptoStrip({ go, lang }: { go: (r: Route) => void; lang: 'en' | 'ko' }) {
  const t = useTranslate(lang);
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
        <SectionTitle label={t('radar.crypto')} right={t('common.search')} onRight={() => go({ name: 'search' })} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: S.screenX, gap: 9 }}>
        {CRYPTO.map((c) => {
          const q = quotes[c.sym];
          const pct = q?.changePercent ?? null;
          const tone = pct == null ? C.textSub : pct >= 0 ? C.greenBright : C.redBright;
          const label = lang === 'en' ? c.en : c.ko;
          return (
            <Pressable
              key={c.sym}
              onPress={() => go({ name: 'stock', symbol: c.sym, label })}
              style={({ pressed }) => ({
                width: 136,
                borderRadius: S.radiusSm,
                borderWidth: 1,
                borderColor: C.border,
                backgroundColor: C.surface,
                padding: 12,
                opacity: pressed ? 0.75 : 1,
              })}
              accessibilityLabel={t('radar.cryptoPrice', { name: label })}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <TickerBadge ticker={c.short} sector="Crypto" size={26} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: C.text }} numberOfLines={1}>
                  {label}
                </Text>
              </View>
              <Text
                style={{ fontSize: 15, fontWeight: '700', color: C.text, marginTop: 10, fontVariant: ['tabular-nums'] }}
                numberOfLines={1}
              >
                {q?.price != null ? priceText(q.price, q.currency) : '—'}
              </Text>
              <Text style={{ fontSize: 11, fontWeight: '700', color: tone, marginTop: 2, fontVariant: ['tabular-nums'] }}>
                {q?.price != null ? percentText(pct) : t('radar.cryptoLoading')}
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
