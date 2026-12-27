import { NUMBERS, defaultSettings, type NumberSetting, type Settings } from '@hardpvp/shared';
import { Action, Quiet } from '../bits.tsx';
import { NumberBox } from '../controls.tsx';
import { t } from '../texts.ts';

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
export function NumberGroup({ group: [title, numbers, note], value, onChange, fits = () => true }: {
  group: Group;
  value: Settings;
  onChange: (part: Partial<Settings>) => void;
  fits?: (...texts: string[]) => boolean;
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
          return <NumberBox key={key} label={t(label)} hint={hint && t(hint)} min={min} max={max} value={value[key]} onChange={(v) => onChange({ [key]: v })} />;
        })}
      </div>
    </section>
  );
}

export function SaveBar({ label, onSave, onUndo }: { label: string; onSave: () => void; onUndo: () => void }) {
  return (
    <div className="row savebar">
      <Action onClick={onSave}>{label}</Action>
      <Quiet onClick={onUndo}>{t('Undo changes')}</Quiet>
    </div>
  );
}
