import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { Switch, toast } from '@heroui/react';
import { PLUGINS_REGISTRY, type PluginId } from '@rockhard/shared';
import { BotMark, Wordmark } from '../components/BotLogo.js';
import { AppShell } from '../components/layout/AppShell.js';
import { PLUGIN_GROUPS } from '../components/layout/navigation.js';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../lib/authContext.js';
import { useTranslation } from 'react-i18next';
import { tx, txListed } from '../i18n/tx.js';

export function DashboardHome() {
  const { guildId } = useParams();
  const { guildSummary, guildLoading, refreshGuildSummary, hasPagePerm } = useAuth();
  const { t } = useTranslation();
  const base = `/dashboard/${guildId}`;

  const togglePlugin = async (pluginId: PluginId, enabled: boolean) => {
    try {
      await apiFetch(`/api/v1/guilds/${guildId}/plugins/${pluginId}/toggle`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled }),
      });
    } catch {
      return; // apiFetch already showed the reason
    }
    const name = txListed(PLUGINS_REGISTRY.find((p) => p.id === pluginId)?.defaultName ?? pluginId);
    toast.success(`${name} ${enabled ? t('common.enabled') : t('common.disabled')}`);
    await refreshGuildSummary();
  };

  if (!guildSummary) {
    return (
      <AppShell>
        <p className="py-16 text-muted">
          {guildLoading
            ? t('common.loading')
            : tx('Could not load server dashboard. Ensure RockHard Bot is in this server and you have permissions.')}
        </p>
      </AppShell>
    );
  }

  const { stats, guild, canSetUp, setupDone, enabledPlugins } = guildSummary;
  const waiting = [
    { count: stats.pendingAppeals, label: t('overview.pendingAppeals'), slug: 'ban-appeal' },
    { count: stats.openSuggestions, label: t('overview.openSuggestions'), slug: 'suggestions' },
    { count: stats.activeCases, label: t('overview.activeCases'), slug: 'moderation' },
  ];

  return (
    <AppShell>
      {/* The H of the logo, far larger than the page, as in the app and on the website. */}
      <div className="relative isolate -mt-8 mx-[calc(50%-50vw)] overflow-hidden border-b border-border px-[calc(50vw-50%)]">
        <BotMark height={1000} className="absolute -top-20 start-[38vw] -z-10 opacity-20" />
        <section className="grid content-end gap-8 pt-16 pb-14 sm:min-h-[24rem]">
          <Wordmark className="w-full max-w-md" />
          <div className="space-y-3">
            <h1 className="rh-title">
              {canSetUp && !setupDone ? tx('Run Setup to finish') : tx('RockHard Bot is running')}
            </h1>
            <p className="max-w-xl text-lg text-muted">
              {canSetUp && !setupDone
                ? tx('Everything is ready. RockHard Bot only needs to know which channels and roles to use.')
                : tx('{count} members in {name}', { count: guild.memberCount, name: guild.name })}
            </p>
          </div>
          {canSetUp && !setupDone ? (
            <Link to={`${base}/setup`} className="rh-go justify-self-start">
              {tx('Open Setup')}
            </Link>
          ) : (
            <dl className="flex flex-wrap gap-x-12 gap-y-4">
              {waiting.map((item) => (
                <Link key={item.slug} to={`${base}/${item.slug}`} className="group">
                  <dt className="text-muted group-hover:text-foreground">{item.label}</dt>
                  <dd className="text-2xl font-bold tabular-nums">{item.count}</dd>
                </Link>
              ))}
            </dl>
          )}
        </section>
      </div>

      <div className="grid gap-x-14 gap-y-12 pt-10 lg:grid-cols-2">
        {PLUGIN_GROUPS.map((group) => (
          <section key={group.key}>
            <h2 className="text-xl font-bold">{group.name()}</h2>
            <ul className="mt-2 divide-y divide-border">
              {group.plugins.map((id) => {
                const plugin = PLUGINS_REGISTRY.find((p) => p.id === id)!;
                const name = txListed(plugin.defaultName);
                return (
                  <li key={id} className="flex items-center justify-between gap-5 py-3.5">
                    <Link to={`${base}/${plugin.slug}`} className="group min-w-0">
                      <span className="font-semibold group-hover:text-accent">{name}</span>
                      <span className="block text-sm text-muted">{txListed(plugin.defaultDescription)}</span>
                    </Link>
                    {hasPagePerm('overview', 'edit') && (
                      <Switch
                        aria-label={name}
                        isSelected={Boolean(enabledPlugins[id])}
                        onChange={(on) => void togglePlugin(id, on)}
                      >
                        <Switch.Content>
                          <Switch.Control>
                            <Switch.Thumb />
                          </Switch.Control>
                        </Switch.Content>
                      </Switch>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </AppShell>
  );
}
