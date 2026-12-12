import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Avatar, Card, Disclaimer, IconButton, Pill, SectionTitle, TickerBadge } from '../components/UI';
import { CongressMemberRow, CongressTradeRow, PartyBadge } from '../components/Congress';
import { Icon } from '../components/Icon';
import {
  assetKind,
  amountRange,
  congress,
  congressMembers,
  memberById,
  recentCongressTrades,
  tradesByMember,
  partyOf,
  volumeText,
} from '../data/congress';
import { dateLabel, useTranslate, type Lang } from '../lib/i18n';
import { sectorOf } from '../data/sectors';
import type { Route } from '../nav';
import type { CongressTrade } from '../types';

/** 의원 목록: 추정 거래액 순 / 최신 공시 순. */
export function CongressListScreen({ lang, go, back }: { lang: Lang; go: (r: Route) => void; back: () => void }) {
  const t = useTranslate(lang);
  const [sort, setSort] = useState<'volume' | 'recent'>('volume');

  const members = useMemo(() => {
    const list = [...congressMembers];
    if (sort === 'recent') list.sort((a, b) => (b.lastTrade ?? '').localeCompare(a.lastTrade ?? ''));
    return list;
  }, [sort]);

  const feed = recentCongressTrades(12, true);

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
      <View style={styles.nav}>
        <IconButton name="arrowLeft" onPress={back} accessibilityLabel={t('common.back')} />
        <Text style={[T.h3, { fontSize: 13.5, color: C.textSub }]}>{t('congress.title')}</Text>
        <View style={{ width: 38 }} />
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <Text style={[T.micro, { color: C.purple }]}>{t('congress.kicker')}</Text>
        <Text style={[T.display, { marginTop: 8 }]}>{t('congress.title')}</Text>
        <Text style={[T.meta, { marginTop: 8, lineHeight: 18 }]}>{t('congress.sub')}</Text>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
          <Pill label={t('congress.members', { n: congressMembers.length })} tone="neutral" />
          <Pill label={t('congress.trades', { n: congress.tradeCount })} tone="neutral" />
          <Pill label={`STOCK Act · ${congress.year}`} tone="purple" />
        </View>
      </View>

      <View style={{ paddingHorizontal: S.screenX, marginTop: 16 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <SortChip label={t('congress.sortVolume')} on={sort === 'volume'} onPress={() => setSort('volume')} />
          <SortChip label={t('congress.sortRecent')} on={sort === 'recent'} onPress={() => setSort('recent')} />
        </View>
      </View>

      <View style={{ paddingHorizontal: S.screenX, marginTop: 10 }}>
        <Card pad={0}>
          {members.map((m, i) => (
            <CongressMemberRow
              key={m.id}
              member={m}
              rank={i + 1}
              lang={lang}
              rule={i > 0}
              onPress={() => go({ name: 'congress', id: m.id })}
            />
          ))}
        </Card>
      </View>

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle label={t('congress.feed')} />
        <Card pad={0}>
          {feed.map((tr, i) => (
            <CongressTradeRow
              key={`${tr.m}-${tr.d}-${tr.t}-${i}`}
              trade={tr}
              member={memberById(tr.m)}
              lang={lang}
              rule={i > 0}
              onPressMember={() => go({ name: 'congress', id: tr.m })}
              onPressStock={() => tr.t && go({ name: 'stock', symbol: tr.t ?? undefined, label: tr.a })}
            />
          ))}
        </Card>
      </View>

      <Text style={{ fontSize: 10.5, lineHeight: 16, color: C.textFaint, paddingHorizontal: S.screenX, paddingTop: 16 }}>
        {t('congress.disclaimer')}
      </Text>
      <Disclaimer tight />
    </ScrollView>
  );
}

/** 의원 한 명: 요약 지표 + 많이 거래한 티커 + 전체 거래. */
export function CongressScreen({ id, lang, go, back }: { id: string; lang: Lang; go: (r: Route) => void; back: () => void }) {
  const t = useTranslate(lang);
  const m = memberById(id);
  const [equitiesOnly, setEquitiesOnly] = useState(true);

  if (!m) {
    return (
      <View style={{ padding: S.screenX }}>
        <Text style={T.body}>{t('congress.notFound')}</Text>
      </View>
    );
  }

  const p = partyOf(m);
  const name = lang === 'en' ? m.nameEn : m.nameKo;
  const all = tradesByMember(m.id);
  const trades = equitiesOnly ? all.filter((x) => !!x.t) : all;

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
      <View style={styles.nav}>
        <IconButton name="arrowLeft" onPress={back} accessibilityLabel={t('common.back')} />
        <Text style={[T.h3, { fontSize: 13.5, color: C.textSub }]}>{t('guru.titleCongress')}</Text>
        <View style={{ width: 38 }} />
      </View>

      <View style={{ paddingHorizontal: S.screenX, flexDirection: 'row', alignItems: 'center' }}>
        <Avatar name={m.nameEn} guruId={m.id} size={62} />
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={T.h1} numberOfLines={1}>
            {name}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
            <PartyBadge code={p.code} color={p.color} />
            <Text style={{ fontSize: 11.5, color: C.textSub }}>
              {m.chamber === 'Senate' ? 'U.S. Senate' : 'U.S. House'} · {m.chamberState}
            </Text>
            <Pill label={t('congress.badge')} tone="purple" />
          </View>
        </View>
      </View>

      <View style={{ paddingHorizontal: S.screenX, marginTop: 16 }}>
        <Card pad={0}>
          <View style={{ flexDirection: 'row' }}>
            <Metric label={t('congress.estVolume')} value={volumeText(m.volume)} sub={t('congress.volumeNote')} />
            <View style={styles.vRule} />
            <Metric label={t('congress.totalTrades')} value={String(m.trades)} sub={t('congress.buysSells', { b: m.buys, s: m.sells })} />
          </View>
          <View style={styles.hRule} />
          <View style={{ flexDirection: 'row' }}>
            <Metric label={t('congress.latest')} value={dateLabel(lang, m.lastTrade)} sub={t('congress.filed', { d: dateLabel(lang, m.lastFiling) })} />
            <View style={styles.vRule} />
            <Metric
              label={t('congress.tickersTraded')}
              value={m.tickers.length ? `${m.tickers.length}` : '—'}
              sub={t('congress.distinctTickers')}
            />
          </View>
        </Card>
      </View>

      {m.tickers.length ? (
        <View style={{ paddingHorizontal: S.screenX }}>
          <SectionTitle label={t('congress.topTickers')} />
          <Card pad={0}>
            {m.tickers.slice(0, 6).map((tk, i) => (
              <View key={tk.t}>
                {i > 0 ? <View style={[styles.rule, { marginLeft: 58 }]} /> : null}
                <Pressable
                  style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                  onPress={() => go({ name: 'stock', symbol: tk.t })}
                  accessibilityLabel={`${tk.t} ${t('stock.watch')}`}
                >
                  <TickerBadge ticker={tk.t} sector={sectorOf(tk.t, tk.t)} size={30} />
                  <View style={{ flex: 1, marginLeft: 11 }}>
                    <Text style={[T.h3, { fontSize: 14 }]}>{tk.t}</Text>
                    <Text style={[T.meta, { fontSize: 10.5, marginTop: 2 }]}>
                      {t('congress.buysSells', { b: tk.buys, s: tk.sells })}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] }}>
                    {volumeText(tk.value)}
                  </Text>
                </Pressable>
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      <View style={{ paddingHorizontal: S.screenX }}>
        <SectionTitle
          label={equitiesOnly ? t('congress.onlyEquities') : t('congress.allTrades')}
          right={equitiesOnly ? t('congress.allTrades') : t('congress.onlyEquities')}
          onRight={() => setEquitiesOnly((v) => !v)}
        />
        <Card pad={0}>
          {trades.length === 0 ? (
            <Text style={[T.meta, { padding: 16 }]}>{t('congress.empty')}</Text>
          ) : (
            trades.slice(0, 40).map((tr, i) => (
              <CongressTradeRow
                key={`${tr.d}-${tr.t ?? tr.a}-${tr.lo}-${i}`}
                trade={tr}
                member={m}
                lang={lang}
                rule={i > 0}
                onPressStock={() => tr.t && go({ name: 'stock', symbol: tr.t ?? undefined, label: tr.a })}
              />
            ))
          )}
        </Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 }}>
          <Icon name="arrowUpRight" size={12} color={C.textFaint} />
          <Text style={{ fontSize: 10.5, color: C.textFaint }}>
            {assetKindLabel(trades[0], lang) ? `${assetKindLabel(trades[0], lang)} · ` : ''}
            {t('congress.source')}: {m.chamber === 'Senate' ? 'efdsearch.senate.gov' : 'disclosures-clerk.house.gov'}
          </Text>
        </View>
      </View>

      <Text style={{ fontSize: 10.5, lineHeight: 16, color: C.textFaint, paddingHorizontal: S.screenX, paddingTop: 14 }}>
        {t('congress.disclaimer')}
      </Text>
      <Disclaimer tight />
    </ScrollView>
  );
}

function assetKindLabel(tr: CongressTrade | undefined, lang: Lang): string | null {
  if (!tr) return null;
  const k = assetKind(tr);
  const map: Record<string, { en: string; ko: string }> = {
    stock: { en: 'Stock', ko: '주식' },
    option: { en: 'Option', ko: '옵션' },
    bond: { en: 'Bond', ko: '채권' },
    fund: { en: 'Fund', ko: '펀드' },
    other: { en: 'Other', ko: '기타' },
  };
  return map[k][lang];
}

function SortChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        borderRadius: S.pill,
        paddingHorizontal: 12,
        paddingVertical: 6,
        backgroundColor: on ? C.surfaceHi : 'transparent',
        borderWidth: 1,
        borderColor: on ? C.borderStrong : C.border,
      }}
    >
      <Text style={{ fontSize: 11.5, fontWeight: '700', color: on ? C.text : C.textSub }}>{label}</Text>
    </Pressable>
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <View style={{ flex: 1, padding: 14 }}>
      <Text style={{ fontSize: 10.5, color: C.textSub, fontWeight: '600' }}>{label}</Text>
      <Text style={{ fontSize: 19, fontWeight: '700', color: C.text, marginTop: 6, letterSpacing: -0.4, fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
      <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 3 }} numberOfLines={2}>
        {sub}
      </Text>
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
  vRule: { width: S.rule, backgroundColor: C.border },
  hRule: { height: S.rule, backgroundColor: C.border },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 14 },
  rule: { height: S.rule, backgroundColor: C.border },
});
