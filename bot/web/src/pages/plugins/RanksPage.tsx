import { Card, Label } from '@heroui/react';
import { GAME_LEVELS, type GameLevel, type RanksConfig } from '@rockhard/shared';
import { SingleChannelPicker } from '../../components/common/ChannelPicker.js';
import { GameLink } from '../../components/common/GameLink.js';
import { PluginHeader } from '../../components/common/PluginHeader.js';
import { SingleRolePicker } from '../../components/common/RolePicker.js';
import { AppShell } from '../../components/layout/AppShell.js';
import { UnsavedChangesBar } from '../../components/layout/UnsavedChangesBar.js';
import { tx } from '../../i18n/tx.js';
import { useSectionConfig } from './useSectionConfig.js';

export function RanksPage() {
  const { data, setData, loading, saving, dirty, save, reset, showOriginal } = useSectionConfig<RanksConfig>('ranks');

  const setRole = (level: GameLevel, roleId: string | undefined) => {
    const { [level]: _before, ...others } = data!.roles;
    setData({ ...data!, roles: roleId ? { ...others, [level]: roleId } : others });
  };

  return (
    <AppShell>
      <PluginHeader pluginId="ranks" onShowOriginal={showOriginal} />
      {loading || !data ? (
        <p className="py-10 text-center text-sm text-muted">{tx('Loading Ranks...')}</p>
      ) : (
        <div className="space-y-6 pb-20">
          <GameLink page="ranks" />
          <Card className="overflow-visible">
            <Card.Header>
              <Card.Title>{tx('Role of Each Level')}</Card.Title>
              <Card.Description>
                {tx(
                  'A Player has the role of the higher of their two Ranks, 1v1 or team. Nobody has one before their Placement Matches are done.'
                )}
              </Card.Description>
            </Card.Header>
            <Card.Content className="grid gap-4 sm:grid-cols-2">
              {GAME_LEVELS.toReversed().map((level) => (
                <div key={level.id}>
                  <Label className="inline-flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rotate-45" style={{ backgroundColor: level.color }} aria-hidden />
                    {level.name}
                  </Label>
                  <SingleRolePicker value={data.roles[level.id]} onChange={(roleId) => setRole(level.id, roleId)} />
                </div>
              ))}
            </Card.Content>
          </Card>
          <Card className="overflow-visible">
            <Card.Content>
              <Label>{tx('Channel for New Levels')}</Label>
              <SingleChannelPicker value={data.channelId} onChange={(channelId) => setData({ ...data, channelId })} />
              <p className="mt-1 text-xs text-muted">
                {tx('Says who reached a new Level. Going down is never announced.')}
              </p>
            </Card.Content>
          </Card>
        </div>
      )}
      <UnsavedChangesBar dirty={dirty} saving={saving} onSave={save} onDiscard={reset} />
    </AppShell>
  );
}
