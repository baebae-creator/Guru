import React, { useMemo, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, S, T } from '../theme';
import { Card, Disclaimer, IconButton, Pill, SegmentedPills } from '../components/UI';
import { Fresh13DCard } from '../components/Fresh13D';
import { data, fresh13dList, stockByCusip } from '../data';
import { useTranslate } from '../lib/i18n';
import { useStore } from '../store';
import type { Route } from '../nav';
import type { Fresh13D } from '../types';

type Filter = 'all' | '13d' | '13g';

/** FRESH 13D 피드 전체 — SEC EDGAR에서 본문까지 파싱한 13D/13G 대량지분 공시. */
export function Fresh13DScreen({ go, back }: { go: (r: Route) => void; back: () => void }) {
  const { lang } = useStore();
  const t = useTranslate(lang);
  const [filter, setFilter] = useState<Filter>('all');
  const all = useMemo(() => fresh13dList(), []);
  const isD = (f: Fresh13D) => (f.form ?? '').includes('13D');
  const isG = (f: Fresh13D) => (f.form ?? '').includes('13G');
  const list = useMemo(
    () => all.filter((f) => (filter === 'all' ? true : filter === '13d' ? isD(f) : isG(f))),
    [all, filter],
  );

  const open = (item: Fresh13D) => {
    const stock = item.cusip ? stockByCusip(item.cusip) : undefined;
    if (stock || item.ticker) {
      go({ name: 'stock', cusip: stock?.cusip ?? item.cusip ?? undefined, symbol: stock?.ticker ?? item.ticker ?? undefined, label: item.issuer ?? undefined });
    } else {
      Linking.openURL(item.url).catch(() => {});
    }
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
      <View style={styles.nav}>
        <IconButton name="arrowLeft" onPress={back} accessibilityLabel={t('common.back')} />
        <Text style={[T.h3, { fontSize: 13.5, color: C.textSub }]}>{t('f13.title')}</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.top}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <Text style={T.display}>FRESH 13D</Text>
          <Pill label={t('f13.count', { n: list.length })} tone="amber" size="md" />
        </View>
        <Text style={[T.meta, { marginTop: 8 }]}>{t('f13.sub', { n: all.length })}</Text>

        <View style={{ marginTop: 14 }}>
          <SegmentedPills
            tabs={[
              { key: 'all', label: t('f13.filter.all', { n: all.length }) },
              { key: '13d', label: t('f13.filter.13d', { n: all.filter(isD).length }) },
              { key: '13g', label: t('f13.filter.13g', { n: all.filter(isG).length }) },
            ]}
            value={filter}
            onChange={setFilter}
          />
        </View>
        <Text style={[T.meta, { marginTop: 10, fontSize: 11.5 }]}>{t('f13.explain')}</Text>
      </View>

      <View style={{ paddingHorizontal: S.screenX, paddingTop: 14 }}>
        <Card pad={0}>
          {list.length === 0 ? (
            <Text style={[T.meta, { padding: 16 }]}>{t('f13.empty')}</Text>
          ) : (
            list.map((item, i) => (
              <View key={item.id ?? `${item.guruId}-${item.accession}-${i}`}>
                {i > 0 ? <View style={styles.rule} /> : null}
                <Fresh13DCard item={item} lang={lang} onPress={() => open(item)} />
              </View>
            ))
          )}
        </Card>
      </View>

      <Text style={{ fontSize: 10.5, lineHeight: 16, color: C.textFaint, paddingHorizontal: S.screenX, paddingTop: 14 }}>
        {t('overlap.foot', { n: data.gurusWithData })}
      </Text>
      <Disclaimer />
    </ScrollView>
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
  rule: { height: S.rule, backgroundColor: C.border, marginHorizontal: 16 },
});
