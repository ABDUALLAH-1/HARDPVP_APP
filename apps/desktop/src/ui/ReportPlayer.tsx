import { REPORT_KINDS, type PlayerCard, type ReportKind } from '@hardpvp/shared';
import { Ask, Choice, LongText, REPORT_NAME, TextBox, t } from '@hardpvp/ui';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { attempt } from '../state.ts';

/** Tells the staff about somebody. With a match, they see its score and rounds next to the report. */
export function ReportPlayer({ players, matchId, picture = false, onClose }: {
  players: readonly Pick<PlayerCard, 'id' | 'name'>[];
  matchId: string | null;
  /** They show a Profile Banner of their own, which can be reported too. */
  picture?: boolean;
  onClose: () => void;
}) {
  const [playerId, setPlayerId] = useState<string | null>(players.length === 1 ? players[0]!.id : null);
  const [kind, setKind] = useState<ReportKind | null>(null);
  const [text, setText] = useState('');
  const [video, setVideo] = useState('');
  return (
    <Ask
      title={players.length === 1 ? t('Report {name}', { name: players[0]!.name }) : t('Report a player')}
      button={t('Send report')}
      ready={!!playerId && !!kind}
      onSend={() => attempt(api.post('/v1/reports', { body: { playerId: playerId!, matchId, kind: kind!, text, video: video.trim() || null } }), t('Report sent to the staff'))}
      onClose={onClose}
    >
      {players.length > 1 && (
        <Choice label={t('Player')} value={playerId} onChange={setPlayerId} options={players.map((p) => ({ value: p.id, label: p.name }))} />
      )}
      <Choice label={t('What happened?')} value={kind} onChange={setKind} options={REPORT_KINDS.filter((k) => picture || k !== 'banner').map((k) => ({ value: k, label: t(REPORT_NAME[k]) }))} />
      <LongText label={t('Tell the staff more (optional)')} value={text} maxLength={500} rows={3} onChange={setText} />
      <div className="stack" style={{ gap: '.3rem' }}>
        <TextBox name={t('Link to a video (optional)')} placeholder={t('Link to a video (optional)')} value={video} maxLength={300} onChange={setVideo} />
        <span className="faint">{t('YouTube, Medal, Streamable or Discord. A video helps the staff decide.')}</span>
      </div>
    </Ask>
  );
}
