import { notifySettingsChanged, registerSetting } from './settings';
import { readFlag, writeFlag } from './store';

export interface ToggleSpec {
  id: string;
  group: string;
  label: string;
  description: string;
  shortcut?: string;
  default: boolean;
  apply: (value: boolean) => void;
  flag?: string;
}

export interface Toggle {
  readonly id: string;
  isEnabled(): boolean;
  set(value: boolean): void;
  toggle(): void;
}

export function createToggle(spec: ToggleSpec): Toggle {
  const key = spec.flag ?? spec.id;
  let value = spec.default;
  let touched = false;

  const set = (next: boolean): void => {
    if (next === value) return;
    touched = true;
    value = next;
    spec.apply(next);
    void writeFlag(key, next);
    notifySettingsChanged();
  };

  spec.apply(value);
  registerSetting({
    kind: 'toggle',
    id: spec.id,
    group: spec.group,
    label: spec.label,
    description: spec.description,
    shortcut: spec.shortcut,
    isEnabled: () => value,
    toggle: () => set(!value),
  });

  void readFlag(key).then((stored) => {
    if (touched || stored === null || stored === value) return;
    value = stored;
    spec.apply(stored);
    notifySettingsChanged();
  });

  return {
    id: spec.id,
    isEnabled: () => value,
    set,
    toggle: () => set(!value),
  };
}
