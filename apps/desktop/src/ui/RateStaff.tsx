import type { PlayerCard } from '@hardpvp/shared';
import { Ask, Choice, LongText, t } from '@hardpvp/ui';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { attempt } from '../state.ts';

/** Staff Feedback: what a Player thinks of somebody on the Staff Team. */
export function RateStaff({ player: { id, name }, onClose }: { player: Pick<PlayerCard, 'id' | 'name'>; onClose: () => void }) {
  const [stars, setStars] = useState('5');
  const [text, setText] = useState('');
  return (
    <Ask title={t('Rate {name}', { name })} button={t('Send')} onSend={() => attempt(api.post('/v1/feedback', { body: { playerId: id, stars: Number(stars), text } }), t('Thank you for your feedback'))} onClose={onClose}>
      <p className="soft">{t('How was this staff member? Staff see the rating without your name. Only those who manage the team can see who wrote it.')}</p>
      <Choice label={t('Stars')} value={stars} onChange={setStars} options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: '★'.repeat(n) }))} />
      <LongText label={t('Tell us more (optional)')} value={text} maxLength={300} rows={3} onChange={setText} />
    </Ask>
  );
}
