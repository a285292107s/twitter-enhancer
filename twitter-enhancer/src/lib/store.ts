/**
 * 开关状态持久化。
 *
 * 写入：GM 存储与 localStorage **双写**——曾出现「GM_setValue 调用成功但刷新后读不回」
 * 的环境差异（脚本猫的 GM 行为与 Tampermonkey 不完全一致），单写 GM 会导致开关每次刷新失效。
 * 读取：GM 与 localStorage 都尝试，两边只要有一处写过即可恢复。
 * 兼容：localStorage 里旧版本写过 'on' / 'off' 格式的值，读取时一并识别。
 *
 * 值只有两种类型，各给一个**解析器**（`parseValue` 布尔 / `parseNumber` 数值），
 * 两条读取路径共用同一段「GM → localStorage」的兜底顺序：布尔开关的 key 与
 * 'on' / 'off' 取值都写在用户机器上，语义不能动；数值项是后加的（见 lib/range.ts）。
 * 两个解析器互不误读：'true' 解析不出数值、'120' 解析不出布尔，所以同一个 key 前缀下
 * 两种类型不会串。
 */
import { GM_getValue, GM_setValue } from '$';

const KEY_PREFIX = 'twitter-enhancer:';

function gmAvailable(): boolean {
  return typeof GM_getValue === 'function' && typeof GM_setValue === 'function';
}

/** 把任意存储值解析为布尔；解析不了返回 null */
function parseValue(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 'on') return true;
  if (value === 'false' || value === 'off') return false;
  return null;
}

/**
 * 把任意存储值解析为有限数值；解析不了返回 null。
 * 空串单独挡掉：`Number('')` 是 0，会让「没写过」被读成「速度 0」。
 */
function parseNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** 依次尝试 GM 与 localStorage，返回第一个解析得出来的值（都读不到返回 null） */
async function readSetting<T>(name: string, parse: (value: unknown) => T | null): Promise<T | null> {
  const key = KEY_PREFIX + name;
  if (gmAvailable()) {
    try {
      const parsed = parse(await GM_getValue(key, null));
      if (parsed !== null) return parsed;
    } catch {
      // 脚本管理器存储不可用时继续读 localStorage
    }
  }
  try {
    return parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

/** 写入一个设置值（GM 与 localStorage 双写，不提前 return） */
async function writeSetting(name: string, value: boolean | number): Promise<void> {
  const key = KEY_PREFIX + name;
  if (gmAvailable()) {
    try {
      await GM_setValue(key, value);
    } catch {
      // GM 写失败时 localStorage 仍可兜底
    }
  }
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // 隐私模式下忽略
  }
}

/** 读取布尔开关，未设置过返回 null */
export async function readFlag(name: string): Promise<boolean | null> {
  return readSetting(name, parseValue);
}

/** 写入布尔开关（GM 与 localStorage 双写，不提前 return） */
export async function writeFlag(name: string, value: boolean): Promise<void> {
  return writeSetting(name, value);
}

/** 读取数值设置项，未设置过 / 解析不出数值时返回 null */
export async function readNumber(name: string): Promise<number | null> {
  return readSetting(name, parseNumber);
}

/** 写入数值设置项（GM 与 localStorage 双写，不提前 return） */
export async function writeNumber(name: string, value: number): Promise<void> {
  return writeSetting(name, value);
}
