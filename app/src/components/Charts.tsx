import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { C, S } from '../theme';
import type { SectorSlice } from '../data/sectors';
import { useStore } from '../store';
import { useTranslate } from '../lib/i18n';

/** 섹터 비중 도넛. 가운데에는 화면이 넣은 라벨이 들어간다. */
export function Donut({
  slices,
  size = 214,
  thickness = 26,
  children,
}: {
  slices: SectorSlice[];
  size?: number;
  thickness?: number;
  children?: React.ReactNode;
}) {
  const r = (size - thickness) / 2 - 1;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  const total = slices.reduce((s, x) => s + x.weight, 0) || 1;
  let acc = 0;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={c} cy={c} r={r} stroke={C.surfaceHi} strokeWidth={thickness} fill="none" />
        <G rotation={-90} origin={`${c}, ${c}`}>
          {slices.map((s) => {
            const len = (s.weight / total) * circ;
            const el = (
              <Circle
                key={s.sector}
                cx={c}
                cy={c}
                r={r}
                stroke={s.color}
                strokeWidth={thickness}
                fill="none"
                strokeDasharray={[Math.max(len - 3, 0.8), circ]}
                strokeDashoffset={-acc}
                strokeLinecap="butt"
              />
            );
            acc += len;
            return el;
          })}
        </G>
      </Svg>
      <View style={{ alignItems: 'center', paddingHorizontal: thickness + 6 }}>{children}</View>
    </View>
  );
}

/** 분기별 보유 비중 추이 미니 막대(오래된 분기 → 최신). 값이 없으면 빈 칸. */
export function TrendBars({
  values,
  width = 54,
  height = 16,
  color = C.greenBright,
}: {
  values: (number | null)[];
  width?: number;
  height?: number;
  color?: string;
}) {
  const max = Math.max(...values.map((v) => v ?? 0), 1e-9);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, width, height }}>
      {values.map((v, i) => {
        const has = v != null && v > 0;
        const h = has ? Math.max(2, Math.min(height, ((v as number) / max) * height)) : 2;
        const latest = i === values.length - 1;
        return (
          <View
            key={i}
            style={{
              flex: 1,
              height: h,
              borderRadius: 1.5,
              backgroundColor: has ? color : C.surfaceHi,
              opacity: has ? (latest ? 1 : 0.45 + (0.4 * i) / Math.max(values.length - 1, 1)) : 1,
            }}
          />
        );
      })}
    </View>
  );
}

/** 매도(빨강) ↔ 매수(초록) 비율 막대. */
export function FlowBar({
  sold,
  bought,
  rest,
  height = 12,
}: {
  sold: number;
  bought: number;
  rest?: number;
  height?: number;
}) {
  const total = Math.max(sold + bought + (rest ?? 0), 1);
  const pct = (v: number) => `${Math.max((v / total) * 100, v > 0 ? 1.5 : 0)}%` as const;
  return (
    <View style={{ flexDirection: 'row', height, borderRadius: 999, overflow: 'hidden', backgroundColor: C.surfaceHi }}>
      {sold > 0 ? <View style={{ width: pct(sold), backgroundColor: C.red, marginRight: 2 }} /> : null}
      {rest && rest > 0 ? <View style={{ width: pct(rest), backgroundColor: C.surfaceHi, marginRight: 2 }} /> : null}
      <View style={{ flex: 1, backgroundColor: C.green }} />
    </View>
  );
}

/* ── 주가 차트 ───────────────────────────────────────────────────────── */

let CHART_SEQ = 0;

export interface ChartDatum {
  t: number;
  c: number;
}

function axisPrice(v: number, currency?: string | null): string {
  if ((currency ?? '').toUpperCase() === 'KRW') {
    if (Math.abs(v) >= 10000) return `${(v / 10000).toFixed(v >= 100000 ? 0 : 1)}만`;
    return v.toLocaleString('ko-KR', { maximumFractionDigits: 0 });
  }
  if (Math.abs(v) >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (Math.abs(v) >= 100) return v.toFixed(1);
  if (Math.abs(v) >= 1) return v.toFixed(2);
  if (Math.abs(v) >= 0.01) return v.toFixed(4);
  return v.toFixed(6);
}

/**
 * 다크 핀테크 톤 라인·에어리어 차트.
 * 손가락으로 누르고 움직이면 그 시점의 가격·시각을 위에 보여 준다.
 */
export function PriceChart({
  points,
  color,
  currency,
  height = 176,
  range,
  formatDate,
  formatPrice,
}: {
  points: ChartDatum[];
  color: string;
  currency?: string | null;
  height?: number;
  range: string;
  formatDate: (t: number) => string;
  formatPrice: (v: number) => string;
}) {
  const { lang } = useStore();
  const t = useTranslate(lang);
  const [width, setWidth] = React.useState(0);
  const [active, setActive] = React.useState<number | null>(null);
  const gid = React.useMemo(() => `gfArea${++CHART_SEQ}`, []);

  const padR = 54;
  const padB = 22;
  const plotW = Math.max(width - padR - 2, 10);
  const plotH = Math.max(height - padB, 10);

  const geo = React.useMemo(() => {
    if (!points.length || !width) return null;
    let min = Infinity;
    let max = -Infinity;
    for (const p of points) {
      if (p.c < min) min = p.c;
      if (p.c > max) max = p.c;
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
    const span = max - min || Math.max(max * 0.01, 0.01);
    const lo = min - span * 0.1;
    const hi = max + span * 0.1;
    const x = (i: number) => (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
    const y = (v: number) => 7 + ((hi - v) / (hi - lo)) * (plotH - 12);
    let d = '';
    for (let i = 0; i < points.length; i++) {
      d += `${i === 0 ? 'M' : 'L'}${x(i).toFixed(2)},${y(points[i].c).toFixed(2)}`;
    }
    const area = `${d}L${x(points.length - 1).toFixed(2)},${plotH}L${x(0).toFixed(2)},${plotH}Z`;
    return { min, max, lo, hi, x, y, line: d, area };
  }, [points, width, plotW, plotH]);

  const pick = (locationX: number) => {
    if (!geo || points.length === 0) return;
    const i = Math.round((locationX / plotW) * (points.length - 1));
    setActive(Math.max(0, Math.min(points.length - 1, i)));
  };

  if (!points.length) {
    return (
      <View style={{ height, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surfaceAlt, borderRadius: S.radiusSm }}>
        <Text style={{ fontSize: 12, color: C.textFaint }}>{t('stock.noChart')}</Text>
      </View>
    );
  }

  const activePoint = active != null ? points[active] : null;

  return (
    <View>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ height }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
        onResponderMove={(e) => pick(e.nativeEvent.locationX)}
      >
        {width > 0 && geo ? (
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={color} stopOpacity={0.28} />
                <Stop offset="0.7" stopColor={color} stopOpacity={0.06} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </LinearGradient>
            </Defs>

            {[0, 1, 2, 3].map((i) => {
              const v = geo.hi - ((geo.hi - geo.lo) * i) / 3;
              const yy = geo.y(v);
              return (
                <G key={i}>
                  <Line x1={0} y1={yy} x2={plotW} y2={yy} stroke="rgba(255,255,255,0.055)" strokeWidth={1} />
                  <SvgText x={plotW + 7} y={yy + 3.5} fill={C.textFaint} fontSize={9.5} textAnchor="start">
                    {axisPrice(v, currency)}
                  </SvgText>
                </G>
              );
            })}

            <Path d={geo.area} fill={`url(#${gid})`} />
            <Path d={geo.line} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />

            {activePoint ? (
              <G>
                <Line
                  x1={geo.x(active!)}
                  y1={0}
                  x2={geo.x(active!)}
                  y2={plotH}
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth={1}
                  strokeDasharray={[3, 3]}
                />
                <Circle cx={geo.x(active!)} cy={geo.y(activePoint.c)} r={4.5} fill={color} stroke={C.bg} strokeWidth={2} />
              </G>
            ) : null}
          </Svg>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingRight: padR, marginTop: 2 }}>
        {[0, Math.floor((points.length - 1) / 3), Math.floor(((points.length - 1) * 2) / 3), points.length - 1]
          .filter((v, i, a) => a.indexOf(v) === i)
          .map((i) => (
            <Text key={i} style={{ fontSize: 9.5, color: C.textFaint, fontVariant: ['tabular-nums'] }}>
              {formatDate(points[i].t)}
            </Text>
          ))}
      </View>

      {activePoint ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: Math.max(0, Math.min(plotW - 132, (geo?.x(active!) ?? 0) - 66)),
            backgroundColor: 'rgba(9,11,16,0.94)',
            borderWidth: 1,
            borderColor: C.borderStrong,
            borderRadius: 8,
            paddingHorizontal: 9,
            paddingVertical: 5,
            alignItems: 'center',
          }}
        >
          <Text style={{ fontSize: 11.5, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] }}>
            {formatPrice(activePoint.c)}
          </Text>
          <Text style={{ fontSize: 9.5, color: C.textSub, marginTop: 1 }}>{formatDate(activePoint.t)}</Text>
        </View>
      ) : null}
    </View>
  );
}
