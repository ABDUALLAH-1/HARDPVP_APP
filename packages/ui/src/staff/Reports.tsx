import type { Appeal, Report } from '@hardpvp/shared';
import { useState } from 'react';
import { Empty, Quiet, Tabs, ago } from '../bits.tsx';
import { REPORT_NAME } from '../reports.ts';
import { dateText, facts, listText, mark, t } from '../texts.ts';
import { Answer } from './dialogs.tsx';
import { useStaff, useView } from './host.ts';
import { PlayerButton, modeText } from './Live.tsx';

const SOURCE: Record<Report['source'], string> = {
  app: mark('From the app'),
  game: mark('From the game'),
  watch: mark('Noticed by HARDPVP'),
};

export function Reports() {
  const { data, can } = useStaff();
  const [tab, setTab] = useState<'reports' | 'appeals' | 'closed' | 'closedAppeals'>('reports');
  const options: (readonly [typeof tab, string, number?])[] = [
    ['reports', t('Reports'), data.open.reports],
    ...(can('appeals') ? ([['appeals', t('Appeals'), data.open.appeals]] as const) : []),
    ['closed', t('Closed reports')],
    ...(can('appeals') ? ([['closedAppeals', t('Closed appeals')]] as const) : []),
  ];
  return (
    <div className="stack">
      <Tabs label={t('Reports and appeals')} value={tab} options={options} onChange={setTab} />
      {tab === 'reports' || tab === 'closed' ? <ReportList key={tab} open={tab === 'reports'} /> : <AppealList key={tab} open={tab === 'appeals'} />}
    </div>
  );
}

function ReportList({ open }: { open: boolean }) {
  const { openFile } = useStaff();
  const { data, error, reload } = useView<{ reports: Report[] }>('reports', { open: String(open) }, 5_000);
  if (error && !data) return <p className="alarm">{error}</p>;
  if (data?.reports.length === 0) return <Empty title={open ? t('No report is waiting') : t('No report has been closed yet')} />;
  return (
    <div className="list">
      {data?.reports.map((r) => (
        <ReportRow key={r.id} report={r} reload={reload} onOpen={openFile} />
      ))}
    </div>
  );
}

export function ReportRow({ report: r, reload, onOpen }: { report: Report; reload: () => void; onOpen: (id: string) => void }) {
  const { can, act, host } = useStaff();
  const [closing, setClosing] = useState<'acted' | 'nothing' | null>(null);
  return (
    <div className="entry">
      <div className="grow stack" style={{ gap: '.3rem' }}>
        <span className="row wrap" style={{ gap: '.2rem .6rem' }}>
          {r.about.map((who) => (
            <PlayerButton key={who.id} id={who.id} name={who.name} onOpen={onOpen} />
          ))}
          <strong>{t(REPORT_NAME[r.kind])}</strong>
        </span>
        {r.text && <p style={{ whiteSpace: 'pre-wrap', userSelect: 'text' }}><bdi>{r.text}</bdi></p>}
        {r.banner && <img src={r.banner} alt={t('Their profile banner picture')} style={{ maxWidth: '100%', maxHeight: '11rem', justifySelf: 'start' }} />}
        {r.match && <ReportedMatch match={r.match} />}
        {r.video && (
          <Quiet style={{ justifySelf: 'start' }} onClick={() => host.openLink(r.video!)}>
            {t('Watch the video')} <bdi className="faint">{new URL(r.video).hostname}</bdi>
          </Quiet>
        )}
        <p className="faint">
          {facts(t(SOURCE[r.source]), r.from?.name, ago(r.at))}
        </p>
        {r.closed && (
          <p className="soft">
            {r.closed.outcome === 'acted' ? t('{name} acted on it', { name: r.closed.by.name }) : t('{name} found nothing to do', { name: r.closed.by.name })}
            {r.closed.answer && <>: <bdi>{r.closed.answer}</bdi></>}
          </p>
        )}
      </div>
      {!r.closed && can('closeReport') && (
        <span className="deeds-row">
          <Quiet onClick={() => setClosing('acted')}>{t('I acted on it')}</Quiet>
          <Quiet onClick={() => setClosing('nothing')}>{t('Nothing to do')}</Quiet>
        </span>
      )}
      {closing && (
        <Answer
          title={closing === 'acted' ? t('Close as acted on') : t('Close without action')}
          button={t('Close report')}
          onSend={(answer) => act('closeReport', { id: r.id, outcome: closing, answer }, t('Report closed'))}
          onClose={() => {
            setClosing(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

function ReportedMatch({ match: m }: { match: NonNullable<Report['match']> }) {
  const side = (team: 0 | 1) => listText(m.players.filter((p) => p.team === team).map((p) => `${p.name} ${p.kills}/${p.deaths}`));
  return (
    <p className="soft num">
      <bdi>
        {m.score[0]}:{m.score[1]}
      </bdi>{' '}
      {facts(modeText(m), m.arenaName, dateText(m.endedAt))}
      <br />
      {t('{one} against {two}', { one: side(0), two: side(1) })}
    </p>
  );
}

function AppealList({ open }: { open: boolean }) {
  const { openFile } = useStaff();
  const { data, error, reload } = useView<{ appeals: Appeal[] }>('appeals', { open: String(open) }, 5_000);
  if (error && !data) return <p className="alarm">{error}</p>;
  if (data?.appeals.length === 0) return <Empty title={open ? t('No appeal is waiting') : t('No appeal has been closed yet')} />;
  return (
    <div className="list">
      {data?.appeals.map((a) => (
        <AppealRow key={a.id} appeal={a} reload={reload} onOpen={openFile} />
      ))}
    </div>
  );
}

export function AppealRow({ appeal: a, reload, onOpen }: { appeal: Appeal; reload: () => void; onOpen: (id: string) => void }) {
  const { can, act } = useStaff();
  const [closing, setClosing] = useState<'accept' | 'refuse' | null>(null);
  const accepted = closing === 'accept';
  return (
    <div className="entry">
      <div className="grow stack" style={{ gap: '.3rem' }}>
        <span>
          <PlayerButton id={a.player.id} name={a.player.name} onOpen={onOpen} />
        </span>
        <p className="soft">
          {a.ban.until
            ? t('Banned until {date}: {reason}', { date: dateText(a.ban.until), reason: a.ban.reason })
            : t('Banned for good: {reason}', { reason: a.ban.reason })}
        </p>
        <p style={{ whiteSpace: 'pre-wrap', userSelect: 'text' }}><bdi>{a.text}</bdi></p>
        <p className="faint">{ago(a.at)}</p>
        {a.closed && (
          <p className="soft">
            {a.closed.accepted ? t('Accepted by {name}', { name: a.closed.by }) : t('Refused by {name}', { name: a.closed.by })}
            {a.closed.answer && <>: <bdi>{a.closed.answer}</bdi></>}
          </p>
        )}
      </div>
      {!a.closed && can('closeAppeal') && (
        <span className="deeds-row">
          <Quiet onClick={() => setClosing('accept')}>{t('Accept and lift the ban')}</Quiet>
          <Quiet danger onClick={() => setClosing('refuse')}>
            {t('Refuse')}
          </Quiet>
        </span>
      )}
      {closing && (
        <Answer
          title={accepted ? t('Accept the appeal of {name}', { name: a.player.name }) : t('Refuse the appeal of {name}', { name: a.player.name })}
          button={accepted ? t('Accept and lift the ban') : t('Refuse')}
          danger={!accepted}
          onSend={(answer) => act('closeAppeal', { id: a.id, accepted, answer }, accepted ? t('Appeal accepted') : t('Appeal refused'))}
          onClose={() => {
            setClosing(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
