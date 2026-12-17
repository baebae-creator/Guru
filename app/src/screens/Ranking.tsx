import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Avatar, Card, Disclaimer, Pill, SegmentedPills } from '../components/UI';
import { CongressMemberRow } from '../components/Congress';
import { Icon } from '../components/Icon';
import { data, guruName, overlapStocks, rankedGurus } from '../data';
import { congressMembers } from '../data/congress';
import { useStore } from '../store';
import { useTranslate } from '../lib/i18n';
import type { Route } from '../nav';
import type { Guru } from '../types';

type Mode = 'cagr' | 'y1' | 'q';
type Filter = 'all' | '13f' | 'form4' | 'congress';

function compactUsd(v: number | null | undefined): string {
  if (v == null) return '—';
  if (v >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(0)}M`;
  return `$${v.toFixed(0)}`;
}

export function RankingScreen({ go }: { go: (r: Route) => void }) {
  const { follows, lang } = useStore();
  const t = useTranslate(lang);
  const [mode, setMode] = useState<Mode>('cagr');
  const [filter, setFilter] = useState<Filter>('all');
  const gurus = rankedGurus();

  const f13 = useMemo(() => gurus.filter((g) => g.kind !== 'form4'), [gurus]);
  const f4g = useMemo(() => gurus.filter((g) => g.form4), [gurus]);

  const value = (g: Guru): number | null => {
    if (mode === 'cagr') return g.cagr;
    if (mode === 'y1') return g.return13f?.oneYear ?? null;
    return g.return13f?.quarter ?? null;
  };

  const list = useMemo(() => {
    if (filter === 'form4') {
      return [...f4g].sort((a, b) => (b.form4?.marketValue ?? -1) - (a.form4?.marketValue ?? -1));
    }
    const src = filter === '13f' ? f13 : [...f13, ...f4g.filter((g) => g.kind === 'form4')];
    return [...src].sort((a, b) => {
      const av = value(a);
      const bv = value(b);
      if (av == null && bv == null) return a.rank - b.rank;
      if (av == null) return 1;
      if (bv == null) return -1;
      return bv - av;
    });
  }, [filter, mode, f13, f4g]);

  const withCagr = gurus.filter((g) => g.cagr != null);
  const noCagr = gurus.filter((g) => g.cagr == null && g.kind !== 'form4');
  const noData = f13.filter((g) => g.return13f?.oneYear == null).length;
  const unit = mode === 'cagr' ? 'cagr' : mode === 'y1' ? 'y1' : 'q';

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
      <View style={styles.top}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <Text style={T.display}>{t('rank.title')}</Text>
          <Pill label={t('common.peopleCount', { n: gurus.length })} tone="neutral" size="md" />
        </View>
        <Text style={[T.micro, { marginTop: 8 }]}>
          {t('rank.sub', { n13: f13.length, n4: f4g.length, nc: congressMembers.length })}
        </Text>

        <View style={{ marginTop: 14 }}>
          <SegmentedPills
            tabs={[
              { key: 'all', label: t('rank.filter.all', { n: gurus.length }) },
              { key: '13f', label: t('rank.filter.13f', { n: f13.length }) },
              { key: 'form4', label: t('rank.filter.form4', { n: f4g.length }) },
              { key: 'congress', label: t('rank.filter.congress', { n: congressMembers.length }) },
            ]}
            value={filter}
            onChange={setFilter}
          />
        </View>

        {filter !== 'form4' && filter !== 'congress' ? (
          <View style={{ marginTop: 10 }}>
            <SegmentedPills
              tabs={[
                { key: 'cagr', label: t('rank.mode.cagr') },
                { key: 'y1', label: t('rank.mode.y1') },
                { key: 'q', label: t('rank.mode.q') },
              ]}
              value={mode}
              onChange={setMode}
            />
          </View>
        ) : null}

        <Text style={[T.meta, { marginTop: 10, fontSize: 11.5 }]}>
          {filter === 'form4'
            ? t('rank.explain.form4')
            : filter === 'congress'
              ? t('rank.explain.congress')
              : mode === 'cagr'
                ? t('rank.explain.cagr')
                : mode === 'y1'
                  ? t('rank.explain.y1')
                  : t('rank.explain.q')}
        </Text>
      </View>

      <View style={{ paddingHorizontal: S.screenX, paddingTop: 14 }}>
        <Pressable
          onPress={() => go({ name: 'overlap' })}
          accessibilityLabel={t('rank.overlapCta')}
          style={({ pressed }) => [styles.overlapCta, pressed && { opacity: 0.8 }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[T.h3, { fontSize: 14 }]}>{t('rank.overlapCta')}</Text>
            <Text style={[T.meta, { marginTop: 3, fontSize: 11.5 }]}>
              {t('rank.overlapCtaSub', { n: overlapStocks().length })}
            </Text>
          </View>
          <Icon name="chevronRight" size={17} color={C.textSub} />
        </Pressable>
      </View>

      {filter === 'congress' ? (
        <View style={{ paddingHorizontal: S.screenX, paddingTop: 14 }}>
          <Card pad={0}>
            {congressMembers.map((m, i) => (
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
      ) : (
        <View style={{ paddingHorizontal: S.screenX, paddingTop: 14, gap: 8 }}>
          {list.map((g, i) => {
            const isF4 = filter === 'form4' || g.kind === 'form4';
            const f4v = g.form4?.marketValue ?? null;
            const main = isF4 ? f4v ?? null : value(g);
            const r = g.return13f;
            const sub = isF4
              ? `${g.form4?.relationship ?? t('rank.insider')}`
              : mode === 'cagr'
                ? `${g.cagrPeriod ?? t('guru.periodUnknown')}`
                : r == null
                  ? t('rank.noCalc')
                  : t('rank.sample', { n: ((mode === 'y1' ? r.coverageOneYear : r.coverageQuarter) * 100).toFixed(0) });
            const isFollow = follows.includes(g.id);
            const medal = i === 0 ? C.amber : i === 1 ? '#CBD5E1' : i === 2 ? '#B45309' : C.textFaint;
            const mainColor = isF4 ? C.text : main == null ? C.textFaint : main >= 0 ? C.greenBright : C.redBright;
            return (
              <Pressable
                key={g.id}
                onPress={() => go({ name: 'guru', id: g.id })}
                accessibilityLabel={`${guruName(g, lang)} — ${t('guru.title')}`}
                style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}
              >
                <View style={{ width: 20 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: medal, fontVariant: ['tabular-nums'] }}>{i + 1}</Text>
                </View>
                <Avatar name={g.nameEn || g.nameKo} guruId={g.id} size={42} />
                <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[T.h3, { fontSize: 14.5, flexShrink: 1 }]} numberOfLines={1}>
                      {guruName(g, lang)}
                    </Text>
                    {isF4 && filter !== 'form4' ? <Pill label="FORM 4" tone="amber" /> : null}
                    {isFollow ? <Pill label={t('rank.following')} tone="green" /> : null}
                  </View>
                  <Text style={[T.meta, { marginTop: 3, fontSize: 11.5 }]} numberOfLines={1}>
                    {g.fundShort} · {sub}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', minWidth: 70 }}>
                  <Text
                    style={{
                      fontSize: 20,
                      fontWeight: '700',
                      color: mainColor,
                      fontVariant: ['tabular-nums'],
                      letterSpacing: -0.4,
                    }}
                  >
                    {isF4 ? compactUsd(main) : main == null ? '—' : `${main > 0 ? '+' : ''}${main}%`}
                  </Text>
                  <Text style={{ fontSize: 10, color: C.textFaint, marginTop: 2 }}>
                    {isF4 ? t('rank.stake') : t(`rank.unit.${unit}`)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      <View style={styles.foot}>
        {filter === 'congress' ? (
          <Text style={[T.meta, { fontSize: 11.5 }]}>{t('rank.foot.congress')}</Text>
        ) : (
          <>
            <Text style={[T.meta, { fontSize: 11.5 }]}>
              {t('rank.foot.cagr', { a: withCagr.length, b: f13.filter((g) => g.return13f?.oneYear != null).length })}
              {noData > 0 ? t('rank.foot.noData', { n: noData }) : ''}
              {t('rank.foot.form4', { n: f4g.length })}
            </Text>
            {noCagr.length > 0 ? (
              <Text style={[T.meta, { marginTop: 6, fontSize: 11.5 }]}>{t('rank.foot.noCagr', { n: noCagr.length })}</Text>
            ) : null}
            <Text style={[T.meta, { marginTop: 6, fontSize: 11.5 }]}>{t('rank.foot.jensen')}</Text>
            <Text style={[T.meta, { marginTop: 6, fontSize: 11.5 }]}>{t('rank.foot.form4Explain')}</Text>
          </>
        )}
      </View>
      <Disclaimer />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: S.screenX, paddingTop: 18 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: S.radius,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  foot: { paddingHorizontal: S.screenX, paddingTop: 16 },
  overlapCta: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surfaceAlt,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: S.radius,
    paddingVertical: 13,
    paddingHorizontal: 16,
    gap: 10,
  },
});
