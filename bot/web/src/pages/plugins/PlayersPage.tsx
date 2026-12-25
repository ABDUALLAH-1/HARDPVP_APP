import { Card, Label } from '@heroui/react';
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
                hint={tx('The name in this server becomes the Roblox name, so staff see who is who.')}
                value={data.syncNames}
                onChange={(syncNames) => setData({ ...data, syncNames })}
              />
            </Card.Content>
          </Card>
        </div>
      )}
      <UnsavedChangesBar dirty={dirty} saving={saving} onSave={save} onDiscard={reset} />
    </AppShell>
  );
}
