import '@fontsource-variable/cairo';
import '@fontsource-variable/saira/wdth.css';
import '@fontsource-variable/saira/wdth-italic.css';
import './ui/heroui.css';
import '@hardpvp/ui/shapes.css';
import './ui/styles.css';
import { I18nProvider } from '@heroui/react';
import { addArabic, setLanguage, useLanguage } from '@hardpvp/ui';
import { createRoot } from 'react-dom/client';
import { ar } from './ar.ts';
import { Launcher } from './launcher/Launcher.tsx';
import { Overlay } from './overlay/Overlay.tsx';
import { live } from './net/live.ts';
import { platform } from './platform.ts';
import { preferences } from './preferences.ts';
import { session, useApp } from './state.ts';
import { PROTOTYPE, startPrototype } from './prototype/currency/mode.ts'; // PROTOTYPE
import { CurrencySwitcher } from './prototype/currency/Currency.tsx'; // PROTOTYPE
import { Notices } from './ui/Notices.tsx';

const root = document.documentElement;
root.dataset.surface = platform.surface;
addArabic(ar);

function applyPreferences(): void {
  const { language, hudScale, hudTop, menuKey, talkKey } = preferences.get();
  if (root.lang !== language) {
    setLanguage(language);
    root.lang = language;
    root.dir = language === 'ar' ? 'rtl' : 'ltr';
    // The backend writes some texts itself, and has to know the language for those.
    live.renew();
  }
  root.style.setProperty('--hud-scale', String(hudScale));
  root.style.setProperty('--hud-top', `${hudTop}px`);
  if (platform.surface === 'overlay') void platform.setKeys({ menu: menuKey, talk: talkKey });
}
preferences.subscribe(applyPreferences);
applyPreferences();

platform.onGame((game) => useApp.setState({ game }));
if (PROTOTYPE) startPrototype();
else void session.restore();

if (platform.native) {
  // This is an app, not a web page: no context menu, reload, print or browser search.
  addEventListener('contextmenu', (event) => event.preventDefault());
  addEventListener('keydown', (event) => {
    const page = /^F([1-9]|1[0-2])$/.test(event.key) || (event.ctrlKey && /^[fgjpru+\-0]$/i.test(event.key));
    if (page) event.preventDefault();
  });
}

function App() {
  const language = useLanguage();
  // HeroUI brings its own texts and direction. Numbers stay in the digits the game uses.
  return (
    <I18nProvider key={language} locale={language === 'ar' ? 'ar-AE-u-nu-latn' : 'en-US'}>
      {platform.surface === 'overlay' ? <Overlay /> : <Launcher />}
      <Notices />
      {PROTOTYPE && <CurrencySwitcher />}
    </I18nProvider>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
