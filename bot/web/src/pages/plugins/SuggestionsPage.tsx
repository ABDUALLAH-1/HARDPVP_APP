import { Card } from '@heroui/react';
import { SUGGESTION_STATUSES, type SuggestionStatus, type SuggestionsConfig } from '@rockhard/shared';
import { SwitchField } from '../../components/common/fields.js';
import { PluginHeader } from '../../components/common/PluginHeader.js';
import { AppShell } from '../../components/layout/AppShell.js';
import { UnsavedChangesBar } from '../../components/layout/UnsavedChangesBar.js';
import { tx, type UiText } from '../../i18n/tx.js';
import { ChannelField, NumberField, RolesField, TextField } from './formFields.js';
import { useSectionConfig } from './useSectionConfig.js';

const STATUS: Record<SuggestionStatus, UiText> = {
  approved: 'Name of "Approved"',
  planned: 'Name of "Planned"',
  denied: 'Name of "Denied"',
  done: 'Name of "Done"',
};

export function SuggestionsPage() {
  const { data, setData, loading, saving, dirty, save, reset, showOriginal } =
    useSectionConfig<SuggestionsConfig>('suggestions');
  const set = <K extends keyof SuggestionsConfig>(key: K, value: SuggestionsConfig[K]) =>
    setData({ ...data!, [key]: value });

  const text = (
    key: 'title' | 'text' | 'buttonLabel' | 'color' | 'upEmoji' | 'downEmoji',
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
      <PluginHeader pluginId="suggestions" onShowOriginal={showOriginal} />
      {loading || !data ? (
        <p className="py-10 text-center text-sm text-muted">{tx('Loading...')}</p>
      ) : (
        <div className="space-y-6 pb-20">
          <Card className="overflow-visible">
            <Card.Content className="grid gap-4 sm:grid-cols-2">
              <ChannelField label={tx('Channel')} value={data.channelId} onChange={(v) => set('channelId', v)} />
              <NumberField
                id="cooldownMinutes"
                label={tx('Minutes between two suggestions of a member')}
                min={0}
                max={10_080}
                value={data.cooldownMinutes}
                onChange={(v) => set('cooldownMinutes', v)}
              />
              <RolesField
                label={tx('Who may suggest (empty means everyone)')}
                value={data.allowedRoles}
                onChange={(v) => set('allowedRoles', v)}
              />
              <RolesField
                label={tx('Who decides, besides Administrators')}
                value={data.staffRoles}
                onChange={(v) => set('staffRoles', v)}
              />
              <SwitchField
                label={tx('Open a thread for each suggestion')}
                value={data.threads}
                onChange={(v) => set('threads', v)}
              />
              <SwitchField
                label={tx('Tell the author about the decision by DM')}
                value={data.tellAuthor}
                onChange={(v) => set('tellAuthor', v)}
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
              {text('buttonLabel', 'Suggest button')}
              {text('color', 'Color', false, 'ltr')}
              {text('upEmoji', 'Emoji for yes', false, 'ltr')}
              {text('downEmoji', 'Emoji for no', false, 'ltr')}
              {SUGGESTION_STATUSES.map((status) => (
                <TextField
                  key={status}
                  id={status}
                  label={tx(STATUS[status])}
                  value={data.statusNames[status] ?? ''}
                  onChange={(value) => set('statusNames', { ...data.statusNames, [status]: value })}
                />
              ))}
            </Card.Content>
          </Card>
        </div>
      )}
      <UnsavedChangesBar dirty={dirty} saving={saving} onSave={save} onDiscard={reset} />
    </AppShell>
  );
}
