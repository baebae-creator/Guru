import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as NavigationBar from 'expo-navigation-bar';
import { ProModal } from './src/components/ProModal';
import { Icon, type IconName } from './src/components/Icon';
import { C } from './src/theme';
import { StoreProvider, useStore } from './src/store';
import { padBottomOf, padTopOf, useSafeInsets } from './src/lib/insets';
import { configurePush } from './src/lib/push';
import { useTranslate } from './src/lib/i18n';
import { isTab, type Route, type Tab } from './src/nav';
import { RadarScreen } from './src/screens/Radar';
import { RankingScreen } from './src/screens/Ranking';
import { SearchScreen } from './src/screens/Search';
import { GuruScreen } from './src/screens/Guru';
import { StockScreen } from './src/screens/Stock';
import { SettingsScreen } from './src/screens/Settings';
import { CongressListScreen, CongressScreen } from './src/screens/Congress';
import { OverlapScreen } from './src/screens/Overlap';
import { Fresh13DScreen } from './src/screens/Fresh13D';
import { MacroScreen } from './src/screens/Macro';
import { Onboarding } from './src/screens/Onboarding';

const TAB_KEYS: { key: Tab; labelKey: string; icon: IconName }[] = [
  { key: 'radar', labelKey: 'tabs.home', icon: 'home' },
  { key: 'ranking', labelKey: 'tabs.ranking', icon: 'trophy' },
  { key: 'search', labelKey: 'tabs.search', icon: 'search' },
  { key: 'settings', labelKey: 'tabs.settings', icon: 'settings' },
];

// 웹에서 모달 안의 버튼에 브라우저 기본 포커스 테두리가 생기지 않게 한다(앱은 터치 우선).
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('gf-style')) {
  const el = document.createElement('style');
  el.id = 'gf-style';
  el.textContent = '#gf-pro-sheet :focus { outline: none !important; }';
  document.head.appendChild(el);
}

function Shell() {
  const [route, setRoute] = useState<Route>({ name: 'radar' });
  const [stack, setStack] = useState<Route[]>([]);
  const { width } = useWindowDimensions();
  const { lang, onboarded, finishOnboarding } = useStore();
  const t = useTranslate(lang);

  // 상단 = 상태바·컷아웃, 하단 = 내비게이션 바(3버튼·제스처). 회전·키보드·멀티윈도우에서 다시 잰다.
  const insets = useSafeInsets();
  const padTop = padTopOf(insets.top);
  const padBottom = padBottomOf(insets.bottom);

  const go = useCallback(
    (r: Route) => {
      setStack((s) => [...s, route]);
      setRoute(r);
    },
    [route],
  );

  const back = useCallback(() => {
    setStack((s) => {
      if (s.length === 0) return s;
      setRoute(s[s.length - 1]);
      return s.slice(0, -1);
    });
  }, []);

  const tab = (next: Tab) => () => {
    setStack([]);
    setRoute({ name: next });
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
      case 'congressList':
        return <CongressListScreen lang={lang} go={go} back={back} />;
      case 'congress':
        return <CongressScreen id={route.id} lang={lang} go={go} back={back} />;
      case 'overlap':
        return <OverlapScreen go={go} back={back} />;
      case 'fresh13d':
        return <Fresh13DScreen go={go} back={back} />;
      case 'macro':
        return <MacroScreen go={go} back={back} />;
    }
  })();

  const currentTab: Tab = isTab(route) ? route.name : stack.length && isTab(stack[0]) ? stack[0].name : 'radar';

  // 첫 실행 온보딩 — 본 화면과 같은 셸 안에서 그린다(온보딩이 자기 상·하단 여백을 잡는다).
  if (!onboarded) {
    return (
      <View style={styles.page}>
        <View style={[styles.shell, width > 560 && styles.shellWide]}>
          <StatusBar style="light" />
          <Onboarding lang={lang} onDone={finishOnboarding} />
          {/* 온보딩 내용이 상태바 시계·아이콘 위로 비치지 않게 막는 띠 */}
          <View pointerEvents="none" style={[styles.statusBackdrop, { height: padTop }]} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <View style={[styles.shell, width > 560 && styles.shellWide, { paddingTop: padTop }]}>
        <StatusBar style="light" />
        {/* 탭 화면은 아래 탭바가 하단 여백을 맡고, 밀려 올라온 화면은 여기서 확보한다. */}
        <View style={{ flex: 1, paddingBottom: isTab(route) ? 0 : padBottom }}>{content}</View>
        {isTab(route) ? (
          <View style={[styles.tabbar, { paddingBottom: padBottom }]}>
            {TAB_KEYS.map((item) => {
              const on = currentTab === item.key;
              const label = t(item.labelKey);
              return (
                <Pressable
                  key={item.key}
                  onPress={tab(item.key)}
                  style={styles.tab}
                  hitSlop={4}
                  accessibilityLabel={t('tab.a11y', { label })}
                >
                  <Icon name={item.icon} size={22} color={on ? C.text : C.textFaint} strokeWidth={on ? 2.1 : 1.8} />
                  <Text
                    style={{
                      fontSize: 10,
                      marginTop: 4,
                      letterSpacing: 0.1,
                      fontWeight: on ? '700' : '500',
                      color: on ? C.text : C.textFaint,
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <ProModal />
        {/* 스크롤한 내용이 상태바 시계·아이콘 위로 비치지 않게 막는 띠 */}
        <View pointerEvents="none" style={[styles.statusBackdrop, { height: padTop }]} />
      </View>
    </View>
  );
}

/** 첫 실행 온보딩 → (완료 직후) Pro 안내 1회. 저장된 기기는 바로 본 화면으로 간다. */
function Gate() {
  const { ready } = useStore();
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return <Shell />;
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
        <Gate />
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
  /** 상태바 뒤를 덮는 불투명 띠 — 스크롤 내용이 시계·배터리 위로 올라오지 않는다. */
  statusBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: C.bg,
    zIndex: 20,
  },
  tab: { flex: 1, alignItems: 'center', paddingBottom: 2, outlineWidth: 0 } as object,
});
