import { Card } from '@heroui/react';
import type { BroadcastConfig } from '@rockhard/shared';
import { PluginHeader } from '../../components/common/PluginHeader.js';
import { AppShell } from '../../components/layout/AppShell.js';
import { UnsavedChangesBar } from '../../components/layout/UnsavedChangesBar.js';
import { tx, type UiText } from '../../i18n/tx.js';
import { RolesField, TextField } from './formFields.js';
import { useSectionConfig } from './useSectionConfig.js';

export function BroadcastPage() {
  const { data, setData, loading, saving, dirty, save, reset, showOriginal } =
    useSectionConfig<BroadcastConfig>('broadcast');
  const set = <K extends keyof BroadcastConfig>(key: K, value: BroadcastConfig[K]) =>
    setData({ ...data!, [key]: value });

  const text = (
    key: 'title' | 'text' | 'buttonLabel' | 'color' | 'footer',
    label: UiText,
    long = false,
    dir?: 'ltr'
  ) => (
    <TextField
      id={key}
      label={tx(label)}
      long={long}
      dir={dir}
      value={data![key]}
      onChange={(value) => set(key, value)}
    />
  );

  return (
    <AppShell>
      <PluginHeader pluginId="broadcast" onShowOriginal={showOriginal} />
      {loading || !data ? (
        <p className="py-10 text-center text-sm text-muted">{tx('Loading...')}</p>
      ) : (
        <div className="space-y-6 pb-20">
          <Card className="overflow-visible">
            <Card.Header>
              <Card.Description>
                {tx(
                  'Staff write one with {command}. Members stop them under any of the DMs, or under the message that {button} posts.',
                  { command: '/broadcast', button: '/broadcast button' }
                )}
              </Card.Description>
            </Card.Header>
            <Card.Content>
              <RolesField
                label={tx('Who may send, besides Administrators')}
                value={data.staffRoles}
                onChange={(v) => set('staffRoles', v)}
              />
            </Card.Content>
          </Card>
          <Card>
            <Card.Header>
              <Card.Title>{tx('Texts')}</Card.Title>
              <Card.Description>{tx('An empty text uses the words RockHard Bot arrived with.')}</Card.Description>
            </Card.Header>
            <Card.Content className="grid gap-4 sm:grid-cols-2">
              {text('title', 'Title')}
              {text('text', 'Text', true)}
              {text('buttonLabel', 'Stop button')}
              {text('color', 'Color', false, 'ltr')}
              {text('footer', 'Line under every DM', true)}
            </Card.Content>
          </Card>
        </div>
      )}
      <UnsavedChangesBar dirty={dirty} saving={saving} onSave={save} onDiscard={reset} />
    </AppShell>
  );
}
