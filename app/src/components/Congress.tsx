import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Avatar, Card, Pill, SectionTitle, TickerBadge } from './UI';
import { Icon } from './Icon';
import { assetKind, amountRange, partyOf, volumeText } from '../data/congress';
import { dateLabel, useTranslate, type Lang } from '../lib/i18n';
import { sectorOf } from '../data/sectors';
import type { CongressMember, CongressTrade } from '../types';

/**
 * 미 의회 거래 공시(STOCK Act) 한 줄.
 * 의원 사진 · 소속/지역 · 티커 · 매수/매도 · 공시 금액 구간을 보여 주고,
 * 누르면 그 의원의 공시 상세로 간다. 티커가 있으면 종목 화면으로도 갈 수 있다.
 */
export function CongressTradeRow({
  trade,
  member,
  lang,
  onPressMember,
  onPressStock,
  rule,
  showMember = true,
}: {
  trade: CongressTrade;
  member?: CongressMember;
  lang: Lang;
  onPressMember?: () => void;
  onPressStock?: () => void;
  rule?: boolean;
  /** 의원 상세처럼 이미 의원이 정해진 화면에서는 이름 대신 자산명을 크게 보여 준다. */
  showMember?: boolean;
}) {
  const t = useTranslate(lang);
  const kind = assetKind(trade);
  const buy = trade.k === 'buy';
  const color = buy ? C.greenBright : C.redBright;
  const p = member ? partyOf(member) : null;
  const name = member ? (lang === 'en' ? member.nameEn : member.nameKo) : '—';
  const kindLabel =
    kind === 'bond' ? t('congress.bond') : kind === 'fund' ? t('congress.fund') : kind === 'option' ? t('congress.option') : null;

  return (
    <View>
      {rule ? <View style={[styles.rule, { marginLeft: 60 }]} /> : null}
      <View style={styles.row}>
        <Pressable onPress={onPressMember} disabled={!onPressMember} style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
          <Avatar name={member?.nameEn ?? name} guruId={member?.id} size={34} />
          <View style={{ flex: 1, marginLeft: 10, marginRight: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Text style={[T.h3, { fontSize: 13.5, flexShrink: 1 }]} numberOfLines={1}>
                {showMember ? name : trade.t ?? trade.a}
              </Text>
              {showMember && p ? <PartyBadge code={p.code} color={p.color} /> : null}
              {showMember && member ? (
                <Text style={{ fontSize: 10, color: C.textFaint }} numberOfLines={1}>
                  {member.chamberState}
                </Text>
              ) : null}
            </View>
            <Text style={[T.meta, { fontSize: 10.5, marginTop: 2 }]} numberOfLines={1}>
              {showMember && trade.t ? `${trade.t} · ` : ''}
              {trade.a}
              {kindLabel ? ` · ${kindLabel}` : ''}
            </Text>
          </View>
        </Pressable>

        <Pressable onPress={onPressStock} disabled={!onPressStock || !trade.t} style={{ alignItems: 'flex-end', marginRight: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            {trade.t ? <TickerBadge ticker={trade.t} sector={sectorOf(trade.t, trade.a)} size={24} /> : null}
            <Pill label={buy ? t('kind.buy') : trade.k === 'sell' ? t('kind.sell') : t('kind.exchange')} tone={buy ? 'green' : 'red'} />
          </View>
          <Text style={{ fontSize: 10.5, color: C.textSub, marginTop: 3, fontVariant: ['tabular-nums'] }}>
            {amountRange(trade.lo, trade.hi)}
          </Text>
          <Text style={{ fontSize: 9.5, color: C.textFaint, marginTop: 1 }}>{dateLabel(lang, trade.f ?? trade.d)}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function PartyBadge({ code, color }: { code: string; color: string }) {
  return (
    <View style={{ backgroundColor: `${color}26`, borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 }}>
      <Text style={{ fontSize: 9, fontWeight: '800', color }}>{code}</Text>
    </View>
  );
}

/** 랭킹·목록용 의원 한 줄: 추정 거래액과 최근 거래일. */
export function CongressMemberRow({
  member,
  rank,
  lang,
  onPress,
  rule,
  badge = false,
}: {
  member: CongressMember;
  rank?: number;
  lang: Lang;
  onPress: () => void;
  rule?: boolean;
  /** 목록 전체가 의회일 때는 배지를 빼서 이름 자리를 넓힌다. */
  badge?: boolean;
}) {
  const t = useTranslate(lang);
  const p = partyOf(member);
  const name = lang === 'en' ? member.nameEn : member.nameKo;
  return (
    <View>
      {rule ? <View style={[styles.rule, { marginLeft: 64 }]} /> : null}
      <Pressable
        onPress={onPress}
        accessibilityLabel={`${name} — ${t('congress.title')}`}
        style={({ pressed }) => [styles.row, { opacity: pressed ? 0.75 : 1 }]}
      >
        {rank != null ? (
          <Text style={{ width: 20, fontSize: 12, fontWeight: '700', color: C.textFaint, fontVariant: ['tabular-nums'] }}>{rank}</Text>
        ) : null}
        <Avatar name={member.nameEn} guruId={member.id} size={38} />
        <View style={{ flex: 1, marginLeft: 11, marginRight: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Text style={[T.h3, { fontSize: 14, flexShrink: 1 }]} numberOfLines={1}>
              {name}
            </Text>
            <PartyBadge code={p.code} color={p.color} />
            {badge ? <Pill label={t('congress.badge')} tone="purple" /> : null}
          </View>
          <Text style={[T.meta, { fontSize: 11, marginTop: 2 }]} numberOfLines={1}>
            {member.chamber === 'Senate' ? t('congress.senate') : t('congress.house')} · {member.chamberState} ·{' '}
            {t('congress.trades', { n: member.trades })}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] }}>{volumeText(member.volume)}</Text>
          <Text style={{ fontSize: 9.5, color: C.textFaint, marginTop: 2 }}>{t('congress.estVolume')}</Text>
        </View>
        <View style={{ marginLeft: 4 }}>
          <Icon name="chevronRight" size={15} color={C.textFaint} />
        </View>
      </Pressable>
    </View>
  );
}

/** 홈의 의회 거래 섹션. */
export function CongressSection({
  members,
  trades,
  lang,
  onPressAll,
  onPressMember,
  onPressStock,
}: {
  members: CongressMember[];
  trades: CongressTrade[];
  lang: Lang;
  onPressAll: () => void;
  onPressMember: (id: string) => void;
  onPressStock: (trade: CongressTrade) => void;
}) {
  const t = useTranslate(lang);
  const byId = new Map(members.map((m) => [m.id, m]));
  return (
    <View style={{ paddingHorizontal: S.screenX }}>
      <SectionTitle label={t('radar.congress')} right={t('radar.congressSeeAll')} onRight={onPressAll} />
      <Card pad={0}>
        {trades.length === 0 ? (
          <Text style={[T.meta, { padding: 16 }]}>{t('radar.congressEmpty')}</Text>
        ) : (
          trades.map((tr, i) => (
            <CongressTradeRow
              key={`${tr.m}-${tr.d}-${tr.t ?? tr.a}-${i}`}
              trade={tr}
              member={byId.get(tr.m)}
              lang={lang}
              rule={i > 0}
              onPressMember={() => onPressMember(tr.m)}
              onPressStock={() => onPressStock(tr)}
            />
          ))
        )}
      </Card>
      <Text style={{ fontSize: 10, lineHeight: 15, color: C.textFaint, marginTop: 8 }}>{t('congress.disclaimer')}</Text>
    </View>
  );
}

/** 종목 화면의 '이 종목을 거래한 의원' 카드. */
export function CongressOnStock({
  trades,
  member,
  lang,
  onPressMember,
}: {
  trades: CongressTrade[];
  member: (id: string) => CongressMember | undefined;
  lang: Lang;
  onPressMember: (id: string) => void;
}) {
  const t = useTranslate(lang);
  if (!trades.length) return null;
  return (
    <Card style={{ marginHorizontal: S.screenX, marginTop: 12 }} pad={0}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 }}>
        <Text style={[T.h3, { fontSize: 14 }]}>{t('congress.title')}</Text>
        <Pill label={t('congress.trades', { n: trades.length })} tone="purple" />
      </View>
      <View style={[styles.rule, { marginHorizontal: 16 }]} />
      {trades.slice(0, 6).map((tr, i) => (
        <CongressTradeRow
          key={`${tr.m}-${tr.d}-${i}`}
          trade={tr}
          member={member(tr.m)}
          lang={lang}
          rule={i > 0}
          onPressMember={() => onPressMember(tr.m)}
        />
      ))}
      <Text style={{ fontSize: 10, lineHeight: 15, color: C.textFaint, padding: 12 }}>{t('congress.disclaimer')}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14 },
  rule: { height: S.rule, backgroundColor: C.border },
});
