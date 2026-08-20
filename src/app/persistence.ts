export interface GameSettings {
  readonly masterVolume: number;
  readonly ambienceVolume: number;
  readonly effectsVolume: number;
  readonly muted: boolean;
  readonly reducedMotion: boolean;
  readonly highContrast: boolean;
  readonly colorAssistance: boolean;
  readonly screenShake: boolean;
  readonly snapGrid: boolean;
}

export interface LevelRecord {
  readonly stars: number;
  readonly bestMoves: number;
  readonly bestTime: number;
}

export interface SaveData {
  readonly version: 1;
  readonly unlocked: number;
  readonly onboardingSeen: boolean;
  readonly records: Readonly<Record<string, LevelRecord>>;
  readonly settings: GameSettings;
}

const STORAGE_KEY = 'photon-maze-save';

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.8,
  ambienceVolume: 0.35,
  effectsVolume: 0.72,
  muted: false,
  reducedMotion: false,
  highContrast: false,
  colorAssistance: false,
  screenShake: false,
  snapGrid: true,
};

export const DEFAULT_SAVE: SaveData = {
  version: 1,
  unlocked: 1,
  onboardingSeen: false,
  records: {},
  settings: DEFAULT_SETTINGS,
};

const finiteVolume = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;

export function migrateSave(value: unknown): SaveData {
  if (!value || typeof value !== 'object') return DEFAULT_SAVE;
  const raw = value as Record<string, unknown>;
  const settingsRaw =
    raw.settings && typeof raw.settings === 'object'
      ? (raw.settings as Record<string, unknown>)
      : {};
  const booleanSetting = (key: keyof GameSettings): boolean =>
    typeof settingsRaw[key] === 'boolean'
      ? (settingsRaw[key] as boolean)
      : (DEFAULT_SETTINGS[key] as boolean);
  const records: Record<string, LevelRecord> = {};
  if (raw.records && typeof raw.records === 'object') {
    for (const [id, recordValue] of Object.entries(raw.records as Record<string, unknown>)) {
      if (!recordValue || typeof recordValue !== 'object') continue;
      const record = recordValue as Record<string, unknown>;
      const stars = typeof record.stars === 'number' ? Math.round(record.stars) : 0;
      const bestMoves = typeof record.bestMoves === 'number' ? Math.round(record.bestMoves) : 0;
      const bestTime = typeof record.bestTime === 'number' ? Math.round(record.bestTime) : 0;
      if (stars >= 1 && stars <= 3 && bestMoves >= 0 && bestTime >= 0) {
        records[id] = { stars, bestMoves, bestTime };
      }
    }
  }
  return {
    version: 1,
    unlocked:
      typeof raw.unlocked === 'number' ? Math.max(1, Math.min(12, Math.round(raw.unlocked))) : 1,
    onboardingSeen: raw.onboardingSeen === true,
    records,
    settings: {
      masterVolume: finiteVolume(settingsRaw.masterVolume, DEFAULT_SETTINGS.masterVolume),
      ambienceVolume: finiteVolume(settingsRaw.ambienceVolume, DEFAULT_SETTINGS.ambienceVolume),
      effectsVolume: finiteVolume(settingsRaw.effectsVolume, DEFAULT_SETTINGS.effectsVolume),
      muted: booleanSetting('muted'),
      reducedMotion: booleanSetting('reducedMotion'),
      highContrast: booleanSetting('highContrast'),
      colorAssistance: booleanSetting('colorAssistance'),
      screenShake: booleanSetting('screenShake'),
      snapGrid: booleanSetting('snapGrid'),
    },
  };
}

export function loadSave(storage: Pick<Storage, 'getItem'> = localStorage): SaveData {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    return raw ? migrateSave(JSON.parse(raw) as unknown) : DEFAULT_SAVE;
  } catch {
    return DEFAULT_SAVE;
  }
}

export function storeSave(save: SaveData, storage: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Storage can be unavailable in private browsing; the in-memory session remains playable.
  }
}

export function clearSave(storage: Pick<Storage, 'removeItem'> = localStorage): void {
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // A blocked storage API should never block the game.
  }
}
