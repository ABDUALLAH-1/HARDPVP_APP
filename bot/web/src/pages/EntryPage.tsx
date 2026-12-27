import { useEffect } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from '@heroui/react';
import { useTranslation } from 'react-i18next';
import { Mark } from '@hardpvp/brand/logo';
import { useAuth } from '../lib/authContext.js';
import { tx } from '../i18n/tx.js';

/** The login sends people back here with ?authError=… when Discord refuses; say so instead of failing silently. */
function useAuthErrorToast() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const authError = params.get('authError');

  useEffect(() => {
    if (!authError) return;
    toast.danger(tx('Discord login failed. Please try again.'));
    navigate('/dashboard', { replace: true });
  }, [authError, navigate]);
}

/** `/dashboard`: login, then straight to the one Discord server the bot serves. */
export function EntryPage() {
  const { loading, authenticated, user, server, lang, setLanguage, logout } = useAuth();
  const { t } = useTranslation();
  useAuthErrorToast();

  if (!loading && authenticated && server?.canOpen) return <Navigate to={`/dashboard/${server.id}`} replace />;

  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-hidden bg-background text-foreground">
      <Mark className="h-[900px] absolute -z-10 -top-16 start-[32vw] opacity-20" />
      <header className="flex justify-end p-4">
        <a href="/" className="rh-word">
          {tx('Website')}
        </a>
        <button type="button" className="rh-word" onClick={() => setLanguage(lang === 'en' ? 'ar' : 'en')}>
          {lang === 'en' ? 'العربية' : 'English'}
        </button>
      </header>
      <main className="mx-auto grid w-full max-w-5xl flex-1 content-center gap-6 px-6 pb-24">
        <h1 dir="ltr" className="rh-name justify-self-start text-5xl leading-none sm:text-7xl">
          RockHard Bot
        </h1>
        {loading ? (
          <p className="text-lg text-muted">{t('common.loading')}</p>
        ) : !authenticated ? (
          <>
            <p className="max-w-xl text-lg leading-relaxed sm:text-xl">
              {tx('The dashboard of the HARDPVP Discord server. It opens for staff who sign in with Discord.')}
            </p>
            <a href="/api/v1/auth/login" className="rh-go justify-self-start">
              {t('nav.login')}
            </a>
          </>
        ) : server?.botPresent ? (
          <>
            <p className="max-w-xl text-lg leading-relaxed sm:text-xl">
              {tx(
                '{name} has no access to this dashboard. It opens for staff of the ER:LC server who linked their Roblox account in the app, and for people the owner added in Settings.',
                { name: user?.globalName ?? '' }
              )}
            </p>
            <button type="button" className="rh-go justify-self-start" onClick={() => void logout()}>
              {tx('Use another account')}
            </button>
          </>
        ) : (
          <>
            <p className="max-w-xl text-lg leading-relaxed sm:text-xl">
              {tx('RockHard Bot is not in the Discord server yet. Add it, then reload this page.')}
            </p>
            <a href="/api/v1/invite" className="rh-go justify-self-start">
              {tx('Add to Discord')}
            </a>
          </>
        )}
      </main>
    </div>
  );
}
