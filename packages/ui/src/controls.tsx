import {
  Checkbox,
  CheckboxGroup,
  Description,
  Input,
  Label,
  ListBox,
  Modal,
  NumberField,
  Select,
  Slider,
  Switch,
  TextArea,
  TextField,
} from '@heroui/react';
import type { ComponentProps, CSSProperties, ReactNode } from 'react';
import { t } from './texts.ts';

/** What every control of the app takes: a label above it, or a name for screen readers when the label is elsewhere. */
interface Named {
  label?: string;
  hint?: string;
  name?: string;
  className?: string;
  style?: CSSProperties;
}

type InputProps = Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'name' | 'className' | 'style'>;

export function TextBox({ label, hint, name, className, style, value, onChange, icon, ...input }: Named & InputProps & { value: string; onChange: (value: string) => void; icon?: ReactNode }) {
  return (
    <TextField className={`field ${className ?? ''}`} style={style} value={value} onChange={onChange} aria-label={label ? undefined : name}>
      {label && <Label>{label}</Label>}
      {hint && <Description>{hint}</Description>}
      {icon ? (
        <span className="with-icon">
          {icon}
          <Input {...input} />
        </span>
      ) : (
        <Input {...input} />
      )}
    </TextField>
  );
}

export function LongText({ label, hint, name, className, style, value, onChange, maxLength, rows = 4 }: Named & { value: string; onChange: (value: string) => void; maxLength?: number; rows?: number }) {
  return (
    <TextField className={`field ${className ?? ''}`} style={style} value={value} onChange={onChange} aria-label={label ? undefined : name}>
      {label && <Label>{label}</Label>}
      {hint && <Description>{hint}</Description>}
      <TextArea rows={rows} maxLength={maxLength} />
    </TextField>
  );
}

export function NumberBox({ label, hint, name, className, style, value, onChange, min, max }: Named & { value: number; onChange: (value: number) => void; min?: number; max?: number }) {
  return (
    <NumberField
      className={`field ${className ?? ''}`}
      style={style}
      value={value}
      minValue={min}
      maxValue={max}
      formatOptions={{ useGrouping: false }}
      onChange={(next) => Number.isFinite(next) && onChange(next)}
      aria-label={label ? undefined : name}
    >
      {label && <Label>{label}</Label>}
      {hint && <Description>{hint}</Description>}
      <NumberField.Group>
        <NumberField.DecrementButton />
        <NumberField.Input />
        <NumberField.IncrementButton />
      </NumberField.Group>
    </NumberField>
  );
}

export function Choice<T extends string>({
  label,
  hint,
  name,
  className,
  style,
  value,
  onChange,
  options,
  placeholder = t('Pick one'),
}: Named & { value: T | null; onChange: (value: T) => void; options: readonly { value: T; label: string }[]; placeholder?: string }) {
  return (
    <Select
      className={`field ${className ?? ''}`}
      style={style}
      placeholder={placeholder}
      value={value}
      onChange={(next) => next !== null && onChange(String(next) as T)}
      aria-label={label ? undefined : name}
    >
      {label && <Label>{label}</Label>}
      {hint && <Description>{hint}</Description>}
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {options.map((option) => (
            <ListBox.Item key={option.value} id={option.value} textValue={option.label}>
              {option.label}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}

export function Toggle({ label, hint, name, on, onChange }: Named & { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Switch isSelected={on} onChange={onChange} aria-label={label ? undefined : name}>
      <Switch.Content>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        {label}
      </Switch.Content>
      {hint && <Description>{hint}</Description>}
    </Switch>
  );
}

export function CheckList<T extends string>({ label, value, onChange, options }: { label: string; value: readonly T[]; onChange: (value: T[]) => void; options: readonly T[] }) {
  return (
    <CheckboxGroup className="field" value={[...value]} onChange={(next) => onChange(next as T[])}>
      <Label>{label}</Label>
      <div className="row wrap" style={{ gap: '1.4rem', minHeight: '2.35rem' }}>
        {options.map((option) => (
          <Checkbox key={option} value={option}>
            <Checkbox.Content>
              <Checkbox.Control>
                <Checkbox.Indicator />
              </Checkbox.Control>
              {option}
            </Checkbox.Content>
          </Checkbox>
        ))}
      </div>
    </CheckboxGroup>
  );
}

/** The value is written next to the bar, so it can be read before touching it. */
export function Slide({
  name,
  value,
  text,
  onChange,
  onDone,
  min,
  max,
  step,
}: { name: string; value: number; text: (value: number) => string; onChange: (value: number) => void; onDone?: () => void; min: number; max: number; step: number }) {
  return (
    <span className="slide">
      <span className="num soft">{text(value)}</span>
      <Slider value={value} minValue={min} maxValue={max} step={step} onChange={(next) => onChange(next as number)} onChangeEnd={onDone} aria-label={name}>
        <Slider.Track>
          <Slider.Fill />
          <Slider.Thumb />
        </Slider.Track>
      </Slider>
    </span>
  );
}

export function Dialog({ open = true, title, onClose, children }: { open?: boolean; title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal.Backdrop isOpen={open} onOpenChange={(next) => !next && onClose()} isDismissable className="hp">
      <Modal.Container placement="center">
        <Modal.Dialog>
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>{title}</Modal.Heading>
          </Modal.Header>
          <Modal.Body>{children}</Modal.Body>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
