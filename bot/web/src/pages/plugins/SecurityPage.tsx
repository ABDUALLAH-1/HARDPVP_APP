import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Button, Card, Label, toast } from '@heroui/react';
import { Send } from 'lucide-react';
import type { SecurityConfig } from '@rockhard/shared';
import { SingleChannelPicker } from '../../components/common/ChannelPicker.js';
import { SwitchField } from '../../components/common/fields.js';
import { PluginHeader } from '../../components/common/PluginHeader.js';
import { MultiRolePicker } from '../../components/common/RolePicker.js';
import { Warning } from '../../components/common/Warning.js';
import { AppShell } from '../../components/layout/AppShell.js';
import { UnsavedChangesBar } from '../../components/layout/UnsavedChangesBar.js';
import { tx } from '../../i18n/tx.js';
import { apiFetch } from '../../lib/api.js';
import { useSectionConfig } from './useSectionConfig.js';

export function SecurityPage() {
  const { guildId } = useParams();
  const { data, setData, loading, saving, dirty, save, reset, showOriginal } =
    useSectionConfig<SecurityConfig>('security');
  const [canBan, setCanBan] = useState(true);

  useEffect(() => {
    apiFetch<{ canBan: boolean }>(`/api/v1/guilds/${guildId}/security`)
      .then((res) => setCanBan(res.canBan))
      .catch(() => null); // apiFetch already showed the reason
  }, [guildId]);

  const postNotice = () =>
    apiFetch(`/api/v1/guilds/${guildId}/security/honeypot-notice`, { method: 'POST' })
      .then(() => toast.success(tx('Posted the warning')))
      .catch(() => null);

  const setHoneypot = (patch: Partial<SecurityConfig['honeypot']>) =>
    data && setData({ ...data, honeypot: { ...data.honeypot, ...patch } });

  return (
    <AppShell>
      <PluginHeader pluginId="security" onShowOriginal={showOriginal} />
      {loading || !data ? (
        <p className="py-10 text-center text-sm text-muted">{tx('Loading Security...')}</p>
      ) : (
        <div className="space-y-6 pb-20">
          {!canBan && (
            <Warning>
              {tx(
                'RockHard Bot may not ban members, so it cannot remove anyone. Allow it in Discord under Server Settings, then Roles.'
              )}
            </Warning>
          )}

          <Card>
            <Card.Header className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <Card.Title>{tx('Honeypot Channel')}</Card.Title>
                <Card.Description>
                  {tx(
                    'A trap channel. Hacked accounts write in every channel they see, so whoever writes here is removed and their messages from the last day are deleted. Staff are safe.'
                  )}
                </Card.Description>
              </div>
              <Button
                size="sm"
                variant="outline"
                isDisabled={dirty || !data.honeypot.channelId}
                onPress={() => void postNotice()}
              >
                <Send className="h-3.5 w-3.5 me-1" /> {tx('Post a Warning There')}
              </Button>
            </Card.Header>
            <Card.Content className="grid gap-4 sm:grid-cols-2">
              <SwitchField
                label={tx('Use a Honeypot Channel')}
                hint={tx('Post the warning first, so real members know not to write there.')}
                value={data.honeypot.enabled}
                onChange={(enabled) => setHoneypot({ enabled })}
              />
              <div>
                <Label>{tx('Channel')}</Label>
                <SingleChannelPicker
                  value={data.honeypot.channelId}
                  onChange={(channelId) => setHoneypot({ channelId: channelId ?? null })}
                />
              </div>
            </Card.Content>
          </Card>

          <Card>
            <Card.Header>
              <Card.Title>{tx('Alerts')}</Card.Title>
            </Card.Header>
            <Card.Content className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>{tx('Security Log Channel')}</Label>
                <SingleChannelPicker
                  value={data.logChannelId}
                  onChange={(logChannelId) => setData({ ...data, logChannelId })}
                />
              </div>
              <div>
                <Label>{tx('Roles to Ping in an Emergency')}</Label>
                <MultiRolePicker values={data.alertRoles} onChange={(alertRoles) => setData({ ...data, alertRoles })} />
              </div>
            </Card.Content>
          </Card>
        </div>
      )}
      <UnsavedChangesBar dirty={dirty} saving={saving} onSave={save} onDiscard={reset} />
    </AppShell>
  );
}
