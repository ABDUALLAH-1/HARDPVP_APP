import { Quiet } from '../bits.tsx';
import { LongText, TextBox } from '../controls.tsx';
import { t } from '../texts.ts';
import { useStaff } from './host.ts';

/** Why staff do something, with the reasons owners keep ready. */
export function Why({ value, onChange, hint, label, autoFocus = true }: { value: string; onChange: (value: string) => void; hint?: string; label?: string; autoFocus?: boolean }) {
  const { data } = useStaff();
  return (
    <div className="stack" style={{ gap: '.4rem' }}>
      <TextBox label={label ?? t('Reason')} hint={hint ?? t('The player sees this.')} value={value} maxLength={120} autoFocus={autoFocus} onChange={onChange} />
      {data.settings.readyReasons.length > 0 && (
        <span className="deeds-row">
          {data.settings.readyReasons.map((ready) => (
            <Quiet key={ready} aria-pressed={value === ready} onClick={() => onChange(ready)}>
              <bdi>{ready}</bdi>
            </Quiet>
          ))}
        </span>
      )}
    </div>
  );
}

export const linksIn = (text: string): string[] => text.split(/\s+/).filter(Boolean);
/** Up to five links to pictures or videos. */
export const linksFit = (text: string): boolean => linksIn(text).length <= 5 && linksIn(text).every((link) => link.startsWith('https://'));
export function Evidence({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <>
      <LongText label={t('Evidence (optional)')} hint={t('Up to five links to pictures or videos, one on each line. Only staff see them.')} rows={2} value={value} onChange={onChange} />
      {!linksFit(value) && <p className="alarm">{t('Up to five links, and each one starts with https://')}</p>}
    </>
  );
}

export function EvidenceLinks({ links = [] }: { links?: readonly string[] | undefined }) {
  const { host } = useStaff();
  if (links.length === 0) return null;
  return (
    <span className="deeds-row">
      {links.map((link, i) => (
        <button type="button" className="link" key={link} title={link} onClick={() => host.openLink(link)}>
          {t('Evidence {n}', { n: i + 1 })}
        </button>
      ))}
    </span>
  );
}
