/**
 * MACRO PULSE — 블룸버그식 거시 지표 상세 화면(무료 기본 제공).
 *  ① 주요 지수  ② 금리·환율·변동성  ③ 원자재·크립토  ④ 거시 정책 & FOMC 캘린더
 * 각 시세 카드를 누르면 기존 Stock 차트 화면(1D~5Y)으로 이어진다.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Card, IconButton, Pill } from '../components/UI';
import { Icon } from '../components/Icon';
import {
  loadMacro,
  MACRO_BY_ID,
  MACRO_DATA,
  MACRO_INDICATORS,
  type MacroId,
  type MacroIndicator,
  type MacroSection,
  type MacroSnapshot,
} from '../lib/macro';
import {
  dDay,
  dDayText,
  fomcLabel,
  fmtBp,
  fmtChange,
  fmtPct,
  fmtSpread,
  fmtValue,
  periodLabel,
} from '../lib/macroFormat';
import { dateLabel, useTranslate } from '../lib/i18n';
import { useStore } from '../store';
import type { Route } from '../nav';

const SECTION_KEYS: { key: MacroSection; title: string; sub: string }[] = [
  { key: 'indices', title: 'macro.sec.indices', sub: 'macro.sub.indices' },
  { key: 'rates', title: 'macro.sec.rates', sub: 'macro.sub.rates' },
  { key: 'commodities', title: 'macro.sec.commodities', sub: 'macro.sub.commodities' },
];

export function MacroScreen({ go, back }: { go: (r: Route) => void; back: () => void }) {
  const { lang } = useStore();
  const t = useTranslate(lang);
  const [snap, setSnap] = useState<MacroSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    loadMacro(reload > 0).then((s) => {
      if (!alive) return;
      setSnap(s);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [reload]);

  const refresh = useCallback(() => {
    setLoading(true);
    setReload((r) => r + 1);
  }, []);

  const openChart = (it: MacroIndicator) => {
    const symbol = it.chartSymbol ?? it.symbol;
    if (!symbol) return;
    go({
      name: 'stock',
      symbol,
      label: it.id === 'spread' ? t('macro.i.us10y') : t(it.labelKey),
    });
  };

  const updated = snap
    ? `${String(new Date(snap.at).getMonth() + 1).padStart(2, '0')}.${String(new Date(snap.at).getDate()).padStart(2, '0')} ${String(
        new Date(snap.at).getHours(),
      ).padStart(2, '0')}:${String(new Date(snap.at).getMinutes()).padStart(2, '0')}`
    : '—';

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 8 }}
      refreshControl={<RefreshControl refreshing={loading && !!snap} onRefresh={refresh} tintColor={C.textSub} />}
    >
      <View style={styles.nav}>
        <IconButton name="arrowLeft" onPress={back} accessibilityLabel={t('common.back')} />
        <Text style={[T.h3, { fontSize: 13.5, color: C.textSub }]}>{t('macro.kicker')}</Text>
        <View style={{ width: 38 }} />
      </View>

      <View style={styles.top}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <Text style={T.display}>MACRO PULSE</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 5 }}>
            <View style={styles.liveDot} />
            <Pill label={t('macro.delay')} tone="amber" />
          </View>
        </View>
        <Text style={[T.meta, { marginTop: 8 }]}>{t('macro.sub')}</Text>
        <Text style={[T.meta, { marginTop: 6, fontSize: 11, color: C.textFaint }]}>
          {loading && !snap ? t('macro.loading') : `${t('macro.updated', { time: updated })} · ${t('macro.tapHint')}`}
        </Text>
      </View>

      {SECTION_KEYS.map((sec) => {
        const list = MACRO_INDICATORS.filter((i) => i.section === sec.key);
        return (
          <View key={sec.key} style={{ paddingHorizontal: S.screenX }}>
            <SectionHead label={t(sec.title)} sub={t(sec.sub)} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {list.map((it, idx) => {
                const wide = list.length % 2 === 1 && idx === list.length - 1;
                return (
                  <QuoteCard
                    key={it.id}
                    it={it}
                    snap={snap}
                    wide={wide}
                    onPress={(it.chartSymbol ?? it.symbol) ? () => openChart(it) : undefined}
                  />
                );
              })}
            </View>
            {sec.key === 'rates' ? (
              <Text style={[T.meta, { marginTop: 8, fontSize: 11, color: C.textFaint }]}>{t('macro.ratesNote')}</Text>
            ) : null}
          </View>
        );
      })}

      <PolicySection />

      <Text
        style={{
          fontSize: 10.5,
          lineHeight: 16,
          color: C.textFaint,
          paddingHorizontal: S.screenX,
          paddingTop: 20,
        }}
      >
        {t('macro.sourceNote')}
      </Text>
      {MACRO_DATA.updatedAt ? (
        <Text style={{ fontSize: 10.5, lineHeight: 16, color: C.textFaint, paddingHorizontal: S.screenX }}>
          {t('macro.policy.asOf', { date: dateLabel(lang, MACRO_DATA.updatedAt.slice(0, 10)) })}
        </Text>
      ) : null}
    </ScrollView>
  );
}

function SectionHead({ label, sub }: { label: string; sub?: string }) {
  return (
    <View style={{ marginTop: 26, marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 3, height: 12, borderRadius: 2, backgroundColor: C.amber }} />
        <Text style={[T.micro, { color: C.text }]}>{label}</Text>
      </View>
      {sub ? <Text style={[T.meta, { marginTop: 5, fontSize: 11.5 }]}>{sub}</Text> : null}
    </View>
  );
}

function toneOf(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return C.textSub;
  return v >= 0 ? C.greenBright : C.redBright;
}

function QuoteCard({
  it,
  snap,
  wide,
  onPress,
}: {
  it: MacroIndicator;
  snap: MacroSnapshot | null;
  wide?: boolean;
  onPress?: () => void;
}) {
  const { lang } = useStore();
  const t = useTranslate(lang);
  const q = snap?.quotes[it.id];
  const price = q?.price ?? null;

  let value = '—';
  let chgText = '—';
  let chgTone: string = C.textSub;
  let sub = '';

  if (it.id === 'us2y') {
    const y = snap?.us2y;
    value = fmtValue('yield', y?.yieldPct ?? null);
    chgText = fmtBp(y?.changeBp ?? null);
    chgTone = toneOf(y?.changeBp ?? null);
    sub = y?.date ? dateLabel(lang, y.date) : '';
  } else if (it.id === 'spread') {
    const sp = snap?.spread;
    value = fmtSpread(sp?.pct ?? null);
    chgText = sp?.pct == null ? '—' : sp.inverted ? t('macro.spread.inverted') : t('macro.spread.normal');
    chgTone = sp?.pct == null ? C.textSub : sp.inverted ? C.redBright : C.greenBright;
    const ten = snap?.quotes.us10y?.price ?? null;
    const two = snap?.us2y.yieldPct ?? null;
    sub = ten != null && two != null ? `${fmtValue('yield', ten)} − ${fmtValue('yield', two)}` : '';
  } else if (price != null) {
    value = fmtValue(it.kind, price);
    if (it.kind === 'yield') {
      chgText = fmtBp((q?.change ?? 0) * 100);
      chgTone = toneOf(q?.change ?? null);
      sub = fmtPct(q?.changePct ?? null);
    } else {
      chgText = fmtPct(q?.changePct ?? null);
      chgTone = toneOf(q?.changePct ?? null);
      sub = fmtChange(it.kind, q?.change ?? null);
    }
  }

  const label = t(it.labelKey);
  const desc = t(it.descKey);
  const chevron = onPress ? <Icon name="chevronRight" size={12} color={C.textFaint} strokeWidth={2.2} /> : null;

  const body = wide ? (
    <>
      <View style={{ flex: 1, paddingRight: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={styles.qLabel} numberOfLines={1}>
            {label}
          </Text>
          {chevron}
        </View>
        <Text style={styles.qDesc} numberOfLines={1}>
          {desc}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={styles.qValue} numberOfLines={1}>
          {value}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 }}>
          <Text style={[styles.qChg, { color: chgTone }]} numberOfLines={1}>
            {chgText}
          </Text>
          {sub ? (
            <Text style={styles.qSub} numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
        </View>
      </View>
    </>
  ) : (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={styles.qLabel} numberOfLines={1}>
          {label}
        </Text>
        {chevron}
      </View>
      <Text style={styles.qValue} numberOfLines={1}>
        {value}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 }}>
        <Text style={[styles.qChg, { color: chgTone }]} numberOfLines={1}>
          {chgText}
        </Text>
        {sub ? (
          <Text style={styles.qSub} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      <Text style={styles.qDesc} numberOfLines={1}>
        {desc}
      </Text>
    </>
  );

  if (!onPress) {
    return <View style={[styles.qCard, wide ? styles.qWide : { flexBasis: '47%', flexGrow: 1 }]}>{body}</View>;
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={`${label} ${value} ${chgText} — ${t('macro.tapHint')}`}
      style={({ pressed }) => [
        styles.qCard,
        wide ? styles.qWide : { flexBasis: '47%', flexGrow: 1 },
        { opacity: pressed ? 0.78 : 1 },
      ]}
    >
      {body}
    </Pressable>
  );
}

function PolicySection() {
  const { lang } = useStore();
  const t = useTranslate(lang);
  const today = new Date();
  const meetings = MACRO_DATA.fomc ?? [];
  const next = meetings.find((m) => dDay(m.end, today) >= 0) ?? meetings[0];
  const nextDays = next ? dDay(next.start, today) : NaN;

  const ff = MACRO_DATA.fedFunds;
  const cpi = MACRO_DATA.cpi;

  return (
    <View style={{ paddingHorizontal: S.screenX }}>
      <SectionHead label={t('macro.sec.policy')} sub={t('macro.sub.policy')} />

      {next ? (
        <Card pad={16} style={{ borderColor: 'rgba(245,158,11,0.38)', backgroundColor: C.surface }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[T.micro, { color: C.amber }]}>{t('macro.policy.nextFomc')}</Text>
              <Text style={[T.h1, { marginTop: 9, fontSize: 22 }]}>
                {fomcLabel(lang, next.start, next.end, next.label)}
              </Text>
              <Text style={[T.meta, { marginTop: 5 }]}>{t('macro.policy.meetingSub')}</Text>
            </View>
            <View style={styles.ddayBox}>
              <Text style={styles.dday}>{dDayText(nextDays)}</Text>
              {next.sep ? <Text style={styles.sepTagIn}>{t('macro.policy.sep')}</Text> : null}
            </View>
          </View>
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        <View style={[styles.qCard, { flex: 1 }]}>
          <Text style={styles.qLabel} numberOfLines={1}>
            {t('macro.policy.fedFunds')}
          </Text>
          <Text style={styles.qValue} numberOfLines={1}>
            {ff ? `${ff.lower.toFixed(2)}–${ff.upper.toFixed(2)}%` : '—'}
          </Text>
          <Text style={styles.qSub} numberOfLines={2}>
            {ff
              ? `${t('macro.policy.fedFundsSub')} · ${t('macro.policy.effective', { date: dateLabel(lang, ff.effectiveDate) })}`
              : t('macro.policy.fedFundsSub')}
          </Text>
        </View>
        <View style={[styles.qCard, { flex: 1 }]}>
          <Text style={styles.qLabel} numberOfLines={1}>
            {t('macro.policy.cpi')}
          </Text>
          <Text style={styles.qValue} numberOfLines={1}>
            {cpi ? fmtPct(cpi.yoyPct) : '—'}
          </Text>
          <Text style={styles.qSub} numberOfLines={2}>
            {cpi
              ? t('macro.policy.cpiSub', {
                  period: periodLabel(cpi.period, lang),
                  mom: fmtPct(cpi.momPct),
                })
              : '—'}
          </Text>
        </View>
      </View>

      <View style={{ marginTop: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[T.micro, { color: C.textSub }]}>{t('macro.policy.calendar')}</Text>
          <Text style={[T.meta, { fontSize: 11, color: C.textFaint }]}>{t('macro.policy.calendarSub')}</Text>
        </View>
        <Card pad={0} style={{ marginTop: 10 }}>
          {meetings.map((m, i) => {
            const n = dDay(m.start, today);
            return (
              <View
                key={m.start}
                style={[
                  styles.calRow,
                  i > 0 ? { borderTopWidth: 1, borderTopColor: C.border } : null,
                ]}
              >
                <View style={{ width: 22 }}>
                  {i === 0 ? <View style={styles.nextDot} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[T.h3, { fontSize: 14.5, color: i === 0 ? C.text : C.text }]}>
                    {fomcLabel(lang, m.start, m.end, m.label)}
                  </Text>
                </View>
                {m.sep ? (
                  <View style={styles.sepPill}>
                    <Text style={styles.sepPillTxt}>{t('macro.policy.sep')}</Text>
                  </View>
                ) : null}
                <Text style={[styles.calDday, i === 0 ? { color: C.amber } : null]}>{dDayText(n)}</Text>
              </View>
            );
          })}
        </Card>
        <Text style={[T.meta, { marginTop: 8, fontSize: 11, color: C.textFaint }]}>
          {t('macro.policy.sepNote')}
        </Text>
      </View>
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
    paddingBottom: 8,
  },
  top: { paddingHorizontal: S.screenX, paddingTop: 8 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.greenBright },
  qCard: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: S.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  qWide: { flexBasis: '100%', flexDirection: 'row', alignItems: 'center' },
  qLabel: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: C.textSub,
    flexShrink: 1,
  },
  qValue: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.3,
    color: C.text,
    marginTop: 5,
    fontVariant: ['tabular-nums'],
  },
  qChg: { fontSize: 12, lineHeight: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  qSub: { fontSize: 10.5, lineHeight: 14, color: C.textFaint, fontVariant: ['tabular-nums'] },
  qDesc: { fontSize: 10, lineHeight: 14, color: C.textFaint, marginTop: 6 },
  ddayBox: {
    alignItems: 'center',
    backgroundColor: C.amberBg,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.45)',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 7,
    minWidth: 68,
  },
  dday: { fontSize: 23, lineHeight: 28, fontWeight: '800', color: C.amber, fontVariant: ['tabular-nums'] },
  sepTagIn: { fontSize: 9, lineHeight: 12, fontWeight: '800', letterSpacing: 0.8, color: C.amber, marginTop: 1 },
  calRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  nextDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.amber },
  sepPill: {
    borderWidth: 1,
    borderColor: C.borderStrong,
    borderRadius: S.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginRight: 10,
  },
  sepPillTxt: { fontSize: 9.5, lineHeight: 12, fontWeight: '700', letterSpacing: 0.5, color: C.textSub },
  calDday: {
    fontSize: 12.5,
    lineHeight: 16,
    fontWeight: '700',
    color: C.textSub,
    fontVariant: ['tabular-nums'],
    minWidth: 44,
    textAlign: 'right',
  },
});
