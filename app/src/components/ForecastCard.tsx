import React, { useMemo } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Card, Pill } from './UI';
import { Icon } from './Icon';
import { priceText, percentText } from '../lib/market';
import { useTranslate, type Lang } from '../lib/i18n';
import type { Forecast } from '../types';

/**
 * 애널리스트 목표주가 컨센서스 카드.
 *
 * 직접 매수 추천이 아니라 **공개된 목표주가의 분포**(최저·평균·최고)와
 * 현재가 위치, 그리고 그 분포에서 뽑은 Bull/Base/Bear 시나리오만 보여 준다.
 * 데이터가 없으면 '커버리지 없음'을 분명히 적는다(추정으로 채우지 않는다).
 */
export function ForecastCard({
  forecast,
  loading,
  price,
  currency,
  holders,
  lang,
}: {
  forecast: Forecast | null;
  loading: boolean;
  price: number | null;
  currency?: string | null;
  holders?: number;
  lang: Lang;
}) {
  const t = useTranslate(lang);
  const cur = currency ?? forecast?.currency ?? 'USD';
  const low = forecast?.targetLow ?? null;
  const mean = forecast?.targetMean ?? null;
  const high = forecast?.targetHigh ?? null;
  const ref = price ?? forecast?.price ?? null;
  const hasData = low != null || mean != null || high != null;

  const pct = (v: number | null) => {
    if (v == null || ref == null || ref === 0) return null;
    return Math.round(((v - ref) / ref) * 1000) / 10;
  };

  /** 최저~최고 사이에서 값의 위치(0~1). 현재가가 범위를 벗어나면 양끝으로 붙인다. */
  const pos = useMemo(() => {
    const lo = low ?? mean ?? high;
    const hi = high ?? mean ?? low;
    if (lo == null || hi == null || hi <= lo) return () => 0.5;
    return (v: number | null) => (v == null ? 0.5 : Math.max(0.02, Math.min(0.98, (v - lo) / (hi - lo))));
  }, [low, mean, high]);

  const meanPct = pct(mean);
  const tone = meanPct == null ? C.textSub : meanPct >= 0 ? C.greenBright : C.redBright;

  return (
    <Card style={{ marginHorizontal: S.screenX, marginTop: 12 }} pad={16}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={[T.micro, { color: C.amber }]}>{t('forecast.kicker')}</Text>
        {forecast?.rating ? (
          <Pill
            label={ratingLabel(forecast.rating, lang)}
            tone={meanPct != null && meanPct < 0 ? 'red' : 'green'}
          />
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={[T.h3, { fontSize: 14 }]}>{t('forecast.title')}</Text>
          <Text style={[T.meta, { marginTop: 3, fontSize: 11 }]}>
            {forecast?.analysts ? t('forecast.analysts', { n: forecast.analysts }) : t('forecast.consensus')}
          </Text>
        </View>
        {hasData && mean != null ? (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 24, fontWeight: '700', color: C.text, letterSpacing: -0.5, fontVariant: ['tabular-nums'] }}>
              {priceText(mean, cur)}
            </Text>
            {meanPct != null ? (
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: tone, marginTop: 2, fontVariant: ['tabular-nums'] }}>
                {t('forecast.upside', { n: percentText(meanPct) })}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>

      {loading && !hasData ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 18 }}>
          <ActivityIndicator size="small" color={C.amber} />
          <Text style={[T.meta, { fontSize: 12 }]}>{t('forecast.loading')}</Text>
        </View>
      ) : !hasData ? (
        <View style={{ marginTop: 12, backgroundColor: C.surfaceAlt, borderRadius: S.radiusSm, padding: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <Icon name="search" size={14} color={C.textSub} strokeWidth={2.1} />
            <Text style={[T.h3, { fontSize: 13 }]}>{forecast ? t('forecast.noCoverage') : t('forecast.failed')}</Text>
          </View>
          <Text style={{ fontSize: 11.5, lineHeight: 17, color: C.textSub, marginTop: 6 }}>
            {forecast ? t('forecast.noCoverageBody') : t('forecast.noCoverageBody')}
          </Text>
        </View>
      ) : (
        <>
          {/* 최저 ─ 평균 ─ 최고 게이지 + 현재가 마커 */}
          <View style={{ marginTop: 18 }}>
            <View style={{ height: 10, borderRadius: 999, backgroundColor: C.surfaceHi, overflow: 'hidden', flexDirection: 'row' }}>
              <View style={{ flex: 1, backgroundColor: C.red, opacity: 0.55 }} />
              <View style={{ flex: 1, backgroundColor: C.amber, opacity: 0.5 }} />
              <View style={{ flex: 1, backgroundColor: C.green, opacity: 0.5 }} />
            </View>
            <View style={{ height: 22 }}>
              {ref != null ? (
                <View
                  style={{
                    position: 'absolute',
                    left: `${pos(ref) * 100}%`,
                    marginLeft: -1,
                    top: -3,
                    width: 2,
                    height: 16,
                    backgroundColor: C.text,
                    borderRadius: 1,
                  }}
                />
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <GaugeLabel label={t('forecast.low')} value={priceText(low, cur)} />
              <GaugeLabel label={t('forecast.avg')} value={priceText(mean, cur)} center />
              <GaugeLabel label={t('forecast.high')} value={priceText(high, cur)} right />
            </View>
            {ref != null ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 }}>
                <View style={{ width: 2, height: 10, backgroundColor: C.text, borderRadius: 1 }} />
                <Text style={{ fontSize: 10.5, color: C.textSub }}>
                  {t('forecast.current')} {priceText(ref, cur)}
                </Text>
              </View>
            ) : null}
          </View>

          {/* 매수/보유/매도 분포 */}
          {forecast?.buys != null || forecast?.holds != null || forecast?.sells != null ? (
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 14 }}>
              <RatingPill label={t('forecast.buy')} n={forecast?.buys ?? 0} color={C.greenBright} bg={C.greenBg} />
              <RatingPill label={t('forecast.hold')} n={forecast?.holds ?? 0} color={C.textSub} bg={C.surfaceHi} />
              <RatingPill label={t('forecast.sell')} n={forecast?.sells ?? 0} color={C.redBright} bg={C.redBg} />
            </View>
          ) : null}
        </>
      )}

      {/* Bull / Base / Bear 시나리오 */}
      {hasData ? (
        <View style={{ marginTop: 16 }}>
          <Text style={[T.micro, { color: C.textSub }]}>{t('forecast.scenarios')}</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <Scenario
              title={t('forecast.bear')}
              price={low}
              pct={pct(low)}
              body={t('forecast.bearBody')}
              color={C.redBright}
              bg={C.redBg}
              cur={cur}
            />
            <Scenario
              title={t('forecast.base')}
              price={mean}
              pct={meanPct}
              body={t('forecast.baseBody')}
              color={C.amber}
              bg={C.amberBg}
              cur={cur}
            />
            <Scenario
              title={t('forecast.bull')}
              price={high}
              pct={pct(high)}
              body={t('forecast.bullBody')}
              color={C.greenBright}
              bg={C.greenBg}
              cur={cur}
            />
          </View>
        </View>
      ) : null}

      {/* 구루 보유와 함께 보는 맥락 */}
      {holders && holders > 0 ? (
        <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: S.rule, borderTopColor: C.border }}>
          <Text style={[T.meta, { fontSize: 11.5, color: C.textSub }]}>
            <Text style={{ color: C.text, fontWeight: '700' }}>{t('forecast.guruCheck')}</Text> · {t('forecast.guruCheckBody', { n: holders })}
          </Text>
        </View>
      ) : null}

      {forecast?.source ? (
        <Text style={{ fontSize: 10, color: C.textFaint, marginTop: 10 }}>
          {t('forecast.source', { source: forecast.source })}
          {forecast.asOf ? ` · ${t('forecast.updated', { d: String(forecast.asOf).slice(0, 10) })}` : ''}
        </Text>
      ) : null}
      <Text style={{ fontSize: 10, lineHeight: 15, color: C.textFaint, marginTop: 6 }}>{t('disclaimer.forecast')}</Text>
    </Card>
  );
}

/** 원문 표기(Buy/Strong Buy/…)를 한국어에서는 매수·보유·매도로. */
function ratingLabel(raw: string, lang: Lang): string {
  if (lang === 'en') return raw;
  const s = raw.toLowerCase();
  if (s.includes('strong buy')) return '적극 매수';
  if (s.includes('buy') || s.includes('outperform')) return '매수';
  if (s.includes('sell') || s.includes('underperform')) return '매도';
  if (s.includes('hold') || s.includes('neutral')) return '보유';
  return raw;
}

function GaugeLabel({ label, value, center, right }: { label: string; value: string; center?: boolean; right?: boolean }) {
  return (
    <View style={{ alignItems: right ? 'flex-end' : center ? 'center' : 'flex-start', flex: 1 }}>
      <Text style={{ fontSize: 10, color: C.textFaint }}>{label}</Text>
      <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.text, marginTop: 1, fontVariant: ['tabular-nums'] }}>{value}</Text>
    </View>
  );
}

function RatingPill({ label, n, color, bg }: { label: string; n: number; color: string; bg: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: bg, borderRadius: S.radiusSm, paddingVertical: 7, alignItems: 'center' }}>
      <Text style={{ fontSize: 13, fontWeight: '700', color, fontVariant: ['tabular-nums'] }}>{n}</Text>
      <Text style={{ fontSize: 10, color, marginTop: 1, opacity: 0.9 }}>{label}</Text>
    </View>
  );
}

function Scenario({
  title,
  price,
  pct,
  body,
  color,
  bg,
  cur,
}: {
  title: string;
  price: number | null;
  pct: number | null;
  body: string;
  color: string;
  bg: string;
  cur: string;
}) {
  return (
    <View style={{ flex: 1, backgroundColor: bg, borderRadius: S.radiusSm, padding: 10 }}>
      <Text style={{ fontSize: 10.5, fontWeight: '700', color, letterSpacing: 0.4 }}>{title}</Text>
      <Text style={{ fontSize: 14, fontWeight: '700', color: C.text, marginTop: 4, fontVariant: ['tabular-nums'] }}>
        {price == null ? '—' : priceText(price, cur)}
      </Text>
      <Text style={{ fontSize: 10.5, fontWeight: '600', color, marginTop: 1, fontVariant: ['tabular-nums'] }}>
        {pct == null ? '' : percentText(pct)}
      </Text>
      <Text style={{ fontSize: 9.5, lineHeight: 13, color: C.textSub, marginTop: 5 }} numberOfLines={5}>
        {body}
      </Text>
    </View>
  );
}
