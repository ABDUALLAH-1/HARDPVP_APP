import { Input, Label, TextArea } from '@heroui/react';
import { SingleChannelPicker } from '../../components/common/ChannelPicker.js';
import { MultiRolePicker, SingleRolePicker } from '../../components/common/RolePicker.js';

export function TextField(props: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  long?: boolean;
  placeholder?: string;
  dir?: 'ltr';
}) {
  const shared = {
    id: props.id,
    className: 'w-full',
    dir: props.dir ?? ('auto' as const),
    placeholder: props.placeholder,
    value: props.value,
    onChange: (e: { target: { value: string } }) => props.onChange(e.target.value),
  };
  return (
    <div>
      <Label htmlFor={props.id}>{props.label}</Label>
      {props.long ? <TextArea {...shared} rows={3} /> : <Input {...shared} />}
    </div>
  );
}

export function NumberField(props: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}) {
  return (
    <div>
      <Label htmlFor={props.id}>{props.label}</Label>
      <Input
        id={props.id}
        type="number"
        dir="ltr"
        className="w-full"
        min={props.min}
        max={props.max}
        value={String(props.value)}
        onChange={(e) => props.onChange(Math.round(Number(e.target.value)))}
      />
    </div>
  );
}

export function ChannelField(props: { label: string; value?: string; onChange: (next?: string) => void }) {
  return (
    <div>
      <Label>{props.label}</Label>
      <SingleChannelPicker value={props.value} onChange={props.onChange} />
    </div>
  );
}

export function RoleField(props: { label: string; value?: string; onChange: (next?: string) => void }) {
  return (
    <div>
      <Label>{props.label}</Label>
      <SingleRolePicker value={props.value} onChange={props.onChange} />
    </div>
  );
}

export function RolesField(props: { label: string; value: string[]; onChange: (next: string[]) => void }) {
  return (
    <div>
      <Label>{props.label}</Label>
      <MultiRolePicker values={props.value} onChange={props.onChange} />
    </div>
  );
}
