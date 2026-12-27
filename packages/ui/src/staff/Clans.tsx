import type { ClanCard } from '@hardpvp/shared';
import { useState } from 'react';
import { Empty, Quiet } from '../bits.tsx';
import { count, facts, t } from '../texts.ts';
import { Ask } from '../ask.tsx';
import { useStaff, useView } from './host.ts';

export function Clans() {
  const { can, act } = useStaff();
  const { data, error, reload } = useView<{ clans: ClanCard[] }>('clans', undefined, 15_000);
  const [removing, setRemoving] = useState<ClanCard | null>(null);
  if (error && !data) return <p className="alarm">{error}</p>;
  if (data?.clans.length === 0) return <Empty title={t('No clans yet')}>{t('Players start them in the app.')}</Empty>;
  return (
    <>
      <div className="list">
        {data?.clans.map((clan) => (
          <div className="entry" key={clan.id} style={{ alignItems: 'center' }}>
            <span className="score">{clan.place}</span>
            <span className="grow">
              <strong>
                <bdi>
                  [{clan.tag}] {clan.name}
                </bdi>
              </strong>
              <span className="soft" style={{ display: 'block' }}>
                {facts(count(clan.members, '{n} member', '{n} members'), count(clan.points, '{n} point', '{n} points'), count(clan.wins, '{n} win', '{n} wins'))}
              </span>
            </span>
            {can('deleteClan') && (
              <Quiet danger onClick={() => setRemoving(clan)}>
                {t('Delete')}
              </Quiet>
            )}
          </div>
        ))}
      </div>
      {removing && (
        <Ask
          title={t('Delete {name}?', { name: removing.name })}
          button={t('Delete clan')}
          danger
          onSend={() => act('deleteClan', { id: removing.id }, t('Clan deleted'))}
          onClose={() => {
            setRemoving(null);
            reload();
          }}
        >
          <p className="soft">{t('Its members lose the tag and the clan loses its place. This cannot be undone.')}</p>
        </Ask>
      )}
    </>
  );
}
