import { GM_getValue, GM_setValue } from '$';

const KEY_PREFIX = 'twitter-enhancer:';

function gmAvailable(): boolean {
  return typeof GM_getValue === 'function' && typeof GM_setValue === 'function';
}

function parseValue(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 'on') return true;
  if (value === 'false' || value === 'off') return false;
  return null;
}

function parseNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

async function readSetting<T>(name: string, parse: (value: unknown) => T | null): Promise<T | null> {
  const key = KEY_PREFIX + name;
  if (gmAvailable()) {
    try {
      const parsed = parse(await GM_getValue(key, null));
      if (parsed !== null) return parsed;
    } catch {
    }
  }
  try {
    return parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

async function writeSetting(name: string, value: boolean | number): Promise<void> {
  const key = KEY_PREFIX + name;
  if (gmAvailable()) {
    try {
      await GM_setValue(key, value);
    } catch {
    }
  }
  try {
    localStorage.setItem(key, String(value));
  } catch {
  }
}

export async function readFlag(name: string): Promise<boolean | null> {
  return readSetting(name, parseValue);
}

export async function writeFlag(name: string, value: boolean): Promise<void> {
  return writeSetting(name, value);
}

export async function readNumber(name: string): Promise<number | null> {
  return readSetting(name, parseNumber);
}

export async function writeNumber(name: string, value: number): Promise<void> {
  return writeSetting(name, value);
}
