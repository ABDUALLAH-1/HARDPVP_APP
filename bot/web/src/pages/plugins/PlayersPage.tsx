import { Card, Input, Label } from '@heroui/react';
import type { PlayersConfig } from '@rockhard/shared';
import { SwitchField } from '../../components/common/fields.js';
import { GameLink } from '../../components/common/GameLink.js';
import { PluginHeader } from '../../components/common/PluginHeader.js';
import { SingleRolePicker } from '../../components/common/RolePicker.js';
import { AppShell } from '../../components/layout/AppShell.js';
import { UnsavedChangesBar } from '../../components/layout/UnsavedChangesBar.js';
import { tx } from '../../i18n/tx.js';
import { useSectionConfig } from './useSectionConfig.js';

export function PlayersPage() {
  const { data, setData, loading, saving, dirty, save, reset, showOriginal } =
    useSectionConfig<PlayersConfig>('players');

  return (
    <AppShell>
      <PluginHeader pluginId="players" onShowOriginal={showOriginal} />
      {loading || !data ? (
        <p className="py-10 text-center text-sm text-muted">{tx('Loading Players...')}</p>
      ) : (
        <div className="space-y-6 pb-20">
          <GameLink page="players" />
          <Card className="overflow-visible">
            <Card.Content className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>{tx('Role for New Members')}</Label>
                <SingleRolePicker
                  value={data.memberRoleId}
                  onChange={(memberRoleId) => setData({ ...data, memberRoleId })}
                />
                <p className="mt-1 text-xs text-muted">{tx('Given to everyone who joins the server.')}</p>
              </div>
              <div className="space-y-3">
                <SwitchField
                  label={tx('Only after the rules are accepted')}
                  value={data.memberRoleAfterRules ?? true}
                  onChange={(memberRoleAfterRules) => setData({ ...data, memberRoleAfterRules })}
                />
                <SwitchField
                  label={tx('Also give it to members already here')}
                  value={data.memberRoleExisting ?? false}
                  onChange={(memberRoleExisting) => setData({ ...data, memberRoleExisting })}
                />
              </div>
            </Card.Content>
          </Card>
          <Card className="overflow-visible">
            <Card.Content className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>{tx('Role for Linked Accounts')}</Label>
                <SingleRolePicker
                  value={data.linkedRoleId}
                  onChange={(linkedRoleId) => setData({ ...data, linkedRoleId })}
                />
                <p className="mt-1 text-xs text-muted">
                  {tx('Given to everyone who signed in to the app with this Discord account and linked Roblox.')}
                </p>
              </div>
              <SwitchField
                label={tx('Use the Roblox Name')}
                hint={tx('The name in this server is made from the Roblox name, so staff see who is who.')}
                value={data.syncNames}
                onChange={(syncNames) => setData({ ...data, syncNames })}
              />
              {(
                [
                  ['nameFormat', tx('Name in a Gang')],
                  ['nameFormatNoTag', tx('Name without a Gang')],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <Label htmlFor={key}>{label}</Label>
                  <Input
                    id={key}
                    dir="ltr"
                    className="w-full"
                    maxLength={64}
                    value={data[key] ?? ''}
                    onChange={(e) => setData({ ...data, [key]: e.target.value })}
                  />
                </div>
              ))}
              <p className="text-xs text-muted sm:col-span-2">
                {tx('These are filled in:')} <span dir="ltr">{'{name} {tag} {id}'}</span>
              </p>
            </Card.Content>
          </Card>
        </div>
      )}
      <UnsavedChangesBar dirty={dirty} saving={saving} onSave={save} onDiscard={reset} />
    </AppShell>
  );
}
