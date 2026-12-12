import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { C, S, T } from '../theme';
import { Avatar, Card, Disclaimer, Empty, IconButton, Pill, SectionTitle, TickerBadge } from '../components/UI';
import { Icon } from '../components/Icon';
import { compactName, data, guruName, rankedGurus, searchStocks, topByHolders } from '../data';
import { koName, searchKo } from '../data/ko';
import { sectorOf } from '../data/sectors';
import { loadQuotes, percentText, priceText, searchMarket, type MarketChart, type MarketHit } from '../lib/market';
import { useTranslate, type Lang } from '../lib/i18n';
import { useStore } from '../store';
import type { Route } from '../nav';

/** 검색 결과 한 줄. 13F 종목과 Yahoo 검색 결과를 같은 모양으로 합친다. */
interface Row {
  key: string;
  symbol?: string;
  cusip?: string;
  name: string;
  sub: string;
  holders?: number;
  exchange?: string;
  sector?: string;
  type?: string;
}

const POPULAR: Record<Lang, string[]> = {
  en: ['NVDA', 'AAPL', 'MSTR', 'TSLA', 'Bitcoin', 'Ethereum', 'S&P 500'],
  ko: ['삼성전자', '엔비디아', 'MSTR', '테슬라', '비트코인', '이더리움', '코스피'],
};

export function SearchScreen({ go }: { go: (r: Route) => void }) {
  const { consumeSearch, removeRecent, recent, proActive, searchesLeft, openPro, isWatched, toggleWatch, lang } = useStore();
  const t = useTranslate(lang);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [remote, setRemote] = useState<MarketHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [quotes, setQuotes] = useState<Record<string, MarketChart | null>>({});

  // 입력이 멈춘 뒤에만 서버(Yahoo) 검색을 부른다. 여기서는 무료 횟수를 차감하지 않는다.
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setRemote([]);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    const timer = setTimeout(() => {
      searchMarket(q).then((r) => {
        if (!alive) return;
        setRemote(r);
        setLoading(false);
      });
    }, 260);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query]);

  const localRows: Row[] = useMemo(() => {
    if (!query.trim()) return [];
    return searchStocks(query, 16).map((s) => ({
      key: s.ticker ?? s.cusip,
      symbol: s.ticker,
      cusip: s.cusip,
      name: lang === 'en' ? compactName(s.issuer) : koName(s.ticker) ?? compactName(s.issuer),
      sub: compactName(s.issuer),
      holders: s.holderCount,
      sector: sectorOf(s.ticker, s.issuer),
      type: s.ticker?.includes('.KS') ? 'KOSPI' : 'US',
    }));
  }, [query, lang]);

  const dictRows: Row[] = useMemo(() => {
    if (!query.trim()) return [];
    const have = new Set(localRows.map((r) => (r.symbol ?? '').toUpperCase()));
    const out: Row[] = [];
    for (const e of searchKo(query)) {
      if (have.has(e.s.toUpperCase())) continue;
      have.add(e.s.toUpperCase());
      out.push({
        key: e.s,
        symbol: e.s,
        name: lang === 'en' ? e.en : e.ko[0],
        sub: lang === 'en' ? e.ko[0] : e.en,
        exchange: e.s.includes('.KS') ? 'KOSPI' : e.s.includes('.KQ') ? 'KOSDAQ' : 'US',
        sector: e.sector,
        type: e.type,
      });
    }
    return out;
  }, [query, localRows, lang]);

  const rows: Row[] = useMemo(() => {
    const seen = new Set<string>();
    const out: Row[] = [];
    for (const r of [...localRows, ...dictRows]) {
      seen.add((r.symbol ?? r.cusip ?? r.name).toUpperCase());
      out.push(r);
    }
    for (const h of remote) {
      const k = h.symbol.toUpperCase();
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({
        key: h.symbol,
        symbol: h.symbol,
        name: lang === 'en' ? h.name : h.nameKo ?? h.name,
        sub: lang === 'en' ? h.nameKo ?? '' : h.name,
        holders: 0,
        exchange: h.exchangeName || h.exchange,
        sector: h.sector,
        type: h.type,
      });
    }
    return out.slice(0, 20);
  }, [localRows, dictRows, remote, lang]);

  const quoteKey = rows
    .map((r) => r.symbol)
    .filter((v): v is string => !!v)
    .slice(0, 12)
    .join(',');

  useEffect(() => {
    if (!quoteKey) {
      setQuotes({});
      return;
    }
    let alive = true;
    loadQuotes(quoteKey.split(',')).then((q) => {
      if (alive) setQuotes(q);
    });
    return () => {
      alive = false;
    };
  }, [quoteKey]);

  const guruHits = useMemo(() => {
    if (!query) return [];
    const q = query.toLowerCase();
    return rankedGurus().filter(
      (g) =>
        g.nameKo.includes(query) ||
        g.nameEn.toLowerCase().includes(q) ||
        g.fund.toLowerCase().includes(q) ||
        (g.form4?.ticker ?? '').toLowerCase() === q,
    );
  }, [query]);

  const leaders = topByHolders(5);

  const run = (q: string) => {
    const v = q.trim();
    if (!v) return;
    setText(v);
    setQuery(v);
  };

  /** 결과를 실제로 열 때만 무료 검색 1회를 센다. 결과 없음·실패에는 차감하지 않는다. */
  const openStock = (row: Row) => {
    if (consumeSearch(query || row.symbol || row.sub) === 'limit') return;
    if (row.cusip && row.symbol) go({ name: 'stock', cusip: row.cusip, symbol: row.symbol, label: row.name });
    else if (row.symbol) go({ name: 'stock', symbol: row.symbol, label: row.name });
    else if (row.cusip) go({ name: 'stock', cusip: row.cusip });
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
      <View style={{ paddingHorizontal: S.screenX, paddingTop: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={T.display}>{t('search.title')}</Text>
          <IconButton name="bell" onPress={() => go({ name: 'settings' })} accessibilityLabel={t('notif.status')} />
        </View>

        <View style={styles.field}>
          <Icon name="search" size={18} color={C.textSub} strokeWidth={2} />
          <TextInput
            value={text}
            onChangeText={(v) => {
              setText(v);
              setQuery(v);
            }}
            onSubmitEditing={() => setQuery(text)}
            placeholder={t('search.placeholder')}
            placeholderTextColor={C.textFaint}
            style={styles.input}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel={t('search.a11y')}
          />
          {text ? (
            <Pressable
              onPress={() => {
                setText('');
                setQuery('');
              }}
              hitSlop={8}
              accessibilityLabel={t('search.clear')}
            >
              <Icon name="close" size={16} color={C.textFaint} strokeWidth={2.2} />
            </Pressable>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
          <Text style={[T.meta, { fontSize: 11.5 }]}>
            {proActive
              ? t('search.pro')
              : searchesLeft > 0
                ? t('search.left', { n: searchesLeft })
                : t('search.used')}
          </Text>
          {!proActive ? (
            <Pressable onPress={() => openPro('search')} hitSlop={6}>
              <Text style={{ fontSize: 11.5, color: C.greenBright, fontWeight: '700' }}>{t('search.unlimited')}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {!query.trim() ? (
        <>
          {recent.length > 0 ? (
            <View style={{ paddingHorizontal: S.screenX }}>
              <SectionTitle label={t('search.recent')} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {recent.map((r) => (
                  <View key={r} style={styles.chip}>
                    <Pressable onPress={() => run(r)} hitSlop={4}>
                      <Text style={{ fontSize: 12.5, color: C.text, fontWeight: '600' }}>{r}</Text>
                    </Pressable>
                    <Pressable onPress={() => removeRecent(r)} hitSlop={8} accessibilityLabel={`${r} — ${t('search.clear')}`}>
                      <Icon name="close" size={13} color={C.textFaint} strokeWidth={2.2} />
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <View style={{ paddingHorizontal: S.screenX }}>
            <SectionTitle label={t('search.popular')} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {POPULAR[lang].map((p) => (
                <Pressable key={p} onPress={() => run(p)} style={styles.popular}>
                  <Text style={{ fontSize: 12.5, fontWeight: '600', color: C.text }}>{p}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={{ paddingHorizontal: S.screenX }}>
            <SectionTitle label={t('search.mostHeld')} />
            <Card pad={0}>
              {leaders.map((s, i) => {
                const watched = isWatched(s.ticker ?? s.cusip);
                return (
                  <View key={s.cusip}>
                    {i > 0 ? <View style={[styles.rowRule, { marginLeft: 62 }]} /> : null}
                    <View style={styles.row}>
                      <Pressable
                        style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                        onPress={() =>
                          go({
                            name: 'stock',
                            cusip: s.cusip,
                            symbol: s.ticker,
                            label: lang === 'en' ? compactName(s.issuer) : koName(s.ticker) ?? compactName(s.issuer),
                          })
                        }
                        accessibilityLabel={`${compactName(s.issuer)}`}
                      >
                        <TickerBadge ticker={s.ticker} sector={sectorOf(s.ticker, s.issuer)} size={34} />
                        <View style={{ flex: 1, marginLeft: 11 }}>
                          <Text style={[T.h3, { fontSize: 14 }]} numberOfLines={1}>
                            {lang === 'en' ? compactName(s.issuer) : koName(s.ticker) ?? compactName(s.issuer)}
                          </Text>
                          <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]}>
                            {s.ticker ?? '—'} · {t('common.holders', { n: s.holderCount })}
                          </Text>
                        </View>
                      </Pressable>
                      <Pressable
                        onPress={() => toggleWatch(s.ticker ?? s.cusip)}
                        hitSlop={6}
                        accessibilityLabel={`${compactName(s.issuer)} — ${t('stock.watch')}`}
                        style={[styles.plus, watched && { backgroundColor: C.greenBg, borderColor: 'transparent' }]}
                      >
                        <Icon name={watched ? 'check' : 'plus'} size={15} color={watched ? C.greenBright : C.textSub} strokeWidth={2.3} />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </Card>
          </View>

          <View style={{ paddingHorizontal: S.screenX }}>
            <SectionTitle label={t('search.popularGurus')} />
            <Card pad={0}>
              {rankedGurus()
                .slice(0, 4)
                .map((g, i) => (
                  <View key={g.id}>
                    {i > 0 ? <View style={[styles.rowRule, { marginLeft: 62 }]} /> : null}
                    <Pressable
                      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                      onPress={() => go({ name: 'guru', id: g.id })}
                      accessibilityLabel={`${guruName(g, lang)} — ${t('guru.title')}`}
                    >
                      <Avatar name={g.nameEn || g.nameKo} guruId={g.id} size={38} />
                      <View style={{ flex: 1, marginLeft: 11 }}>
                        <Text style={[T.h3, { fontSize: 14 }]}>{guruName(g, lang)}</Text>
                        <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]} numberOfLines={1}>
                          {g.fund}
                        </Text>
                      </View>
                      <Pill
                        label={g.kind === 'form4' ? 'FORM 4' : g.cagr != null ? `${t('rank.unit.cagr')} ${g.cagr}%` : '13F'}
                        tone={g.kind === 'form4' ? 'amber' : g.cagr != null ? 'green' : 'neutral'}
                      />
                    </Pressable>
                  </View>
                ))}
            </Card>
          </View>
        </>
      ) : (
        <View style={{ paddingHorizontal: S.screenX }}>
          {loading && rows.length === 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 22 }}>
              <ActivityIndicator size="small" color={C.greenBright} />
              <Text style={[T.meta, { fontSize: 12 }]}>{t('search.searching')}</Text>
            </View>
          ) : null}

          {!loading && rows.length === 0 && guruHits.length === 0 ? (
            <Empty title={t('search.none')} body={t('search.noneBody', { q: query })} />
          ) : null}

          {rows.length > 0 ? (
            <>
              <SectionTitle label={t('search.companies', { n: rows.length })} />
              <Card pad={0}>
                {rows.map((r, i) => {
                  const watched = isWatched(r.key);
                  const q = r.symbol ? quotes[r.symbol] : undefined;
                  const pct = q?.changePercent ?? null;
                  const tone = pct == null ? C.textSub : pct >= 0 ? C.greenBright : C.redBright;
                  return (
                    <View key={`${r.key}-${i}`}>
                      {i > 0 ? <View style={[styles.rowRule, { marginLeft: 62 }]} /> : null}
                      <View style={styles.row}>
                        <Pressable
                          style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                          onPress={() => openStock(r)}
                          accessibilityLabel={r.name}
                        >
                          <TickerBadge ticker={r.symbol ?? r.name.slice(0, 4)} sector={r.sector ?? sectorOf(r.symbol, r.sub || r.name)} size={34} />
                          <View style={{ flex: 1, marginLeft: 11, marginRight: 8 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text style={[T.h3, { fontSize: 14, flexShrink: 1 }]} numberOfLines={1}>
                                {r.name}
                              </Text>
                              {r.holders ? <Pill label={t('search.holdersBadge', { n: r.holders })} tone="green" /> : null}
                            </View>
                            <Text style={[T.meta, { marginTop: 2, fontSize: 11 }]} numberOfLines={1}>
                              {r.symbol ?? '—'}
                              {r.exchange ? ` · ${r.exchange}` : ''}
                            </Text>
                          </View>
                        </Pressable>

                        <View style={{ alignItems: 'flex-end', minWidth: 62 }}>
                          {q?.price != null ? (
                            <>
                              <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
                                {priceText(q.price, q.currency)}
                              </Text>
                              <Text style={{ fontSize: 10.5, fontWeight: '600', color: tone, marginTop: 2, fontVariant: ['tabular-nums'] }}>
                                {percentText(pct)}
                              </Text>
                            </>
                          ) : (
                            <Text style={{ fontSize: 10, color: C.textFaint }}>
                              {r.type === 'ETF' ? t('stock.etf') : r.type === 'INDEX' ? t('stock.index') : ''}
                            </Text>
                          )}
                        </View>

                        <Pressable
                          onPress={() => toggleWatch(r.key)}
                          hitSlop={6}
                          accessibilityLabel={`${r.name} — ${t('stock.watch')}`}
                          style={[styles.plus, { marginLeft: 9 }, watched && { backgroundColor: C.greenBg, borderColor: 'transparent' }]}
                        >
                          <Icon name={watched ? 'check' : 'plus'} size={14} color={watched ? C.greenBright : C.textSub} strokeWidth={2.3} />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </Card>
            </>
          ) : null}

          {guruHits.length > 0 ? (
            <>
              <SectionTitle label={t('search.gurus', { n: guruHits.length })} />
              <Card pad={0}>
                {guruHits.map((g, i) => (
                  <View key={g.id}>
                    {i > 0 ? <View style={[styles.rowRule, { marginLeft: 62 }]} /> : null}
                    <Pressable
                      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                      onPress={() => go({ name: 'guru', id: g.id })}
                      accessibilityLabel={`${guruName(g, lang)} — ${t('guru.title')}`}
                    >
                      <Avatar name={g.nameEn || g.nameKo} guruId={g.id} size={38} />
                      <View style={{ flex: 1, marginLeft: 11 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={[T.h3, { fontSize: 14 }]}>{guruName(g, lang)}</Text>
                          {g.kind === 'form4' ? <Pill label="FORM 4" tone="amber" /> : null}
                        </View>
                        <Text style={[T.meta, { marginTop: 2, fontSize: 11.5 }]} numberOfLines={1}>
                          {g.fundShort} · {g.kind === 'form4' ? t('search.insider') : t('guru.rank', { n: g.rank })}
                        </Text>
                      </View>
                      <Pill
                        label={g.kind === 'form4' ? t('search.insider') : g.cagr != null ? t('search.reported', { n: g.cagr }) : '13F'}
                        tone={g.kind === 'form4' ? 'amber' : g.cagr != null ? 'green' : 'neutral'}
                      />
                    </Pressable>
                  </View>
                ))}
              </Card>
            </>
          ) : null}
        </View>
      )}

      <Text style={[T.meta, { paddingHorizontal: S.screenX, paddingTop: 18, fontSize: 11.5 }]}>
        {t('search.footer', { stocks: data.stocks.length, funds: data.gurusWithData })}
      </Text>
      <Disclaimer />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: S.pill,
    paddingHorizontal: 14,
    height: 46,
    marginTop: 16,
  },
  input: {
    flex: 1,
    minWidth: 0,
    outlineWidth: 0,
    outlineStyle: 'none',
    fontSize: 14,
    color: C.text,
    paddingVertical: 0,
  } as object,
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: C.surfaceAlt,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: S.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  popular: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: S.pill,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14 },
  rowRule: { height: S.rule, backgroundColor: C.border },
  plus: {
    width: 30,
    height: 30,
    borderRadius: S.pill,
    borderWidth: 1,
    borderColor: C.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
