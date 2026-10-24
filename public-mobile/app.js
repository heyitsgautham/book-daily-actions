// ===== DailyPage mobile — bootstrap =====
import { Navigator } from './src/navigation/navigator.js';
import { createTabBar } from './src/navigation/tabbar.js';
import { setHaptics } from './src/services/util.js';
import { playSfx } from './src/services/sfx.js';
import { rollupYesterdayIfNeeded, syncWidget, applyWidgetDoneQueue } from './src/state/store.js';
import { TodayScreen } from './src/screens/today.js';
import { LibraryScreen } from './src/screens/library.js';
import { AddScreen } from './src/screens/add.js';
import { StatsScreen } from './src/screens/stats.js';
import { ProfileScreen } from './src/screens/profile.js';
import { BookDetailScreen } from './src/screens/bookDetail.js';
import { mountOnboarding, isOnboarded } from './src/screens/onboarding.js';
import { applyTheme } from './src/services/theme.js';
import { rescheduleNotify } from './src/services/notify.js';

const TABS = ['today', 'library', 'add', 'stats', 'profile'];

function boot() {
  applyTheme();
  rollupYesterdayIfNeeded();
  const host = document.getElementById('screen-host');
  const ctx = {};

  const registry = {
    today: (p) => TodayScreen(p, ctx),
    library: (p) => LibraryScreen(p, ctx),
    add: (p) => AddScreen(p, ctx),
    stats: (p) => StatsScreen(p, ctx),
    profile: (p) => ProfileScreen(p, ctx),
    bookDetail: (p) => BookDetailScreen(p, ctx),
  };

  const nav = new Navigator(host, registry, TABS);
  ctx.nav = nav;

  const tabbar = createTabBar(TABS, (t) => nav.switchTab(t));
  document.body.appendChild(tabbar.el);

  nav.onChange = (activeTab, canGoBack) => {
    tabbar.setActive(activeTab);
    tabbar.el.classList.toggle('tabbar-hidden', canGoBack && activeTab === 'library');
  };

  nav.start();
  tabbar.setActive('today');

  initNative(nav);
  rescheduleNotify();
  applyWidgetDoneQueue().then(syncWidget).catch(syncWidget);

  if (!isOnboarded()) {
    mountOnboarding({
      onDone: ({ jumpTo }) => {
        if (jumpTo && TABS.includes(jumpTo)) nav.switchTab(jumpTo);
      },
    });
  }
}

function initNative(nav) {
  // Plugins are exposed on the Capacitor runtime bridge inside the WebView.
  const cap = window.Capacitor;
  const P = (cap && cap.Plugins) || {};

  if (P.Haptics) {
    setHaptics((style) => {
      if (style === 'success') P.Haptics.notification({ type: 'SUCCESS' });
      else if (style === 'error') P.Haptics.notification({ type: 'ERROR' });
      else P.Haptics.impact({ style: style === 'medium' ? 'MEDIUM' : 'LIGHT' });
    });
  }

  if (P.App) {
    P.App.addListener('backButton', () => {
      if (!nav.handleBack()) P.App.exitApp();
    });
    P.App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) applyWidgetDoneQueue().then(syncWidget).catch(syncWidget);
    });
  }

  if (P.LocalNotifications) {
    P.LocalNotifications.addListener('localNotificationActionPerformed', () => {
      nav.switchTab('today');
    });
  }

  if (P.Keyboard) {
    P.Keyboard.addListener('keyboardWillShow', () => document.body.classList.add('kb-open'));
    P.Keyboard.addListener('keyboardWillHide', () => document.body.classList.remove('kb-open'));
  }

  // ensure audio context unlock on first tap (Web Audio requires gesture)
  document.addEventListener('pointerdown', () => playSfx('tap') /* no-op if disabled */, {
    once: true,
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
