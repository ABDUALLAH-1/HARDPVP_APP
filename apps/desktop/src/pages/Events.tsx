import type { EventsPage } from '@hardpvp/shared';
import { api } from '../net/api.ts';
import { Empty, Quiet } from '../ui/bits.tsx';
import { useLoad } from '../ui/useLoad.ts';

const when = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

export function Events() {
  const { data, error, reload } = useLoad('events', () => api.get<EventsPage>('/v1/events'), 60_000);
  return (
    <div className="page">
      <h1>Events</h1>
      <div className="scroll">
        {error && !data && (
          <Empty title="Events did not load">
            <span>{error}</span>
            <Quiet onClick={reload}>Try again</Quiet>
          </Empty>
        )}
        {data?.events.length === 0 && (
          <Empty title="Nothing planned right now">
            <span>Tournaments and special nights will be announced here and on Discord.</span>
          </Empty>
        )}
        <div className="list">
          {data?.events.map((e) => (
            <article key={e.id} className="row" style={{ padding: '1.1rem .4rem', gap: '1.6rem', alignItems: 'start' }}>
              <span className="score" style={{ fontSize: '1.9rem', width: '5rem' }}>
                {e.mode}
              </span>
              <div>
                <h2>{e.title}</h2>
                <p className="brand-text" style={{ fontWeight: 650 }}>
                  {when.format(e.startsAt)}
                </p>
                <p className="soft" style={{ maxWidth: '60ch', userSelect: 'text' }}>
                  {e.description}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
