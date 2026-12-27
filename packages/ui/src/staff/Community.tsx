import { Clans } from './Clans.tsx';
import { Events } from './Events.tsx';
import { useStaff } from './host.ts';
import { t } from '../texts.ts';

export function Community() {
  const { can } = useStaff();
  return (
    <div className="stack" style={{ gap: '2.2rem' }}>
      {can('events') && <Events />}
      {can('clans') && (
        <section className="stack">
          <h2>{t('Clans')}</h2>
          <Clans />
        </section>
      )}
    </div>
  );
}
