import { Dialog, Empty, Person, Presence, Quiet, t } from '@hardpvp/ui';
import { live } from '../net/live.ts';
import { attempt, go, useApp } from '../state.ts';

/** The friends who are online, to ask into the Party or into a Private Match. */
export function InviteFriend({ into, opened, onClose, taken }: { into: 'party' | 'private'; opened: boolean; onClose: () => void; taken: string[] }) {
  const friends = useApp((s) => s.friends.friends);
  const around = friends.filter((f) => f.presence !== 'offline' && !taken.includes(f.id));
  return (
    <Dialog open={opened} onClose={onClose} title={t('Invite a friend')}>
      {around.length === 0 ? (
        <Empty title={t('None of your friends are online')}>
          <Quiet
            onClick={() => {
              onClose();
              go('friends');
            }}
          >
            {t('Find players')}
          </Quiet>
        </Empty>
      ) : (
        <div className="list">
          {around.map((f) => (
            <Person
              key={f.id}
              player={f}
              detail={<Presence state={f.presence} />}
              end={
                <Quiet
                  onClick={() => {
                    onClose();
                    void attempt(live.ask({ t: `${into}.invite`, playerId: f.id }), t('Invited {name}', { name: f.name }));
                  }}
                >
                  {t('Invite')}
                </Quiet>
              }
            />
          ))}
        </div>
      )}
    </Dialog>
  );
}
