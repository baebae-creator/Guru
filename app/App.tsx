import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as NavigationBar from 'expo-navigation-bar';
import { ProModal } from './src/components/ProModal';
import { Icon, type IconName } from './src/components/Icon';
import { C } from './src/theme';
import { StoreProvider } from './src/store';
import { configurePush } from './src/lib/push';
import { isTab, type Route, type Tab } from './src/nav';
import { RadarScreen } from './src/screens/Radar';
import { RankingScreen } from './src/screens/Ranking';
import { SearchScreen } from './src/screens/Search';
import { GuruScreen } from './src/screens/Guru';
import { StockScreen } from './src/screens/Stock';
import { SettingsScreen } from './src/screens/Settings';

const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'radar', label: '홈', icon: 'home' },
  { key: 'ranking', label: '랭킹', icon: 'trophy' },
  { key: 'search', label: '검색', icon: 'search' },
  { key: 'settings', label: '설정', icon: 'settings' },
];

// 웹에서 모달 안의 버튼에 브라우저 기본 포커스 테두리가 생기지 않게 한다(앱은 터치 우선).
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('gf-style')) {
  const el = document.createElement('style');
  el.id = 'gf-style';
  el.textContent = '#gf-pro-sheet :focus { outline: none !important; }';
  document.head.appendChild(el);
}

/** 인셋이 0으로 보고되는 예외(웹·측정 전 첫 프레임)에서도 상태바에 붙지 않게 두는 최소 여백. */
const MIN_TOP = 12;

function Shell() {
  const [route, setRoute] = useState<Route>({ name: 'radar' });
  const [stack, setStack] = useState<Route[]>([]);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  // 인셋이 0으로 보고되는 예외(웹·측정 전 첫 프레임)에서도 헤더가 상태바에 붙지 않게 최소값을 둔다.
  const padTop = Platform.OS === 'web' ? 0 : Math.max(insets.top, MIN_TOP);
  const padBottom = Platform.OS === 'web' ? 12 : Math.max(insets.bottom, 10);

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
        return <StockScreen cusip={route.cusip} symbol={route.symbol} fallbackName={route.label} go={go} back={back} />;
    }
  })();

  const currentTab: Tab = isTab(route) ? route.name : stack.length && isTab(stack[0]) ? stack[0].name : 'radar';

  return (
    <View style={styles.page}>
      <View style={[styles.shell, width > 560 && styles.shellWide, { paddingTop: padTop }]}>
        <StatusBar style="light" />
        <View style={{ flex: 1 }}>{content}</View>
        {isTab(route) ? (
          <View style={[styles.tabbar, { paddingBottom: padBottom }]}>
            {TABS.map((t) => {
              const on = currentTab === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={tab(t.key)}
                  style={styles.tab}
                  hitSlop={4}
                  accessibilityLabel={`탭: ${t.label}`}
                >
                  <Icon name={t.icon} size={22} color={on ? C.text : C.textFaint} strokeWidth={on ? 2.1 : 1.8} />
                  <Text
                    style={{
                      fontSize: 10,
                      marginTop: 4,
                      letterSpacing: 0.1,
                      fontWeight: on ? '700' : '500',
                      color: on ? C.text : C.textFaint,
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
      </View>
    </View>
  );
}

export default function App() {
  // 앱이 열려 있을 때도 알림 배너가 보이도록 핸들러를 한 번 등록한다.
  useEffect(() => {
    configurePush();
  }, []);

  // 안드로이드 하단 내비게이션 바: 어두운 화면에 맞춰 밝은 아이콘으로 고정(버튼식·제스처식 공통).
  useEffect(() => {
    if (Platform.OS === 'android') {
      try {
        NavigationBar.setStyle('light');
      } catch {
        // 구형 기기·미지원 조합은 조용히 넘어간다.
      }
    }
  }, []);

  return (
    <SafeAreaProvider>
      <StoreProvider>
        <Shell />
      </StoreProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: Platform.OS === 'web' ? C.bgDeep : C.bg,
    alignItems: 'center',
    overflow: 'hidden',
  },
  shell: { flex: 1, width: '100%', backgroundColor: C.bg },
  shellWide: {
    maxWidth: 520,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: C.border,
  },
  tabbar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: C.border,
    backgroundColor: C.navBg,
    paddingTop: 9,
  },
  tab: { flex: 1, alignItems: 'center', paddingBottom: 2, outlineWidth: 0 } as object,
});
