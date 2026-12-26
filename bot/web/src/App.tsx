import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { I18nProvider } from '@heroui/react';
import { useTranslation } from 'react-i18next';
import { tx } from './i18n/tx.js';

const EntryPage = lazy(() => import('./pages/EntryPage.js').then((m) => ({ default: m.EntryPage })));
const DocsPage = lazy(() => import('./pages/DocsPage.js').then((m) => ({ default: m.DocsPage })));
const PublicBanAppealPage = lazy(() =>
  import('./pages/PublicBanAppealPage.js').then((m) => ({ default: m.PublicBanAppealPage }))
);
const DashboardHome = lazy(() => import('./pages/DashboardHome.js').then((m) => ({ default: m.DashboardHome })));
const SettingsPage = lazy(() => import('./pages/SettingsPage.js').then((m) => ({ default: m.SettingsPage })));
const CommandsPage = lazy(() => import('./pages/CommandsPage.js').then((m) => ({ default: m.CommandsPage })));
const UsageLogsPage = lazy(() => import('./pages/UsageLogsPage.js').then((m) => ({ default: m.UsageLogsPage })));

const AutomodPage = lazy(() => import('./pages/plugins/AutomodPage.js').then((m) => ({ default: m.AutomodPage })));
const AutoPunishPage = lazy(() =>
  import('./pages/plugins/AutoPunishPage.js').then((m) => ({ default: m.AutoPunishPage }))
);
const AutoReplyPage = lazy(() =>
  import('./pages/plugins/AutoReplyPage.js').then((m) => ({ default: m.AutoReplyPage }))
);
const AutoSlowmodePage = lazy(() =>
  import('./pages/plugins/AutoSlowmodePage.js').then((m) => ({ default: m.AutoSlowmodePage }))
);
const BanAppealPage = lazy(() =>
  import('./pages/plugins/BanAppealPage.js').then((m) => ({ default: m.BanAppealPage }))
);
const CustomCommandsPage = lazy(() =>
  import('./pages/plugins/CustomCommandsPage.js').then((m) => ({ default: m.CustomCommandsPage }))
);
const JoinVerificationPage = lazy(() =>
  import('./pages/plugins/JoinVerificationPage.js').then((m) => ({ default: m.JoinVerificationPage }))
);
const SecurityPage = lazy(() => import('./pages/plugins/SecurityPage.js').then((m) => ({ default: m.SecurityPage })));
const ServerBackupPage = lazy(() =>
  import('./pages/plugins/ServerBackupPage.js').then((m) => ({ default: m.ServerBackupPage }))
);
const TicketsPage = lazy(() => import('./pages/plugins/TicketsPage.js').then((m) => ({ default: m.TicketsPage })));
const VerifyPage = lazy(() => import('./pages/VerifyPage.js').then((m) => ({ default: m.VerifyPage })));
const PlayersPage = lazy(() => import('./pages/plugins/PlayersPage.js').then((m) => ({ default: m.PlayersPage })));
const RanksPage = lazy(() => import('./pages/plugins/RanksPage.js').then((m) => ({ default: m.RanksPage })));
const LoggingPage = lazy(() => import('./pages/plugins/LoggingPage.js').then((m) => ({ default: m.LoggingPage })));
const MessageBuilderPage = lazy(() =>
  import('./pages/plugins/MessageBuilderPage.js').then((m) => ({ default: m.MessageBuilderPage }))
);
const ModerationPage = lazy(() =>
  import('./pages/plugins/ModerationPage.js').then((m) => ({ default: m.ModerationPage }))
);
const ReportPage = lazy(() => import('./pages/plugins/ReportPage.js').then((m) => ({ default: m.ReportPage })));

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
          <Route path="/appeal/:guildOrVanity" element={<PublicBanAppealPage />} />
          <Route path="/verify/:token" element={<VerifyPage />} />

          <Route path="/dashboard/:guildId" element={<DashboardHome />} />
          <Route path="/dashboard/:guildId/settings" element={<SettingsPage />} />
          <Route path="/dashboard/:guildId/commands" element={<CommandsPage />} />
          <Route path="/dashboard/:guildId/usage-logs" element={<UsageLogsPage />} />

          <Route path="/dashboard/:guildId/automod" element={<AutomodPage />} />
          <Route path="/dashboard/:guildId/auto-punish" element={<AutoPunishPage />} />
          <Route path="/dashboard/:guildId/auto-reply" element={<AutoReplyPage />} />
          <Route path="/dashboard/:guildId/auto-slowmode" element={<AutoSlowmodePage />} />
          <Route path="/dashboard/:guildId/ban-appeal" element={<BanAppealPage />} />
          <Route path="/dashboard/:guildId/custom-commands" element={<CustomCommandsPage />} />
          <Route path="/dashboard/:guildId/join-verification" element={<JoinVerificationPage />} />
          <Route path="/dashboard/:guildId/logging" element={<LoggingPage />} />
          <Route path="/dashboard/:guildId/message-builder" element={<MessageBuilderPage />} />
          <Route path="/dashboard/:guildId/moderation" element={<ModerationPage />} />
          <Route path="/dashboard/:guildId/players" element={<PlayersPage />} />
          <Route path="/dashboard/:guildId/ranks" element={<RanksPage />} />
          <Route path="/dashboard/:guildId/report" element={<ReportPage />} />
          <Route path="/dashboard/:guildId/security" element={<SecurityPage />} />
          <Route path="/dashboard/:guildId/server-backup" element={<ServerBackupPage />} />
          <Route path="/dashboard/:guildId/tickets" element={<TicketsPage />} />

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </I18nProvider>
  );
}

export default App;
