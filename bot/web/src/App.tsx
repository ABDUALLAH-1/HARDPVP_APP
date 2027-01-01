import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { I18nProvider } from '@heroui/react';
import { useTranslation } from 'react-i18next';
import { tx } from './i18n/tx.js';

const EntryPage = lazy(() => import('./pages/EntryPage.js').then((m) => ({ default: m.EntryPage })));
const DocsPage = lazy(() => import('./pages/DocsPage.js').then((m) => ({ default: m.DocsPage })));
const DashboardHome = lazy(() => import('./pages/DashboardHome.js').then((m) => ({ default: m.DashboardHome })));
const SettingsPage = lazy(() => import('./pages/SettingsPage.js').then((m) => ({ default: m.SettingsPage })));
const CommandsPage = lazy(() => import('./pages/CommandsPage.js').then((m) => ({ default: m.CommandsPage })));
const UsageLogsPage = lazy(() => import('./pages/UsageLogsPage.js').then((m) => ({ default: m.UsageLogsPage })));

const CustomCommandsPage = lazy(() =>
  import('./pages/plugins/CustomCommandsPage.js').then((m) => ({ default: m.CustomCommandsPage }))
);
const SecurityPage = lazy(() => import('./pages/plugins/SecurityPage.js').then((m) => ({ default: m.SecurityPage })));
const PlayersPage = lazy(() => import('./pages/plugins/PlayersPage.js').then((m) => ({ default: m.PlayersPage })));
const BroadcastPage = lazy(() =>
  import('./pages/plugins/BroadcastPage.js').then((m) => ({ default: m.BroadcastPage }))
);
const StatusPage = lazy(() => import('./pages/plugins/StatusPage.js').then((m) => ({ default: m.StatusPage })));
const SuggestionsPage = lazy(() =>
  import('./pages/plugins/SuggestionsPage.js').then((m) => ({ default: m.SuggestionsPage }))
);
const RanksPage = lazy(() => import('./pages/plugins/RanksPage.js').then((m) => ({ default: m.RanksPage })));
const StaffPage = lazy(() => import('./pages/StaffPage.js').then((m) => ({ default: m.StaffPage })));
const MessageBuilderPage = lazy(() =>
  import('./pages/plugins/MessageBuilderPage.js').then((m) => ({ default: m.MessageBuilderPage }))
);

export function App() {
  // Draws every page again when the language changes, without losing what is being edited.
  const { i18n } = useTranslation();
  return (
    // Tells the components which way the arrow keys go and what to say to screen readers.
    <I18nProvider locale={i18n.language === 'ar' ? 'ar-AE-u-nu-latn' : 'en-US'}>
      <Suspense
        fallback={
          <div className="min-h-screen bg-background flex items-center justify-center text-sm text-muted">
            {tx('Loading RockHard Bot...')}
          </div>
        }
      >
        <Routes>
          <Route path="/dashboard" element={<EntryPage />} />
          <Route path="/docs" element={<DocsPage />} />

          <Route path="/dashboard/:guildId" element={<DashboardHome />} />
          <Route path="/dashboard/:guildId/staff/:tab" element={<StaffPage />} />
          <Route path="/dashboard/:guildId/settings" element={<SettingsPage />} />
          <Route path="/dashboard/:guildId/commands" element={<CommandsPage />} />
          <Route path="/dashboard/:guildId/usage-logs" element={<UsageLogsPage />} />

          <Route path="/dashboard/:guildId/custom-commands" element={<CustomCommandsPage />} />
          <Route path="/dashboard/:guildId/message-builder" element={<MessageBuilderPage />} />
          <Route path="/dashboard/:guildId/players" element={<PlayersPage />} />
          <Route path="/dashboard/:guildId/ranks" element={<RanksPage />} />
          <Route path="/dashboard/:guildId/broadcast" element={<BroadcastPage />} />
          <Route path="/dashboard/:guildId/status" element={<StatusPage />} />
          <Route path="/dashboard/:guildId/suggestions" element={<SuggestionsPage />} />
          <Route path="/dashboard/:guildId/security" element={<SecurityPage />} />

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </I18nProvider>
  );
}

export default App;
