import { useEffect, useRef } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../lib/authContext.js';
import { Mark } from '@hardpvp/brand/logo';
import { tx } from '../../i18n/tx.js';
import type { NavGroup } from './navigation.js';

/** The bar of the HARDPVP app: the mark, then the pages as plain words. */
export function TitleBar(props: {
  base: string;
  groups: NavGroup[];
  current?: NavGroup;
  onOpenMenu: () => void;
  onOpenPalette: () => void;
}) {
  const { authenticated, user, lang, setLanguage, logout } = useAuth();
  const { t } = useTranslation();
  const { base, groups, current } = props;
  const { pathname } = useLocation();
  const tabs = useRef<HTMLElement>(null);

  // On a phone the tabs are wider than the screen, so the open one is brought into view.
  useEffect(() => {
    tabs.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [pathname, current?.key]);

  return (
    <header className="sticky top-0 z-30 bg-background">
      <div className="flex h-14 items-center gap-6 px-4 sm:px-6 lg:px-10">
        {groups.length > 0 && (
          <button
            type="button"
            className="rh-word -ms-2 p-2 lg:hidden"
            aria-label={tx('Open navigation')}
            onClick={props.onOpenMenu}
          >
            <Menu className="h-5 w-5" />
          </button>
        )}
        <Link to={base} aria-label="RockHard Bot" className="shrink-0">
          <Mark className="h-[18px] shrink-0" />
        </Link>
        <nav aria-label={tx('Dashboard Navigation')} className="hidden min-w-0 flex-1 gap-1 lg:flex">
          {groups.length > 0 && (
            <NavLink to={base} end className="rh-word">
              {tx('Home')}
            </NavLink>
          )}
          {groups.map((group) => (
            <Link
              key={group.key}
              to={`${base}/${group.pages[0]!.slug}`}
              className="rh-word"
              aria-current={group.key === current?.key ? 'page' : undefined}
            >
              {group.name}
            </Link>
          ))}
        </nav>

        <div className="ms-auto flex shrink-0 items-center gap-1">
          {groups.length > 0 && (
            <button
              type="button"
              className="rh-word flex items-center gap-2"
              aria-label={t('nav.commandPalette')}
              onClick={props.onOpenPalette}
            >
              <Search className="h-4 w-4" />
              <kbd className="rh-key hidden xl:inline-grid">Ctrl K</kbd>
            </button>
          )}
          <a href="/" className="rh-word hidden xl:block">
            {tx('Website')}
          </a>
          <Link to="/docs" className="rh-word hidden sm:block">
            {t('nav.docs')}
          </Link>
          <button type="button" className="rh-word" onClick={() => setLanguage(lang === 'en' ? 'ar' : 'en')}>
            {lang === 'en' ? 'العربية' : 'English'}
          </button>
          {authenticated && user ? (
            <details className="relative ms-2">
              <summary className="flex cursor-pointer list-none items-center gap-2.5 font-semibold">
                {user.avatarUrl ? (
                  <img src={user.avatarUrl} alt="" className="rh-avatar" />
                ) : (
                  <span className="rh-avatar">{user.globalName.charAt(0)}</span>
                )}
                <span className="hidden max-w-32 truncate sm:inline">{user.globalName}</span>
              </summary>
              <div className="absolute end-0 z-50 mt-2 border border-border bg-overlay p-1">
                <button type="button" onClick={() => void logout()} className="rh-word whitespace-nowrap text-danger">
                  {t('nav.logout')}
                </button>
              </div>
            </details>
          ) : (
            <a href="/api/v1/auth/login" className="rh-word">
              {t('nav.login')}
            </a>
          )}
        </div>
      </div>
      {current && (
        <nav
          ref={tabs}
          aria-label={current.name}
          className="flex gap-1 overflow-x-auto border-b border-border px-3 sm:px-5 lg:px-9"
        >
          {current.pages.map((page) => (
            <NavLink key={page.slug} to={`${base}/${page.slug}`} className="rh-tab">
              {page.name}
              {page.enabled === false && <span className="font-normal text-faint"> {tx('(off)')}</span>}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}
