import { Card } from '@heroui/react';
import { DM_KINDS, type DmKind, type StatusConfig } from '@rockhard/shared';
import { SwitchField } from '../../components/common/fields.js';
import { PluginHeader } from '../../components/common/PluginHeader.js';
import { AppShell } from '../../components/layout/AppShell.js';
import { UnsavedChangesBar } from '../../components/layout/UnsavedChangesBar.js';
import { tx, type UiText } from '../../i18n/tx.js';
import { ChannelField, NumberField, RoleField, RolesField, TextField } from './formFields.js';
import { useSectionConfig } from './useSectionConfig.js';

const KINDS: Record<DmKind, UiText> = {
  queue1v1: 'Somebody is waiting for a 1v1',
  queue2v2: 'Somebody is waiting for a 2v2',
  queue3v3: 'Somebody is waiting for a 3v3',
  players: 'The server is getting busy',
  session: 'A session starts',
  event: 'A new Event',
};

export function StatusPage() {
  const { data, setData, loading, saving, dirty, save, reset, showOriginal } = useSectionConfig<StatusConfig>('status');
  const set = <K extends keyof StatusConfig>(key: K, value: StatusConfig[K]) => setData({ ...data!, [key]: value });

  const text = (key: Parameters<typeof set>[0] & keyof StatusConfig, label: UiText, long = false, dir?: 'ltr') => (
    <TextField
      id={key}
      label={tx(label)}
      long={long}
      dir={dir}
      value={(data![key] as string) ?? ''}
      onChange={(value) => set(key, value)}
    />
  );
  const number = (
    key: 'playersAt' | 'dmCooldownMinutes' | 'votesNeeded' | 'voteMinutes',
    label: UiText,
    min: number,
    max: number
  ) => <NumberField id={key} label={tx(label)} min={min} max={max} value={data![key]} onChange={(v) => set(key, v)} />;
  const shows = (
    key: 'showServer' | 'showPlayers' | 'showMatches' | 'showSearching' | 'showSession',
    label: UiText
  ) => <SwitchField label={tx(label)} value={data![key]} onChange={(v) => set(key, v)} />;

  return (
    <AppShell>
      <PluginHeader pluginId="status" onShowOriginal={showOriginal} />
      {loading || !data ? (
        <p className="py-10 text-center text-sm text-muted">{tx('Loading...')}</p>
      ) : (
        <div className="space-y-6 pb-20">
          <Card className="overflow-visible">
            <Card.Header>
              <Card.Title>{tx('The Status Message')}</Card.Title>
              <Card.Description>{tx('An empty text uses the words RockHard Bot arrived with.')}</Card.Description>
            </Card.Header>
            <Card.Content className="grid gap-4 sm:grid-cols-2">
              <ChannelField label={tx('Channel')} value={data.channelId} onChange={(v) => set('channelId', v)} />
              {text('color', 'Color', false, 'ltr')}
              {text('title', 'Title')}
              {text('text', 'Text', true)}
              {text('thumbnailUrl', 'Small picture (https link)', false, 'ltr')}
              {text('imageUrl', 'Banner (https link)', false, 'ltr')}
              {text('joinLabel', 'Join button')}
              {text('notifyLabel', 'Notify button')}
              {text('voteLabel', 'Vote button')}
              <div className="space-y-3">
                {shows('showSession', 'Show the session')}
                {shows('showServer', 'Show the server name and code')}
                {shows('showPlayers', 'Show the players')}
                {shows('showMatches', 'Show the running Matches')}
                {shows('showSearching', 'Show who is searching')}
              </div>
            </Card.Content>
          </Card>
          <Card className="overflow-visible">
            <Card.Header>
              <Card.Title>{tx('Session Vote')}</Card.Title>
              <Card.Description>{tx('Staff run it with {command}.', { command: '/session' })}</Card.Description>
            </Card.Header>
            <Card.Content className="grid gap-4 sm:grid-cols-2">
              <RolesField
                label={tx('Who runs sessions, besides Administrators')}
                value={data.staffRoles}
                onChange={(v) => set('staffRoles', v)}
              />
              <ChannelField
                label={tx('Channel for announcements')}
                value={data.announceChannelId}
                onChange={(v) => set('announceChannelId', v)}
              />
              <RoleField label={tx('Role to mention')} value={data.pingRoleId} onChange={(v) => set('pingRoleId', v)} />
              {number('votesNeeded', 'Votes needed', 1, 100)}
              {number('voteMinutes', 'Minutes a vote stays open', 5, 1440)}
              {text('voteText', 'Text while a vote is open', true)}
              {text('startText', 'Text when a session starts', true)}
              {text('endText', 'Text when a session ends', true)}
              <p className="text-xs text-muted sm:col-span-2">
                {tx('These are filled in:')} <span dir="ltr">{'{votes} {needed} {ends}'}</span>
              </p>
            </Card.Content>
          </Card>
          <Card>
            <Card.Header>
              <Card.Title>{tx('Notifications by DM')}</Card.Title>
              <Card.Description>{tx('Only members who ask for one get it.')}</Card.Description>
            </Card.Header>
            <Card.Content className="grid gap-4 sm:grid-cols-2">
              {DM_KINDS.map((kind) => (
                <SwitchField
                  key={kind}
                  label={tx(KINDS[kind])}
                  value={data.dmKinds.includes(kind)}
                  onChange={(on) =>
                    set(
                      'dmKinds',
                      DM_KINDS.filter((k) => (k === kind ? on : data.dmKinds.includes(k)))
                    )
                  }
                />
              ))}
              {number('playersAt', 'Players for a busy server', 1, 100)}
              {number('dmCooldownMinutes', 'Minutes between two DMs of a kind', 5, 1440)}
              {text('dmText', 'Text of the DM', true)}
              <p className="text-xs text-muted sm:col-span-2">
                {tx('These are filled in:')} <span dir="ltr">{'{what} {detail} {channel}'}</span>
              </p>
            </Card.Content>
          </Card>
        </div>
      )}
      <UnsavedChangesBar dirty={dirty} saving={saving} onSave={save} onDiscard={reset} />
    </AppShell>
  );
}
