import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { C } from '../theme';
import type { SectorSlice } from '../data/sectors';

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
