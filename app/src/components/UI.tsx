import React from 'react';
import { Image, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { C, S, T } from '../theme';
import { useTranslate } from '../lib/i18n';
import { useStore } from '../store';
import { deltaText } from '../data';
import { guruPhoto } from '../data/guruPhotos';
import { congressPhoto } from '../data/congressPhotos';
import { sectorColor } from '../data/sectors';
import { Icon, type IconName } from './Icon';

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: S.rule, backgroundColor: C.border }, style]} />;
}

export function SectionTitle({
  label,
  right,
  onRight,
  rightDisabled,
  style,
}: {
  label: string;
  right?: string;
  onRight?: () => void;
  rightDisabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.sectionTitle, style]}>
      <Text style={[T.micro, { color: C.textSub }]}>{label}</Text>
      {right ? (
        <Pressable onPress={onRight} disabled={rightDisabled} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Text style={[T.tag, { color: rightDisabled ? C.textFaint : C.greenBright }]}>{right}</Text>
          <Icon name="chevronRight" size={13} color={rightDisabled ? C.textFaint : C.greenBright} strokeWidth={2.2} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Card({
  children,
  style,
  onPress,
  pad = 16,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  pad?: number;
}) {
  const body = <View style={[styles.card, { padding: pad }, style]}>{children}</View>;
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}>
      {body}
    </Pressable>
  );
}

type Tone = 'green' | 'red' | 'amber' | 'purple' | 'blue' | 'neutral' | 'outline';

const TONES: Record<Tone, { bg: string; fg: string; border?: string }> = {
  green: { bg: C.greenBg, fg: C.greenBright },
  red: { bg: C.redBg, fg: C.redBright },
  amber: { bg: C.amberBg, fg: C.amber },
  purple: { bg: C.purpleBg, fg: '#C4B5FD' },
  blue: { bg: C.blueBg, fg: '#93C5FD' },
  neutral: { bg: C.surfaceAlt, fg: C.textSub },
  outline: { bg: 'transparent', fg: C.textSub, border: C.borderStrong },
};

export function Pill({
  label,
  tone = 'neutral',
  size = 'sm',
  icon,
}: {
  label: string;
  tone?: Tone;
  size?: 'sm' | 'md';
  icon?: IconName;
}) {
  const t = TONES[tone];
  const md = size === 'md';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: t.bg,
        borderWidth: t.border ? 1 : 0,
        borderColor: t.border,
        borderRadius: S.pill,
        paddingHorizontal: md ? 11 : 8,
        paddingVertical: md ? 5 : 3,
        alignSelf: 'flex-start',
      }}
    >
      {icon ? <Icon name={icon} size={11} color={t.fg} strokeWidth={2.1} /> : null}
      <Text style={{ fontSize: md ? 12 : 11, lineHeight: md ? 16 : 14, fontWeight: '700', color: t.fg, letterSpacing: -0.1 }}>
        {label}
      </Text>
    </View>
  );
}

const CHANGE: Record<string, { key: string; tone: Tone }> = {
  new: { key: 'change.new', tone: 'green' },
  increase: { key: 'change.increase', tone: 'green' },
  decrease: { key: 'change.decrease', tone: 'red' },
  unchanged: { key: 'change.unchanged', tone: 'neutral' },
  sold: { key: 'change.sold', tone: 'red' },
};

export function ChangeBadge({ change, delta }: { change: string; delta?: number | null }) {
  const { lang } = useStore();
  const t = useTranslate(lang);
  const m = CHANGE[change] ?? CHANGE.unchanged;
  const d = change === 'unchanged' || change === 'sold' ? '' : deltaText(delta);
  return <Pill label={`${t(m.key)}${d}`} tone={m.tone} />;
}

const AVATAR_COLORS = ['#3B82F6', '#8B5CF6', '#22C55E', '#F59E0B', '#EC4899', '#06B6D4', '#14B8A6', '#F97316'];

function pick(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 9973;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

/** 영어 이름의 머리글자(WB, BA). 한글 이름은 첫 글자만 쓴다. */
export function initials(name: string): string {
  const words = (name || '?').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (/[가-힣]/.test(words[0])) return words[0].charAt(0);
  const l = words.slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('');
  return l || '?';
}

/**
 * 구루 초상 자리. guruId가 있으면 로컬 실사 사진을 원형으로 깔고,
 * 사진이 없거나 로딩에 실패하면 머리글자 원형이 그대로 보인다.
 */
export function Avatar({
  name,
  guruId,
  size = 42,
  tone,
}: {
  name: string;
  guruId?: string | null;
  size?: number;
  tone?: string;
}) {
  const color = tone ?? pick(name);
  const [photoFailed, setPhotoFailed] = React.useState(false);
  const photo = guruPhoto(guruId) ?? congressPhoto(guruId);
  const showPhoto = !!photo && !photoFailed;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: S.pill,
        backgroundColor: color,
        opacity: 1,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          borderRadius: S.pill,
          backgroundColor: 'rgba(11,13,18,0.55)',
        }}
      />
      <Text
        style={{
          fontSize: size * 0.36,
          fontWeight: '700',
          letterSpacing: 0.2,
          color: C.text,
          lineHeight: size * 0.46,
        }}
      >
        {initials(name)}
      </Text>
      {showPhoto ? (
        <Image
          source={photo}
          resizeMode="cover"
          onError={() => setPhotoFailed(true)}
          accessibilityIgnoresInvertColors
          style={{ position: 'absolute', top: 0, left: 0, width: size, height: size }}
        />
      ) : null}
      {showPhoto ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            borderRadius: S.pill,
            borderWidth: size >= 36 ? 1 : StyleSheet.hairlineWidth,
            borderColor: 'rgba(255,255,255,0.14)',
          }}
        />
      ) : null}
    </View>
  );
}

/** 종목 원형 배지. 로고 대신 티커 머리글자를 섹터 색으로 보여 준다. */
export function TickerBadge({
  ticker,
  sector,
  size = 36,
}: {
  ticker?: string | null;
  sector?: string | null;
  size?: number;
}) {
  const color = sectorColor(sector ?? 'Other');
  const text =
    (ticker ?? '—')
      .replace(/-USD$/i, '')
      .replace(/\.(KS|KQ|US)$/i, '')
      .replace(/[^A-Z0-9.]/gi, '')
      .slice(0, 5) || '—';
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: S.pill,
        backgroundColor: 'rgba(255,255,255,0.04)',
        borderWidth: 1,
        borderColor: `${color}66`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{
          fontSize: size * (text.length >= 5 ? 0.22 : 0.27),
          fontWeight: '700',
          color,
          letterSpacing: -0.2,
        }}
        numberOfLines={1}
      >
        {text}
      </Text>
    </View>
  );
}

export function Btn({
  label,
  onPress,
  variant = 'solid',
  small,
  disabled,
  style,
  icon,
}: {
  label: string;
  onPress?: () => void;
  variant?: 'solid' | 'outline' | 'quiet' | 'amber';
  small?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  icon?: IconName;
}) {
  const map = {
    solid: { bg: C.text, fg: C.bg, border: C.text },
    outline: { bg: 'transparent', fg: C.text, border: C.borderStrong },
    quiet: { bg: 'transparent', fg: C.textSub, border: 'transparent' },
    amber: { bg: C.amber, fg: '#1A1206', border: C.amber },
  } as const;
  const v = map[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        { backgroundColor: v.bg, borderColor: v.border, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={small ? 13 : 15} color={v.fg} strokeWidth={2.2} /> : null}
      <Text style={{ fontSize: small ? 12 : 14, fontWeight: '700', color: v.fg, letterSpacing: -0.1 }}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({
  name,
  onPress,
  size = 38,
  color = C.text,
  active,
  accessibilityLabel,
}: {
  name: IconName;
  onPress?: () => void;
  size?: number;
  color?: string;
  active?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: S.pill,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: active ? C.surfaceHi : 'rgba(255,255,255,0.04)',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name={name} size={size * 0.46} color={color} strokeWidth={2} />
    </Pressable>
  );
}

/** Kinfo식 세그먼트 탭 — 트랙 위에 흰 알약. */
export function SegmentedPills<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segment}>
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <Pressable
            key={t.key}
            onPress={() => onChange(t.key)}
            accessibilityLabel={t.label}
            style={[styles.segmentItem, on && { backgroundColor: C.text }]}
          >
            <Text
              style={{
                fontSize: 12.5,
                fontWeight: on ? '700' : '600',
                color: on ? C.bg : C.textSub,
                letterSpacing: -0.2,
              }}
            >
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** 기간·정렬용 작은 필. */
export function MiniPill({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      style={{
        borderRadius: S.pill,
        paddingHorizontal: 10,
        paddingVertical: 5,
        backgroundColor: active ? C.surfaceHi : 'transparent',
        borderWidth: 1,
        borderColor: active ? C.borderStrong : 'transparent',
      }}
    >
      <Text style={{ fontSize: 11.5, fontWeight: '700', color: active ? C.text : C.textFaint }}>{label}</Text>
    </Pressable>
  );
}

/** 구루 상세 탭 — Stockcircle식 알약 탭. */
export function PillTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <Pressable
            key={t.key}
            onPress={() => onChange(t.key)}
            accessibilityLabel={t.label}
            style={{
              flex: 1,
              borderRadius: S.pill,
              paddingVertical: 9,
              alignItems: 'center',
              backgroundColor: on ? C.amber : C.surfaceAlt,
            }}
          >
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: on ? '#1A1206' : C.textSub }}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Empty({ title, body }: { title: string; body?: string }) {
  return (
    <View style={{ paddingVertical: 30, alignItems: 'center' }}>
      <Text style={[T.h3, { color: C.textSub }]}>{title}</Text>
      {body ? <Text style={[T.meta, { marginTop: 6, textAlign: 'center' }]}>{body}</Text> : null}
    </View>
  );
}

/** 13F 공시 지연·투자권유 아님 고지. 모든 화면 하단에 들어간다. */
export function Disclaimer({ tight }: { tight?: boolean }) {
  const { lang } = useStore();
  const t = useTranslate(lang);
  return (
    <Text
      style={{
        fontSize: 10.5,
        lineHeight: 16,
        color: C.textFaint,
        paddingHorizontal: S.screenX,
        paddingTop: tight ? 14 : 22,
        paddingBottom: 16,
      }}
    >
      {t('disclaimer.short')}
    </Text>
  );
}

export function AdSlot({ onUpgrade }: { onUpgrade: () => void }) {
  const { lang } = useStore();
  const t = useTranslate(lang);
  return (
    <Pressable onPress={onUpgrade} style={styles.ad}>
      <View style={styles.adTag}>
        <Text style={{ fontSize: 9, letterSpacing: 1.2, fontWeight: '700', color: C.textFaint }}>AD</Text>
      </View>
      <View style={{ flex: 1, paddingLeft: 10 }}>
        <Text style={{ fontSize: 12, fontWeight: '600', color: C.textSub }}>{t('ad.title')}</Text>
        <Text style={{ fontSize: 10.5, color: C.textFaint, marginTop: 1 }}>{t('ad.body')}</Text>
      </View>
      <Icon name="chevronRight" size={16} color={C.textFaint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 24,
    paddingBottom: 10,
  },
  card: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: S.radius,
  },
  btn: {
    minHeight: 42,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderRadius: S.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    outlineWidth: 0,
  } as object,
  btnSmall: { minHeight: 32, paddingHorizontal: 12 },
  segment: {
    flexDirection: 'row',
    backgroundColor: C.surfaceAlt,
    borderRadius: S.pill,
    padding: 3,
    alignSelf: 'flex-start',
  },
  segmentItem: {
    borderRadius: S.pill,
    paddingHorizontal: 13,
    paddingVertical: 7,
    outlineWidth: 0,
  } as object,
  ad: {
    marginHorizontal: S.screenX,
    marginTop: 12,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: S.radiusSm,
    backgroundColor: C.surface,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 11,
  },
  adTag: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: C.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
