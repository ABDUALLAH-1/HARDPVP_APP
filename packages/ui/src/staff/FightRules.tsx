import type { FightRules } from '@hardpvp/shared';
import { useState } from 'react';
import { LongText, Toggle } from '../controls.tsx';
import { RulesText } from '../RulesText.tsx';
import { t } from '../texts.ts';
import { useStaff, useView } from './host.ts';
import { SaveBar } from './numbers.tsx';

/** What Players accept before their first Match. Only owners change it. */
export function FightRulesEditor() {
  const { act } = useStaff();
  const { data, reload } = useView<FightRules>('fightRules');
  const [draft, setDraft] = useState<Partial<Pick<FightRules, 'en' | 'ar'>>>({});
  const [important, setImportant] = useState(false);
  if (!data) return null;
  const { en, ar } = { ...data, ...draft };
  const undo = () => {
    setDraft({});
    setImportant(false);
  };
  return (
    <section className="stack">
      <h2>{t('Fight rules')}</h2>
      <p className="soft">{t('Everybody reads and accepts these before their first match. Start a line with # for a heading and with - for a point.')}</p>
      <div className="fields" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 22rem), 1fr))' }}>
        <div className="stack" dir="ltr">
          <LongText label={t('English text')} rows={12} maxLength={6000} value={en} onChange={(text) => setDraft((d) => ({ ...d, en: text }))} />
          <RulesText text={en} />
        </div>
        <div className="stack" dir="rtl">
          <LongText label={t('Arabic text')} rows={12} maxLength={6000} value={ar} onChange={(text) => setDraft((d) => ({ ...d, ar: text }))} />
          <RulesText text={ar} />
        </div>
      </div>
      {Object.keys(draft).length > 0 && (
        <>
          <Toggle
            label={t('Ask everybody to accept them again')}
            hint={t('For a change that matters. Leave it off when you only fix a word.')}
            on={important}
            onChange={setImportant}
          />
          <SaveBar
            label={t('Save fight rules')}
            onSave={() =>
              void act('saveFightRules', { en, ar, important }, t('Fight rules saved')).then((ok) => {
                if (!ok) return;
                reload();
                undo();
              })
            }
            onUndo={undo}
          />
        </>
      )}
    </section>
  );
}
