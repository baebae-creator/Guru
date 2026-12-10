import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { C, F, S, T } from '../theme';
import { deltaText } from '../data';

export function Rule({ style, strong }: { style?: StyleProp<ViewStyle>; strong?: boolean }) {
  return <View style={[{ height: S.rule, backgroundColor: strong ? C.ruleStrong : C.rule }, style]} />;
}

export function SectionHead({
  label,
  right,
  onRight,
  rightDisabled,
}: {
  label: string;
  right?: string;
  onRight?: () => void;
  rightDisabled?: boolean;
}) {
  return (
    <View style={styles.sectionHead}>
      <Text style={T.micro}>{label}</Text>
      {right ? (
        <Pressable onPress={onRight} disabled={rightDisabled} hitSlop={8}>
          <Text style={[styles.sectionRight, rightDisabled && { color: C.inkFaint }]}>{right}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** 구루 초상 자리. 퍼블리시티권 문제로 실사 대신 모노그램 + 펀드명을 쓴다. */
export function Monogram({
  name,
  fund,
  size = 46,
  tone = 'paper',
}: {
  name: string;
  fund?: string;
  size?: number;
  tone?: 'paper' | 'ink' | 'navy';
}) {
  const initial = (name || '?').trim().charAt(0);
  const bg = tone === 'ink' ? C.ink : tone === 'navy' ? C.navy : C.paperDeep;
  const fg = tone === 'paper' ? C.ink : C.paper;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderWidth: 1,
        borderColor: tone === 'paper' ? C.ruleStrong : bg,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontFamily: F.serifBold, fontSize: size * 0.5, color: fg, lineHeight: size * 0.62 }}>
        {initial}
      </Text>
      {fund && size >= 64 ? (
        <Text
          numberOfLines={1}
          style={{
            fontSize: Math.max(6.5, size * 0.085),
            letterSpacing: 0.6,
            color: tone === 'paper' ? C.inkFaint : 'rgba(247,245,240,0.6)',
            marginTop: 2,
            paddingHorizontal: 2,
          }}
        >
          {fund.toUpperCase()}
        </Text>
      ) : null}
    </View>
  );
}

export function Btn({
  label,
  onPress,
  variant = 'outline',
  small,
  disabled,
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: 'solid' | 'outline' | 'quiet';
  small?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const solid = variant === 'solid';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        {
          backgroundColor: solid ? C.navy : 'transparent',
          borderColor: solid ? C.navy : variant === 'quiet' ? 'transparent' : C.ruleStrong,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      <Text
        style={{
          fontSize: small ? 11.5 : 13,
          letterSpacing: 0.4,
          color: solid ? C.paper : C.ink,
          fontWeight: '600',
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ChangeText({ change, delta }: { change: string; delta?: number | null }) {
  const map: Record<string, { label: string; color: string }> = {
    new: { label: '신규', color: C.navy },
    increase: { label: '확대', color: C.navy },
    decrease: { label: '축소', color: C.inkMute },
    unchanged: { label: '유지', color: C.inkFaint },
    sold: { label: '전량 매도', color: C.down },
  };
  const m = map[change] ?? map.unchanged;
  const d = change === 'unchanged' ? '' : deltaText(delta);
  return (
    <Text style={{ fontSize: 11.5, color: m.color, fontWeight: '600', letterSpacing: 0.2 }}>
      {m.label}
      {d}
    </Text>
  );
}

export function TopTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.tabs}>
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <Pressable key={t.key} onPress={() => onChange(t.key)} style={styles.tab} hitSlop={6}>
            <Text
              style={{
                fontSize: 12.5,
                letterSpacing: 0.3,
                fontWeight: on ? '700' : '500',
                color: on ? C.ink : C.inkFaint,
              }}
            >
              {t.label}
            </Text>
            <View style={{ height: 2, marginTop: 7, backgroundColor: on ? C.navy : 'transparent' }} />
          </Pressable>
        );
      })}
    </View>
  );
}

export function Empty({ title, body }: { title: string; body?: string }) {
  return (
    <View style={{ paddingVertical: 28 }}>
      <Text style={[T.h3, { color: C.inkMute }]}>{title}</Text>
      {body ? <Text style={[T.meta, { marginTop: 6 }]}>{body}</Text> : null}
    </View>
  );
}

/** 13F 공시 지연·투자권유 아님 고지. 모든 화면 하단에 들어간다. */
export function Disclaimer({ tight }: { tight?: boolean }) {
  return (
    <Text
      style={{
        fontSize: 10.5,
        lineHeight: 15,
        color: C.inkFaint,
        paddingHorizontal: S.screenX,
        paddingTop: tight ? 16 : 24,
        paddingBottom: 18,
      }}
    >
      SEC 공시 데이터 기반 정보 제공이며 투자 권유가 아닙니다. 13F는 분기말 보유 내역으로 최대 45일 늦을 수
      있고, 공매도·해외 직접투자·비상장 자산은 포함되지 않습니다.
    </Text>
  );
}

export function AdSlot({ onUpgrade }: { onUpgrade: () => void }) {
  return (
    <Pressable onPress={onUpgrade} style={styles.ad}>
      <View style={styles.adTag}>
        <Text style={{ fontSize: 9, letterSpacing: 1.2, color: C.inkFaint }}>AD</Text>
      </View>
      <View style={{ flex: 1, paddingLeft: 10 }}>
        <Text style={{ fontSize: 11.5, color: C.inkMute }}>광고 지면 · 무료 버전</Text>
        <Text style={{ fontSize: 10.5, color: C.inkFaint, marginTop: 1 }}>Pro로 광고 없이 보기</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingTop: 22,
    paddingBottom: 8,
  },
  sectionRight: { fontSize: 11.5, color: C.navy, letterSpacing: 0.2 },
  btn: {
    outlineWidth: 0,
    minHeight: 34,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: S.radius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSmall: { minHeight: 27, paddingHorizontal: 10 },
  tabs: { flexDirection: 'row', gap: 18, marginTop: 2 },
  tab: { paddingTop: 2 },
  ad: {
    marginHorizontal: S.screenX,
    marginTop: 10,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: C.rule,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 9,
  },
  adTag: {
    width: 22,
    height: 22,
    borderWidth: 1,
    borderColor: C.rule,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
