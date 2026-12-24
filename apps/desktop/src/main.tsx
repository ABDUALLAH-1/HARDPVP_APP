import '@fontsource-variable/saira/wdth.css';
import '@fontsource-variable/saira/wdth-italic.css';
import '@mantine/core/styles.css';
import './ui/styles.css';
import { MantineProvider } from '@mantine/core';
import { createRoot } from 'react-dom/client';
import { Launcher } from './launcher/Launcher.tsx';
import { Overlay } from './overlay/Overlay.tsx';
import { platform } from './platform.ts';
import { preferences } from './preferences.ts';
import { session, useApp } from './state.ts';
import { Notices } from './ui/Notices.tsx';
import { theme } from './ui/theme.ts';

const root = document.documentElement;
root.dataset.surface = platform.surface;

function applyPreferences(): void {
  const { hudScale, hudTop, menuKey, talkKey } = preferences.get();
  root.style.setProperty('--hud-scale', String(hudScale));
  root.style.setProperty('--hud-top', `${hudTop}px`);
  if (platform.surface === 'overlay') void platform.setKeys({ menu: menuKey, talk: talkKey });
}
preferences.subscribe(applyPreferences);
applyPreferences();

platform.onGame((game) => useApp.setState({ game }));
void session.restore();

if (platform.native) addEventListener('contextmenu', (event) => event.preventDefault());

createRoot(document.getElementById('root')!).render(
  <MantineProvider theme={theme} forceColorScheme="dark">
    {platform.surface === 'overlay' ? <Overlay /> : <Launcher />}
    <Notices />
  </MantineProvider>,
);
