import React, { useId } from 'react';
import { Label, Switch } from '@heroui/react';

const SELECT_CLASS = 'w-full rounded-xl border border-transparent bg-default px-3 py-2 text-sm';

function Hint({ children }: { children?: React.ReactNode }) {
  return children ? <p className="mt-1 text-xs text-muted">{children}</p> : null;
}

export function SwitchField(props: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div>
      <Switch isSelected={props.value} onChange={props.onChange}>
        <Switch.Content>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
          {props.label}
        </Switch.Content>
      </Switch>
      <Hint>{props.hint}</Hint>
    </div>
  );
}

export function SelectField<T extends string>(props: {
  label: string;
  hint?: string;
  value: T;
  onChange: (next: T) => void;
  options: ReadonlyArray<readonly [value: T, label: string]>;
}) {
  const id = useId();
  return (
    <div>
      <Label htmlFor={id}>{props.label}</Label>
      <select
        id={id}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value as T)}
        className={SELECT_CLASS}
      >
        {props.options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <Hint>{props.hint}</Hint>
    </div>
  );
}
