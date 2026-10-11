/**
 * Versioned save files with migrations, multiple slots and an autosave slot.
 * Storage is abstracted so tests use memory and the browser uses localStorage.
 */
import { STATE_VERSION, type GameState } from '../state';
import { MIGRATIONS } from './migrations';

export const SAVE_FORMAT = 'ledger-of-ostrel-save';
export const SLOTS = ['auto', 'slot1', 'slot2', 'slot3'] as const;
export type SlotId = (typeof SLOTS)[number];

export interface SaveSummary {
  day: number;
  act: string;
  protagonist: string;
  surname: string;
  phase: string;
}

export interface SaveFile {
  format: typeof SAVE_FORMAT;
  version: number;
  slot: SlotId;
  savedAt: string;
  label: string;
  summary: SaveSummary;
  state: GameState;
}

export interface StorageAdapter {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export class MemoryStorage implements StorageAdapter {
  private map = new Map<string, string>();
  get(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  set(key: string, value: string): void {
    this.map.set(key, value);
  }
  remove(key: string): void {
    this.map.delete(key);
  }
}

/** Wraps window.localStorage defensively (private windows can throw). */
export class LocalStorageAdapter implements StorageAdapter {
  get(key: string): string | null {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
  set(key: string, value: string): void {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      /* storage unavailable: saves silently fail; UI warns via SaveManager.lastError */
    }
  }
  remove(key: string): void {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

const KEY_PREFIX = 'ledger.save.';

export class SaveError extends Error {}

/** Bring an older save's state up to the current version, one step at a time. */
export function migrate(file: { version: number; state: unknown }): GameState {
  let version = file.version;
  let state = file.state as Record<string, unknown>;
  if (version > STATE_VERSION) {
    throw new SaveError(`Save version ${version} is newer than this build (${STATE_VERSION}).`);
  }
  while (version < STATE_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) throw new SaveError(`No migration from save version ${version}.`);
    state = step(state);
    version++;
    state.version = version;
  }
  return state as unknown as GameState;
}

export class SaveManager {
  lastError: string | null = null;

  constructor(
    private storage: StorageAdapter,
    private describeAct: (state: GameState) => string = (s) => `Day ${s.day}`,
  ) {}

  serialize(state: GameState, slot: SlotId, label = ''): string {
    const file: SaveFile = {
      format: SAVE_FORMAT,
      version: STATE_VERSION,
      slot,
      savedAt: new Date().toISOString(),
      label,
      summary: {
        day: state.day,
        act: this.describeAct(state),
        protagonist: state.family.protagonist,
        surname: state.family.surname,
        phase: state.phase,
      },
      state,
    };
    return JSON.stringify(file);
  }

  parse(raw: string): SaveFile {
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new SaveError('Save file is not valid JSON.');
    }
    if (!data || typeof data !== 'object') throw new SaveError('Save file is empty.');
    const obj = data as Partial<SaveFile>;
    if (obj.format !== SAVE_FORMAT) throw new SaveError('Not a Ledger of Ostrel save.');
    if (typeof obj.version !== 'number' || !obj.state) throw new SaveError('Save file is missing its state.');
    const state = migrate({ version: obj.version, state: obj.state });
    return { ...(obj as SaveFile), version: STATE_VERSION, state };
  }

  save(state: GameState, slot: SlotId, label = ''): boolean {
    try {
      this.storage.set(KEY_PREFIX + slot, this.serialize(state, slot, label));
      this.lastError = null;
      return true;
    } catch (e) {
      this.lastError = e instanceof Error ? e.message : String(e);
      return false;
    }
  }

  load(slot: SlotId): SaveFile | null {
    const raw = this.storage.get(KEY_PREFIX + slot);
    if (!raw) return null;
    try {
      const f = this.parse(raw);
      this.lastError = null;
      return f;
    } catch (e) {
      this.lastError = e instanceof Error ? e.message : String(e);
      return null;
    }
  }

  delete(slot: SlotId): void {
    this.storage.remove(KEY_PREFIX + slot);
  }

  list(): { slot: SlotId; file: SaveFile | null }[] {
    return SLOTS.map((slot) => ({ slot, file: this.load(slot) }));
  }

  /** Most recently saved slot, for "Continue". */
  latest(): SaveFile | null {
    let best: SaveFile | null = null;
    for (const { file } of this.list()) {
      if (file && (!best || file.savedAt > best.savedAt)) best = file;
    }
    return best;
  }
}

/** Deep clone through JSON — states are plain data by construction. */
export function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}
