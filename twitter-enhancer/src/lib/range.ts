import { notifySettingsChanged, registerSetting } from './settings';
import { readNumber, writeNumber } from './store';

export interface RangeSpec {
  id: string;
  group: string;
  label: string;
  description: string;
  shortcut?: string;
  default: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  apply: (value: number) => void;
}

export interface Range {
  readonly id: string;
  get(): number;
  set(value: number): void;
}

export function createRange(spec: RangeSpec): Range {
  const clamp = (value: number): number => Math.min(spec.max, Math.max(spec.min, value));
  let value = clamp(spec.default);
  let touched = false;

  const set = (next: number): void => {
    const clamped = clamp(next);
    if (clamped === value) return;
    touched = true;
    value = clamped;
    spec.apply(clamped);
    void writeNumber(spec.id, clamped);
    notifySettingsChanged();
  };

  spec.apply(value);
  registerSetting({
    kind: 'range',
    id: spec.id,
    group: spec.group,
    label: spec.label,
    description: spec.description,
    shortcut: spec.shortcut,
    min: spec.min,
    max: spec.max,
    step: spec.step,
    getValue: () => value,
    setValue: set,
    format: spec.format,
  });

  void readNumber(spec.id).then((stored) => {
    if (touched || stored === null) return;
    const clamped = clamp(stored);
    if (clamped === value) return;
    value = clamped;
    spec.apply(clamped);
    notifySettingsChanged();
  });

  return {
    id: spec.id,
    get: () => value,
    set,
  };
}
