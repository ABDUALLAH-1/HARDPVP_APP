import React, { useCallback, useEffect, useId, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, Card } from '@heroui/react';
import { Wand2 } from 'lucide-react';
import { ConfirmModal } from '../components/common/ConfirmModal.js';
import { SwitchField } from '../components/common/fields.js';
import { ProgressBar } from '../components/common/ProgressBar.js';
import { AppShell } from '../components/layout/AppShell.js';
import { apiFetch } from '../lib/api.js';
import { useAuth, type GuildSummary } from '../lib/authContext.js';
import { setupChoices, type SetupItem } from '../lib/setupChoices.js';
import { txDate, txListed, txWord, tx } from '../i18n/tx.js';
import { useTranslation } from 'react-i18next';

interface SetupJob {
  state: 'running' | 'done';
  done: number;
  total: number;
  failed: string[];
}

interface SetupStatus {
  items: SetupItem[];
  ranAt: string | null;
  formId: string | null;
  missingPermissions: string[];
  job: SetupJob | null;
}

const LOOK_AGAIN_MS = 1500;

/** What each channel and role is for. */
const purposes = (): Record<string, string> => ({
  owner: tx('Every page of the dashboard, and every command'),
  admin: tx('Ban, kick and timeout. Every page except the protection and the general settings'),
  moderator: tx('Kick and timeout. Tickets and reports in the dashboard'),
  helper: tx('Answers Tickets. Sees Tickets and reports in the dashboard'),
  member: tx('What members get after the check in the rules channel'),
  welcome: tx('A welcome picture for each new member'),
  rules: tx('The rules, and the button that lets new members in'),
  'link-account': tx('How to get the app and link an account'),
  announcements: tx('News from staff'),
  chat: tx('Members talk here'),
  clips: tx('Clips from Matches'),
  suggestions: tx('Suggestions with votes'),
  giveaways: tx('Giveaways with a button to join'),
  'create-room': tx('Joining it opens a voice channel of your own'),
  support: tx('The buttons that open a Ticket'),
  'staff-chat': tx('Only for staff'),
  reports: tx('Reports from members, for moderators'),
  appeals: tx('Appeals against a Discord ban'),
  applications: tx('Staff applications, for admins'),
  'mod-log': tx('Punishments, deleted messages and alerts'),
  transcripts: tx('A copy of every closed Ticket'),
});

function options(item: SetupItem, summary: GuildSummary | null): Array<{ id: string; name: string }> {
  if (item.kind === 'role') {
    const roles = (summary?.roles ?? []).filter((r) => !r.managed);
    return item.key === 'member' ? roles.filter((r) => !r.aboveBot && !r.hasDangerousPerms) : roles;
  }
  const VOICE = 2;
  const TEXT = [0, 5];
  return (summary?.channels ?? []).filter((c) => (item.kind === 'voice' ? c.type === VOICE : TEXT.includes(c.type)));
}

function ItemRow(props: {
  item: SetupItem;
  purpose: string;
  choice: string;
  onChange: (next: string) => void;
  summary: GuildSummary | null;
}) {
  const { item, choice } = props;
  const id = useId();
  const sign = item.kind === 'role' ? '@' : item.kind === 'text' ? '#' : '';
  return (
    <div className="grid items-center gap-x-4 gap-y-2 border-t border-border py-3 first:border-t-0 sm:grid-cols-[1fr_16rem]">
      <label htmlFor={id} className="min-w-0">
        <span dir="ltr" className="inline-block font-medium">
          {sign}
          {item.name}
        </span>
        <span className="block text-xs text-muted">{props.purpose}</span>
      </label>
      <select
        id={id}
        value={choice}
        onChange={(e) => props.onChange(e.target.value)}
        className={`w-full rounded-xl border bg-field-background px-3 py-2 text-sm ${
          choice === 'make' ? 'border-accent text-accent' : 'border-field-border'
        }`}
      >
        <option value="make">{tx('Missing: make it')}</option>
        <option value="skip">{tx('Leave it out')}</option>
        <optgroup label={tx('Use one you have')}>
          {options(item, props.summary).map((o) => (
            <option key={o.id} value={o.id}>
              {sign}
              {o.name}
            </option>
          ))}
        </optgroup>
      </select>
    </div>
  );
}

export function SetupPage() {
  const { guildId } = useParams();
  const { guildSummary, refreshGuildSummary } = useAuth();
  const { t } = useTranslation();
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [giveMemberRole, setGiveMemberRole] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const url = `/api/v1/guilds/${guildId}/setup`;

  const load = useCallback(async () => {
    setStatus(await apiFetch<SetupStatus>(url));
  }, [url]);

  useEffect(() => {
    void load().catch(() => null); // apiFetch already showed the reason
  }, [load]);

  const running = status?.job?.state === 'running';
  useEffect(() => {
    if (!running) return;
    // Status changes every time, so this looks again until Setup is done.
    const timer = setTimeout(() => {
      void load()
        .then(() => refreshGuildSummary())
        .catch(() => null);
    }, LOOK_AGAIN_MS);
    return () => clearTimeout(timer);
  }, [running, status, load, refreshGuildSummary]);

  const items = status?.items ?? [];
  const choices = setupChoices(items, changes, Boolean(status?.ranAt));
  const count = (test: (choice: string) => boolean) => Object.values(choices).filter(test).length;
  const making = count((c) => c === 'make');
  const using = count((c) => c !== 'make' && c !== 'skip');
  const about = purposes();

  const start = async () => {
    setConfirming(false);
    await apiFetch(url, {
      method: 'POST',
      body: JSON.stringify({ choices, giveMemberRole: giveMemberRole && choices.member !== 'skip' }),
    })
      .then(async () => {
        setChanges({});
        await load();
      })
      .catch(() => null);
  };

  const groups: Array<{ key: string; title: string; items: SetupItem[] }> = [
    { key: 'roles', title: tx('Roles'), items: items.filter((i) => i.kind === 'role') },
    ...['start', 'community', 'help', 'staff'].map((key) => ({
      key,
      title: txWord(key),
      items: items.filter((i) => i.category === key),
    })),
  ];

  return (
    <AppShell showSidebar>
      <header className="mb-6 space-y-1.5">
        <h1 className="text-2xl font-bold">{tx('Setup')}</h1>
        <p className="max-w-2xl text-sm text-muted">
          {tx(
            'RockHard Bot uses the channels and roles you have, and makes the ones that are missing. It never deletes anything, and it does not change what you already set yourself.'
          )}
        </p>
      </header>

      {!status ? (
        <p className="py-12 text-center text-sm text-muted">{t('common.loading')}</p>
      ) : (
        <div className="space-y-6 pb-28">
          {status.job && (
            <Card role="status">
              <Card.Content className="space-y-2">
                <p className="font-medium">
                  {running
                    ? tx('Working: {done} of {total}', { done: status.job.done, total: status.job.total })
                    : tx('Setup is finished')}
                </p>
                <ProgressBar label={tx('Setup progress')} done={status.job.done} total={status.job.total} />
                {status.job.failed.length > 0 && (
                  <p dir="auto" className="text-sm text-warning">
                    {tx(
                      'Discord refused these: {names}. Check the RockHard Bot role and its permissions, then try again.',
                      { names: status.job.failed.join(', ') }
                    )}
                  </p>
                )}
                {!running && (
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    <Link className="text-accent underline" to={`/dashboard/${guildId}/message-builder`}>
                      {tx('Edit the rules and guides')}
                    </Link>
                    <Link className="text-accent underline" to={`/dashboard/${guildId}/tickets`}>
                      {tx('Edit the Tickets')}
                    </Link>
                    {status.formId && (
                      <Link className="text-accent underline" to={`/dashboard/${guildId}/forms/${status.formId}`}>
                        {tx('Edit the staff application')}
                      </Link>
                    )}
                  </p>
                )}
              </Card.Content>
            </Card>
          )}

          {status.missingPermissions.length > 0 && (
            <p role="alert" className="rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
              {tx('RockHard Bot needs these permissions in Discord first: {names}', {
                names: status.missingPermissions.map(txListed).join(', '),
              })}
            </p>
          )}

          {groups.map((group) => (
            <Card key={group.key}>
              <Card.Header>
                <Card.Title>{group.title}</Card.Title>
                {group.key === 'roles' && (
                  <Card.Description>
                    {tx('Setup never makes a role with Administrator, and nobody gets a staff role from it.')}
                  </Card.Description>
                )}
              </Card.Header>
              <Card.Content>
                {group.items.map((item) => (
                  <ItemRow
                    key={item.key}
                    item={item}
                    purpose={about[item.key] ?? ''}
                    choice={choices[item.key]!}
                    onChange={(next) => setChanges({ ...changes, [item.key]: next })}
                    summary={guildSummary}
                  />
                ))}
              </Card.Content>
            </Card>
          ))}

          <SwitchField
            label={tx('Give the Member role to everyone who is already in the server')}
            hint={tx('Without it they do not see the channels Setup makes until they press the button in the rules.')}
            value={giveMemberRole}
            onChange={setGiveMemberRole}
          />
          {status.ranAt && (
            <p className="text-sm text-muted">{tx('Setup last ran {date}', { date: txDate(status.ranAt) })}</p>
          )}
        </div>
      )}

      {status && (
        <div className="fixed inset-x-0 bottom-4 z-40 mx-auto w-[min(92vw,42rem)] px-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-overlay px-4 py-3 shadow-lg">
            <p className="text-sm">{tx('{making} to make, {using} of yours to use', { making, using })}</p>
            <Button
              variant="primary"
              isDisabled={running || status.missingPermissions.length > 0}
              onPress={() => setConfirming(true)}
            >
              <Wand2 className="me-1.5 h-4 w-4" />
              {tx('Run Setup')}
            </Button>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={start}
        danger={false}
        title={tx('Run Setup')}
        description={tx(
          'RockHard Bot will make {making} channels and roles, use {using} of yours, fill in the empty settings, and post the rules, the guide and the Ticket buttons.',
          { making, using }
        )}
        confirmLabel={tx('Run Setup')}
      />
    </AppShell>
  );
}
