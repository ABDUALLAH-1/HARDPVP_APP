import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useParams } from 'react-router-dom';
import { Drawer } from '@heroui/react';
import { useAuth } from '../../lib/authContext.js';
import { CommandPalette } from './CommandPalette.js';
import { navigationFor } from './navigation.js';
import { TitleBar } from './TitleBar.js';
import { tx } from '../../i18n/tx.js';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { guildId } = useParams();
  const { pathname } = useLocation();
  const { setActiveGuildId, guildSummary, hasPagePerm } = useAuth();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setActiveGuildId(guildId ?? null);
  }, [guildId, setActiveGuildId]);

  useEffect(() => {
    const handler = () => setPaletteOpen(true);
    window.addEventListener('rh-open-palette', handler);
    return () => window.removeEventListener('rh-open-palette', handler);
  }, []);

  const base = guildId ? `/dashboard/${guildId}` : '/dashboard';
  const groups = guildId ? navigationFor(guildSummary, hasPagePerm) : [];
  const slug = pathname.slice(base.length + 1).split('/')[0];
  const current = groups.find((group) => group.pages.some((page) => page.slug === slug));

  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-x-clip bg-background text-foreground">
      <TitleBar
        base={base}
        groups={groups}
        current={current}
        onOpenMenu={() => setMenuOpen(true)}
        onOpenPalette={() => setPaletteOpen(true)}
      />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-10">{children}</main>

      <Drawer.Backdrop isOpen={menuOpen} onOpenChange={setMenuOpen} isDismissable>
        <Drawer.Content placement="left" className="w-72 p-0">
          <Drawer.Dialog>
            <Drawer.Header className="px-5 py-4">
              <Drawer.Heading className="rh-name text-lg">RockHard Bot</Drawer.Heading>
            </Drawer.Header>
            <Drawer.Body className="overflow-y-auto px-3 pb-8">
              <nav aria-label={tx('Dashboard Navigation')} onClick={() => setMenuOpen(false)} className="space-y-5">
                <NavLink to={base} end className="rh-word block">
                  {tx('Home')}
                </NavLink>
                {groups.map((group) => (
                  <section key={group.key}>
                    <h2 className="px-3 pb-1 text-sm text-faint">{group.name}</h2>
                    {group.pages.map((page) => (
                      <NavLink key={page.slug} to={`${base}/${page.slug}`} className="rh-word block">
                        {page.name}
                        {page.enabled === false && <span className="font-normal text-faint"> {tx('(off)')}</span>}
                      </NavLink>
                    ))}
                  </section>
                ))}
              </nav>
            </Drawer.Body>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>

      <CommandPalette isOpen={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
