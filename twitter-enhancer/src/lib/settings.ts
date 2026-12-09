export interface SettingBase {
  id: string;
  group: string;
  label: string;
  description: string;
  shortcut?: string;
}

export interface ToggleSetting extends SettingBase {
  kind: 'toggle';
  isEnabled: () => boolean;
  toggle: () => void;
}

export interface RangeSetting extends SettingBase {
  kind: 'range';
  min: number;
  max: number;
  step: number;
  getValue: () => number;
  setValue: (value: number) => void;
  format: (value: number) => string;
}

export type SettingItem = ToggleSetting | RangeSetting;

const items: SettingItem[] = [];
const listeners = new Set<() => void>();

export function registerSetting(item: SettingItem): void {
  const index = items.findIndex((existing) => existing.id === item.id);
  if (index >= 0) items[index] = item;
  else items.push(item);
  notifySettingsChanged();
}

export function getSettings(): readonly SettingItem[] {
  return items;
}

export function onSettingsChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifySettingsChanged(): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch (error) {
      console.error('[twitter-enhancer] 设置面板刷新失败', error);
    }
  }
}
