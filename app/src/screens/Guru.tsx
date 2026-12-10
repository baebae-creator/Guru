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
  TickerBadge,
} from '../components/UI';
import { Donut } from '../components/Charts';
import { Icon } from '../components/Icon';
import { compactName, guruById, money, num, weightText } from '../data';
import { koName } from '../data/ko';
import { sectorBreakdown, sectorColor, sectorLabel, sectorOf } from '../data/sectors';
import { useStore } from '../store';
import type { Route } from '../nav';
import type { Guru, Holding } from '../types';

type TabKey = 'trades' | 'top' | 'sold';

const fmtInt = (v: number | null | undefined) =>
  v == null ? '—' : v.toLocaleString('en-US', { maximumFractionDigits: 0 });

const ymd = (d: string | null | undefined) => (d ? d.replace(/-/g, '.') : '—');

/** Form 4 거래 금액 표기($141.6B, $8.4M). */
function txValue(v: number | null | undefined): string {
  if (v == null) return '금액 미상';
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(0)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
  return `$${v.toFixed(0)}`;
}

export function GuruScreen({ id, go, back }: { id: string; go: (r: Route) => void; back: () => void }) {
  const g = guruById(id);
  const { isFollowing, toggleFollow, openPro, pro } = useStore();

  if (!g) {
    return (
      <View style={{ padding: S.screenX }}>
        <Text style={T.body}>구루 정보를 찾지 못했습니다.</Text>
      </View>
    );
  }

  const following = isFollowing(g.id);
  const isF4Only = g.kind === 'form4';
  const f4 = g.form4;

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
      <View style={styles.nav}>
        <IconButton name="arrowLeft" onPress={back} accessibilityLabel="뒤로" />
        <Text style={[T.h3, { fontSize: 13.5, color: C.textSub }]} numberOfLines={1}>
          {isF4Only ? '내부자 상세' : '구루 상세'}
        </Text>
        <IconButton
          name="bell"
          active={following}
          color={following ? C.amber : C.text}
          onPress={() => (pro ? go({ name: 'settings' }) : openPro('alerts'))}
          accessibilityLabel="알림"
        />
      </View>

      <View style={styles.head}>
        <Avatar name={g.nameEn || g.nameKo} guruId={g.id} size={62} />
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={T.h1} numberOfLines={1}>
            {g.nameKo}
          </Text>
          <Text style={[T.meta, { marginTop: 4 }]} numberOfLines={1}>
            {g.fund}
          </Text>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            {!isF4Only ? <Pill label={`랭킹 ${g.rank}위`} tone="amber" /> : null}
            {f4 ? <Pill label="FORM 4 · 내부자" tone="purple" /> : null}
            {following ? <Pill label="팔로잉" tone="green" /> : null}
          </View>
        </View>
      </View>

      <View style={{ paddingHorizontal: S.screenX, marginTop: 16 }}>
        <Btn
          label={following ? '팔로잉' : '팔로우'}
          variant={following ? 'outline' : 'solid'}
          icon={following ? 'check' : 'plus'}
          onPress={() => toggleFollow(g.id)}
        />
        <Text style={[T.meta, { textAlign: 'center', marginTop: 8, fontSize: 11.5 }]}>
          {following
            ? isF4Only
              ? '팔로잉 목록에 추가했습니다'
              : '이 구루의 새 13F가 나오면 알려 드립니다'
            : pro
              ? '팔로우하면 이 구루의 매매 변동을 모아 봅니다'
              : '무료 버전은 구루 1명까지 팔로우할 수 있습니다'}
        </Text>
      </View>

      {isF4Only && f4 ? <Form4Body g={g} go={go} /> : null}
      {!isF4Only ? <ThirteenFBody g={g} go={go} /> : null}

      {g.note || g.dataNote ? (
        <Card style={{ marginHorizontal: S.screenX, marginTop: 12, backgroundColor: C.surfaceAlt }} pad={14}>
          {g.note ? (
            <View style={{ flexDirection: 'row' }}>
              <View style={styles.noteBar} />
              <Text style={{ flex: 1, fontSize: 11.5, lineHeight: 17, color: C.textSub }}>{g.note}</Text>
            </View>
          ) : null}
          {g.dataNote ? (
            <Text style={{ fontSize: 11.5, lineHeight: 17, color: C.textSub, marginTop: g.note ? 8 : 0 }}>
              {g.dataNote}
            </Text>
          ) : null}
        </Card>
      ) : null}

      {!isF4Only && f4 ? <Form4Body g={g} go={go} compact /> : null}

      <Disclaimer />
    </ScrollView>
  );
}

/* ── 13F 상세 ─────────────────────────────────────────────────────────── */

function ThirteenFBody({ g, go }: { g: Guru; go: (r: Route) => void }) {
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
      ? `${month(g.prevReportDate)}월 말 → ${month(g.reportDate)}월 말`
      : '분기 말 대비';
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

  return (
    <>
      <Card style={{ marginHorizontal: S.screenX, marginTop: 18 }} pad={0}>
        <View style={{ flexDirection: 'row' }}>
          <Metric
            label="공개 연평균"
            value={g.cagr == null ? '미공개' : `${g.cagr}%`}
            sub={g.cagrPeriod ?? '기간 미상'}
            tone={g.cagr == null ? undefined : 'green'}
          />
          <View style={styles.vRule} />
          <Metric
            label="13F 1년"
            value={r?.oneYear == null ? '—' : `${r.oneYear > 0 ? '+' : ''}${r.oneYear}%`}
            sub={r ? `가격 반영 ${(r.coverageOneYear * 100).toFixed(0)}%` : '계산 불가'}
            tone={(r?.oneYear ?? 0) >= 0 ? 'green' : 'red'}
          />
        </View>
        <View style={styles.hRule} />
        <View style={{ flexDirection: 'row' }}>
          <Metric
            label="13F 이번 분기"
            value={r?.quarter == null ? '—' : `${r.quarter > 0 ? '+' : ''}${r.quarter}%`}
            sub={qSub}
            tone={(r?.quarter ?? 0) >= 0 ? 'green' : 'red'}
          />
          <View style={styles.vRule} />
          <Metric
            label="13F 포트폴리오"
            value={g.totalValueLabel ?? money(g.totalValue)}
            sub={g.positionCount ? `${num(g.positionCount)}개 종목` : '공시 종목 미상'}
          />
        </View>
      </Card>

      <Card style={{ marginHorizontal: S.screenX, marginTop: 12 }} pad={16}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[T.h3, { fontSize: 14 }]}>섹터 비중</Text>
          <Text style={[T.meta, { fontSize: 11 }]}>상위 {g.holdings.length}종목</Text>
        </View>
        <View style={{ alignItems: 'center', marginTop: 14 }}>
          <Donut slices={sectors} size={208} thickness={24}>
            {top ? (
              <>
                <Text style={{ fontSize: 14, fontWeight: '700', color: C.text, letterSpacing: -0.2 }} numberOfLines={1}>
                  {sectorLabel(top.sector)}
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
          {legend.map((s) => (
            <View
              key={s.sector}
              style={{ width: '50%', flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingRight: 6 }}
            >
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: s.color }} />
              <Text style={{ flex: 1, fontSize: 11, color: C.textSub, marginLeft: 6 }} numberOfLines={1}>
                {sectorLabel(s.sector)}
              </Text>
              <Text style={{ fontSize: 11, fontWeight: '600', color: C.text, fontVariant: ['tabular-nums'] }}>
                {share(s.weight).toFixed(1)}%
              </Text>
            </View>
          ))}
        </View>
        <Text style={[T.meta, { marginTop: 10, fontSize: 11 }]}>
          비중은 상위 {g.holdings.length}종목(포트폴리오의 {(shownWeight * 100).toFixed(0)}%) 안에서의 구성비입니다. 섹터
          분류는 티커 기준 추정입니다.
        </Text>
      </Card>

      <View style={{ paddingHorizontal: S.screenX, marginTop: 18 }}>
        <PillTabs
          tabs={[
            { key: 'trades', label: '최근 매매' },
            { key: 'top', label: '보유 상위' },
            ...(g.soldOut && g.soldOut.length ? [{ key: 'sold' as TabKey, label: '전량 매도' }] : []),
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>

      <View style={{ paddingHorizontal: S.screenX, marginTop: 12 }}>
        <Card pad={0}>
          {g.holdings.length === 0 ? (
            <Text style={[T.meta, { padding: 16 }]}>13F 공시가 없어 보유 종목을 표시할 수 없습니다.</Text>
          ) : tab === 'sold' ? (
            (g.soldOut ?? []).map((s, i) => (
              <View key={`${s.cusip}-${i}`}>
                {i > 0 ? <View style={[styles.rowRule, { marginLeft: 58 }]} /> : null}
                <View style={styles.holdRow}>
                  <TickerBadge ticker={shortLabel(s.issuer)} sector={sectorOf(null, s.issuer)} size={32} />
                  <View style={{ flex: 1, marginLeft: 11 }}>
                    <Text style={[T.body, { fontSize: 13.5 }]} numberOfLines={1}>
                      {compactName(s.issuer)}
                    </Text>
                    <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]}>지난 분기 {money(s.prevValue)}</Text>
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
                  accessibilityLabel={`${compactName(h.issuer)} 종목`}
                >
                  <TickerBadge ticker={h.ticker ?? shortLabel(h.issuer)} sector={sectorOf(h.ticker, h.issuer)} size={32} />
                  <View style={{ flex: 1, marginLeft: 11 }}>
                    <Text style={[T.body, { fontSize: 13.5 }]} numberOfLines={1}>
                      {koName(h.ticker) ?? compactName(h.issuer)}
                    </Text>
                    <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]}>
                      비중 {weightText(h.weight)} · {money(h.value)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 3 }}>
                    <ChangeBadge change={h.change} delta={h.sharesDelta} />
                    <Text style={{ fontSize: 10, color: C.textFaint, fontVariant: ['tabular-nums'] }}>
                      {(h.shares / 1e6).toFixed(1)}M주
                    </Text>
                  </View>
                </Pressable>
              </View>
            ))
          )}
          {tab === 'trades' && trades.length === 0 && g.holdings.length > 0 ? (
            <Text style={[T.meta, { padding: 16 }]}>이번 분기 변동이 보고되지 않았습니다.</Text>
          ) : null}
        </Card>
        {g.holdingsTotal && g.holdingsTotal > g.holdings.length ? (
          <Text style={[T.meta, { marginTop: 10, fontSize: 11.5 }]}>
            전체 {g.holdingsTotal}개 종목 중 상위 {g.holdings.length}개를 표시합니다.
          </Text>
        ) : null}
        {g.cagrBasis ? (
          <Text style={[T.meta, { marginTop: 10, fontSize: 11.5 }]}>
            공개 연평균은 {g.cagrBasis}입니다. 13F 계산값은 상위 {g.holdingsShown ?? g.holdings.length}종목(포트폴리오의{' '}
            {(shownWeight * 100).toFixed(0)}%) 중 가격을 확인한 부분을 금액 비중으로 가중한 추정치입니다.
          </Text>
        ) : (
          <Text style={[T.meta, { marginTop: 10, fontSize: 11.5 }]}>
            이 구루의 공개 연평균 수익률은 널리 확정된 값이 없어 13F 계산값으로 순위를 정합니다.
          </Text>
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

function Form4Body({ g, go, compact }: { g: Guru; go: (r: Route) => void; compact?: boolean }) {
  const f = g.form4;
  if (!f) return null;
  const shares = f.sharesOwned || 0;
  // 요약은 실제 장내 매매(P/S)를 우선하고, 없으면 가장 최근 공시 거래를 쓴다.
  const latest = f.transactions.find((x) => x.code === 'P' || x.code === 'S') ?? f.transactions[0];
  const latestTone = latest?.code === 'P' ? 'green' : latest?.code === 'S' ? 'red' : undefined;

  return (
    <>
      {compact ? <Text style={[T.micro, { paddingHorizontal: S.screenX, paddingTop: 22 }]}>INSIDER · FORM 4</Text> : null}
      {compact ? (
        <Text style={[T.h2, { paddingHorizontal: S.screenX, paddingTop: 6 }]}>개인 내부자 공시</Text>
      ) : null}

      <Card style={{ marginHorizontal: S.screenX, marginTop: compact ? 10 : 18 }} pad={0}>
        <View style={{ flexDirection: 'row' }}>
          <Metric
            label="보유 주식"
            value={shares ? `${fmtInt(shares)}주` : '—'}
            sub={shares ? `${ymd(f.ownershipAsOf)} 기준` : 'Form 4에 전체 지분 없음'}
          />
          <View style={styles.vRule} />
          <Metric
            label="보유 지분 가치"
            value={f.marketValueLabel ?? '—'}
            sub="최신 주가 × 신고 주식 수"
          />
        </View>
        <View style={styles.hRule} />
        <View style={{ flexDirection: 'row' }}>
          <Metric label="최근 공시" value={ymd(f.latestDate)} sub={f.ticker} />
          <View style={styles.vRule} />
          <Metric
            label="최근 장내 매매"
            value={latest ? `${fmtInt(latest.shares)}주` : '—'}
            sub={latest ? `${latest.label} · ${ymd(latest.date)}` : '거래 없음'}
            tone={latestTone}
          />
        </View>
      </Card>

      <View style={{ paddingHorizontal: S.screenX, marginTop: 14 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn
            label={`${f.ticker} 차트`}
            variant="outline"
            small
            icon="trendUp"
            onPress={() => go({ name: 'stock', symbol: f.ticker, label: koName(f.ticker) ?? f.issuer })}
          />
          {latest?.url ? (
            <Btn
              label="SEC 원문"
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
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 }}>
            <Text style={[T.h3, { fontSize: 14 }]}>최근 Form 4 거래</Text>
            <Pill label="SEC Form 4" tone="amber" />
          </View>
          <View style={[styles.rowRule, { marginHorizontal: 16 }]} />
          {f.transactions.length === 0 ? (
            <Text style={[T.meta, { padding: 16 }]}>최근 거래 내역이 없습니다.</Text>
          ) : (
            f.transactions.map((t, i) => (
              <View key={`${t.date}-${i}`}>
                {i > 0 ? <View style={[styles.rowRule, { marginLeft: 16 }]} /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 16 }}>
                  <View style={{ width: 52 }}>
                    <Text style={{ fontSize: 11, fontWeight: '600', color: C.textSub, fontVariant: ['tabular-nums'] }}>
                      {t.date ? t.date.slice(5).replace('-', '.') : '—'}
                    </Text>
                    <Text style={{ fontSize: 9.5, color: C.textFaint, marginTop: 2 }}>{t.date?.slice(0, 4) ?? ''}</Text>
                  </View>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Pill label={t.label} tone={CODE_TONE[t.code] ?? 'neutral'} />
                    <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 4 }} numberOfLines={1}>
                      {t.security || (t.derivative ? '파생상품' : '보통주')}
                      {t.price != null ? ` · $${t.price.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : ''}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: '700',
                        color: t.code === 'P' ? C.greenBright : t.code === 'S' || t.disposed ? C.redBright : C.textSub,
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      {t.disposed ? '−' : '+'}
                      {fmtInt(t.shares)}주
                    </Text>
                    <Text style={{ fontSize: 10, color: C.textFaint, marginTop: 2, fontVariant: ['tabular-nums'] }}>
                      {txValue(t.value)}
                      {t.sharesAfter != null ? ` · 잔량 ${fmtInt(t.sharesAfter)}` : ''}
                    </Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </Card>
        <Text style={[T.meta, { marginTop: 10, fontSize: 11 }]}>
          Form 4는 내부자가 자기 회사 주식을 거래할 때 2영업일 안에 제출하는 공시입니다. 신고된 거래·잔량만
          보여 주며, 전체 지분이나 13F 포트폴리오와는 다릅니다. 보상 지급(A)은 매수로 보지 않습니다.
        </Text>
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
