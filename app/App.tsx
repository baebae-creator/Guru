import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native';
import { ProModal } from './src/components/ProModal';
import { C, S } from './src/theme';
import { StoreProvider } from './src/store';
import { isTab, type Route, type Tab } from './src/nav';
import { RadarScreen } from './src/screens/Radar';
import { RankingScreen } from './src/screens/Ranking';
import { SearchScreen } from './src/screens/Search';
import { GuruScreen } from './src/screens/Guru';
import { StockScreen } from './src/screens/Stock';
import { SettingsScreen } from './src/screens/Settings';

const TABS: { key: Tab; label: string }[] = [
  { key: 'radar', label: '레이더' },
  { key: 'ranking', label: '랭킹' },
  { key: 'search', label: '검색' },
  { key: 'settings', label: '설정' },
];

function Shell() {
  const [route, setRoute] = useState<Route>({ name: 'radar' });
  const [stack, setStack] = useState<Route[]>([]);
  const { width } = useWindowDimensions();

  const go = useCallback((r: Route) => {
    setStack((s) => [...s, route]);
    setRoute(r);
  }, [route]);

  const back = useCallback(() => {
    setStack((s) => {
      if (s.length === 0) return s;
      setRoute(s[s.length - 1]);
      return s.slice(0, -1);
    });
  }, []);

  const tab = (t: Tab) => () => {
    setStack([]);
    setRoute({ name: t });
  };

  const content = (() => {
    switch (route.name) {
      case 'radar':
        return <RadarScreen go={go} />;
      case 'ranking':
        return <RankingScreen go={go} />;
      case 'search':
        return <SearchScreen go={go} />;
      case 'settings':
        return <SettingsScreen go={go} />;
      case 'guru':
        return <GuruScreen id={route.id} go={go} back={back} />;
      case 'stock':
        return <StockScreen cusip={route.cusip} go={go} back={back} />;
    }
  })();

  const currentTab: Tab = isTab(route) ? route.name : stack.length && isTab(stack[0]) ? stack[0].name : 'radar';

  return (
    <View style={styles.page}>
      <SafeAreaView style={[styles.shell, width > 560 && styles.shellWide]}>
        <StatusBar style="dark" />
        <View style={{ flex: 1 }}>{content}</View>
        {isTab(route) ? (
          <View style={styles.tabbar}>
            {TABS.map((t) => {
              const on = currentTab === t.key;
              return (
                <Pressable key={t.key} onPress={tab(t.key)} style={styles.tab} hitSlop={4}>
                  <View style={{ width: '100%', height: 2, backgroundColor: on ? C.navy : 'transparent', marginBottom: 9 }} />
                  <Text
                    style={{
                      fontSize: 11.5,
                      letterSpacing: 0.9,
                      fontWeight: on ? '700' : '500',
                      color: on ? C.ink : C.inkFaint,
                    }}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <ProModal />
      </SafeAreaView>
    </View>
  );
}

export default function App() {
  const [loaded] = useFonts({
    GuruSerif: require('./assets/fonts/GuruSerif-400.ttf'),
    GuruSerifBold: require('./assets/fonts/GuruSerif-700.ttf'),
  });
  if (!loaded && Platform.OS !== 'web') return <View style={{ flex: 1, backgroundColor: C.paper }} />;
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: Platform.OS === 'web' ? '#E7E2D8' : C.paper,
    alignItems: 'center',
    overflow: 'hidden',
  },
  shell: { flex: 1, width: '100%', backgroundColor: C.paper },
  shellWide: {
    maxWidth: 520,
    borderLeftWidth: S.rule,
    borderRightWidth: S.rule,
    borderColor: C.rule,
  },
  tabbar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: C.rule,
    paddingTop: 0,
    backgroundColor: C.paper,
  },
  tab: { flex: 1, alignItems: 'center', paddingTop: 0, paddingBottom: 14, outlineWidth: 0 } as object,
});
