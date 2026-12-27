import { NUMBERS, defaultSettings, type NumberSetting, type SettingChanges, type Settings } from '@hardpvp/shared';
import { Action, Quiet, ago } from '../bits.tsx';
import { NumberBox } from '../controls.tsx';
import { listText, t } from '../texts.ts';

export type NumberKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];
/** Numbers that are no whole ones, or have no entry in `NUMBERS`. */
const LIMITS: Partial<Record<NumberKey, [number, number]>> = {
  voiceEnterDistance: [10, 2000],
  voiceLeaveDistance: [10, 4000],
  voiceFullDistance: [1, 1000],
  settleSeconds: [0, 10],
  positionLagMs: [1000, 30_000],
  mapSize: [100, 100_000],
};
const limitsOf = (key: NumberKey): [number, number] => {
  const [, min, max] = NUMBERS[key as NumberSetting] ?? [0, 0, 0];
  return LIMITS[key] ?? [min, max];
};
export type Group = [title: string, numbers: [NumberKey, string, string][], note?: string];
const normal = defaultSettings();

/** Settings that are numbers, under one title. `fits` leaves out what somebody is not looking for. */
export function NumberGroup({ group: [title, numbers, note], value, onChange, fits = () => true, changes = {} }: {
  group: Group;
  value: Settings;
  onChange: (part: Partial<Settings>) => void;
  fits?: (...texts: string[]) => boolean;
  changes?: SettingChanges;
}) {
  const shown = numbers.filter(([, label]) => fits(t(title), t(label)));
  if (shown.length === 0) return null;
  const changed = numbers.filter(([key]) => value[key] !== normal[key]);
  return (
    <section className="stack">
      <div className="row between wrap">
        <h2>{t(title)}</h2>
        {changed.length > 0 && (
          <Quiet onClick={() => onChange(Object.fromEntries(changed.map(([key]) => [key, normal[key]])))}>{t('Back to the normal values')}</Quiet>
        )}
      </div>
      {note && <p className="soft">{t(note)}</p>}
      <div className="fields">
        {shown.map(([key, label, hint]) => {
          const [min, max] = limitsOf(key);
          const last = changes[key];
          return (
            <div className="stack" key={key} style={{ gap: '.3rem', alignContent: 'start' }}>
              <NumberBox label={t(label)} hint={hint && t(hint)} min={min} max={max} value={value[key]} onChange={(v) => onChange({ [key]: v })} />
              {value[key] !== normal[key] && (
                <span className="faint" style={{ fontSize: '.88rem' }}>
                  <button type="button" className="link" onClick={() => onChange({ [key]: normal[key] })}>
                    {t('Back to {value}', { value: normal[key] })}
                  </button>{' '}
                  {last && t('Changed by {name}, {when}', { name: last.by, when: ago(last.at) })}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** What a draft changes, in words: the name of each number with its old and its new value. */
export function changesIn(groups: Group[], before: Settings, draft: Partial<Settings>): string[] {
  const names = new Map<string, string>(groups.flatMap(([, numbers]) => numbers.map(([key, label]) => [key, t(label)] as const)));
  return Object.entries(draft).flatMap(([key, after]) => {
    const name = names.get(key);
    return name ? [t('{name}: {before} to {after}', { name, before: String(before[key as keyof Settings]), after: String(after) })] : [];
  });
}

export function SaveBar({ label, changes = [], onSave, onUndo }: { label: string; changes?: string[]; onSave: () => void; onUndo: () => void }) {
  return (
    <div className="row wrap savebar">
      <Action onClick={onSave}>{label}</Action>
      <Quiet onClick={onUndo}>{t('Undo changes')}</Quiet>
      {changes.length > 0 && <span className="soft grow num">{listText(changes)}</span>}
    </div>
  );
}
