import React from 'react';
import { NavLink, useParams } from 'react-router-dom';
import { PLUGINS_REGISTRY, type PluginId } from '@rockhard/shared';
import {
  Activity,
  AudioLines,
  Award,
  BadgeCheck,
  Bell,
  Blocks,
  ClipboardList,
  Clock,
  DatabaseBackup,
  FileText,
  Flag,
  Gavel,
  Gift,
  Gauge,
  LayoutDashboard,
  LayoutTemplate,
  Lightbulb,
  Link2,
  Lock,
  MessageSquare,
  Radio,
  Scale,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Ticket,
  UserCheck,
  UserPlus,
  Wand2,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../lib/authContext.js';
import { useTranslation } from 'react-i18next';
import { tx, txListed } from '../../i18n/tx.js';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Settings,
  ShieldAlert,
  Scale,
  MessageSquareReply: MessageSquare,
  Gauge,
  Gavel,
  Terminal,
  FileText,
  ScrollText,
  Blocks,
  Wrench,
  Sparkles,
  Bell,
  Flag,
  Award,
  Lightbulb,
  UserPlus,
  BadgeCheck,
  ClipboardList,
  Clock,
  AudioLines,
  DatabaseBackup,
  Gift,
  Radio,
  LayoutTemplate,
  Link2,
  Lock,
  ShieldCheck,
  Ticket,
  UserCheck,
};

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { guildId } = useParams();
  const { guildSummary, hasPagePerm } = useAuth();
  const { t } = useTranslation();

  if (!guildId) return null;
  const base = `/dashboard/${guildId}`;

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-default text-foreground [&_svg]:text-accent'
        : 'text-muted hover:bg-surface-secondary hover:text-foreground'
    }`;

  const categories: Array<{ key: PluginId[]; label: string }> = [
    { key: ['security', 'join-verification', 'server-backup'], label: tx('Protection') },
    { key: ['automod', 'auto-punish', 'auto-slowmode', 'moderation', 'ban-appeal', 'report'], label: tx('Moderation') },
    {
      key: ['logging', 'custom-commands', 'auto-reply', 'message-builder', 'recurring-reminders'],
      label: tx('Automation'),
    },
    { key: ['giveaways', 'invite-tracker'], label: tx('Events & Rewards') },
    {
      key: ['tickets', 'voice', 'welcome', 'reaction-roles', 'suggestions', 'forms', 'social-alerts'],
      label: tx('Community & Integrations'),
    },
  ];

  return (
    <nav aria-label={tx('Dashboard Navigation')} className="space-y-5 p-3">
      <div className="space-y-1">
        <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{tx('Core')}</p>
        <NavLink to={base} end className={linkClass} onClick={onNavigate}>
          <span className="inline-flex items-center gap-2.5">
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            {t('nav.overview')}
          </span>
        </NavLink>
        {guildSummary?.canSetUp && (
          <NavLink to={`${base}/setup`} className={linkClass} onClick={onNavigate}>
            <span className="inline-flex items-center gap-2.5">
              <Wand2 className="h-4 w-4 shrink-0" />
              {tx('Setup')}
            </span>
          </NavLink>
        )}
        {hasPagePerm('settings', 'view') && (
          <NavLink to={`${base}/settings`} className={linkClass} onClick={onNavigate}>
            <span className="inline-flex items-center gap-2.5">
              <Settings className="h-4 w-4 shrink-0" />
              {t('nav.settings')}
            </span>
          </NavLink>
        )}
        {hasPagePerm('commands', 'view') && (
          <NavLink to={`${base}/commands`} className={linkClass} onClick={onNavigate}>
            <span className="inline-flex items-center gap-2.5">
              <Terminal className="h-4 w-4 shrink-0" />
              {t('nav.commands')}
            </span>
          </NavLink>
        )}
        {hasPagePerm('usage-logs', 'view') && (
          <NavLink to={`${base}/usage-logs`} className={linkClass} onClick={onNavigate}>
            <span className="inline-flex items-center gap-2.5">
              <Activity className="h-4 w-4 shrink-0" />
              {t('nav.usageLogs')}
            </span>
          </NavLink>
        )}
      </div>

      {categories.map((cat) => {
        const plugins = PLUGINS_REGISTRY.filter((p) => cat.key.includes(p.id) && hasPagePerm(p.pageKey, 'view'));
        if (plugins.length === 0) return null;
        return (
          <div key={cat.label} className="space-y-1">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{cat.label}</p>
            {plugins.map((p) => {
              const Icon = ICON_MAP[p.icon] ?? Blocks;
              const isEnabled = Boolean(guildSummary?.enabledPlugins?.[p.id]);
              return (
                <NavLink key={p.id} to={`${base}/${p.slug}`} className={linkClass} onClick={onNavigate}>
                  <span className="inline-flex items-center gap-2.5 truncate">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{txListed(p.defaultName)}</span>
                  </span>
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${isEnabled ? 'bg-emerald-400' : 'bg-surface-tertiary'}`}
                  />
                </NavLink>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
