/**
 * 数值型设置项 —— 「一条滑条」的完整生命周期，只在这里实现一次。
 *
 * 与 `lib/toggle.ts` 是同一条协议的数值版：默认值先 `apply` 一次（首帧就要正确）→
 * 立刻 `registerSetting()`（面板最后启用，读的就是这张注册表）→ 异步读到用户设置后
 * 不同再 `apply` 一次并广播。差别只有三处：
 *
 * 1. 存储走 `readNumber` / `writeNumber`（`lib/store.ts` 的数值解析器）；
 * 2. 面板登记的是 `kind: 'range'` 的 SettingItem（上下限 / 步进 / 读数文案一并交给它，
 *    面板不抄第二份区间）；
 * 3. 加一条**区间钳制**：滑条本身不会给出越界值，但存储里的旧值可能是别处写的、
 *    或将来配置收窄了区间 —— 越界值会让滑条显示与生效值不一致，所以在唯一的写入口钳住。
 *
 * 「用户已经手动改过就直接放弃 hydrate」这条竞态处理与 `createToggle` 完全同形，
 * 理由见该文件头（存储读取是异步的，用户可能先动手）。
 */
import { notifySettingsChanged, registerSetting } from './settings';
import { readNumber, writeNumber } from './store';

export interface RangeSpec {
  /** 稳定 id：同时是面板 DOM 的 `data-te-setting` 与存储 key */
  id: string;
  /** 分组小标题：同名分组在面板里合并成一段（顺序按首次出现） */
  group: string;
  label: string;
  description: string;
  /** 键盘快捷键提示（可选） */
  shortcut?: string;
  /** 默认值（通常来自 CONFIG）；首帧先按它生效 */
  default: number;
  min: number;
  max: number;
  step: number;
  /** 面板上的读数文案 */
  format: (value: number) => string;
  /**
   * 值变化时生效 —— 构造时的初始值也会走一次。
   * 功能在这里改行为 / 写 `html[data-te-*]`，不要在这里读面板。
   */
  apply: (value: number) => void;
}

export interface Range {
  readonly id: string;
  /** 当前值 */
  get(): number;
  /** 设为指定值（区间外会被钳进来）；与当前值相同时什么都不做 */
  set(value: number): void;
}

export function createRange(spec: RangeSpec): Range {
  const clamp = (value: number): number => Math.min(spec.max, Math.max(spec.min, value));
  let value = clamp(spec.default);
  /** 用户是否已经手动改过（异步 hydrate 的竞态处理，同 lib/toggle.ts） */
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

  // 首帧：默认值先生效一次，再把这一行登记进设置面板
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

  // 存储读取是异步的：读到用户设置后覆盖一次（用户已动手则放弃，见文件头）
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
