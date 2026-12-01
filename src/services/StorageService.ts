import AsyncStorage from '@react-native-async-storage/async-storage';
import type { GameSummary } from '../game/types/game.types';

export const STORAGE_KEY = 'tug:data:v1';

export interface Stats {
  highScore: number;
  gamesPlayed: number;
  totalCombinations: number;
  bestCombo: number;
  largestGroup: number;
  totalNodesCleared: number;
  totalMoves: number;
  totalScore: number;
}

export interface Settings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
}

export interface PersistedData {
  version: 1;
  stats: Stats;
  settings: Settings;
  tutorialDone: boolean;
}

export const DEFAULT_DATA: PersistedData = {
  version: 1,
  stats: {
    highScore: 0,
    gamesPlayed: 0,
    totalCombinations: 0,
    bestCombo: 0,
    largestGroup: 0,
    totalNodesCleared: 0,
    totalMoves: 0,
    totalScore: 0,
  },
  settings: {
    soundEnabled: true,
    hapticsEnabled: true,
  },
  tutorialDone: false,
};

const MAX_STORED_VALUE = Number.MAX_SAFE_INTEGER;

function num(v: unknown, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return fallback;
  return Math.min(MAX_STORED_VALUE, Math.floor(v));
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

/** Validates unknown (possibly corrupt or older) data and fills in defaults. */
export function mergeWithDefaults(raw: unknown): PersistedData {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<string, unknown>>;
  const s = (r.stats && typeof r.stats === 'object' ? r.stats : {}) as Record<string, unknown>;
  const st = (r.settings && typeof r.settings === 'object' ? r.settings : {}) as Record<string, unknown>;
  const d = DEFAULT_DATA;
  return {
    version: 1,
    stats: {
      highScore: num(s.highScore, d.stats.highScore),
      gamesPlayed: num(s.gamesPlayed, d.stats.gamesPlayed),
      totalCombinations: num(s.totalCombinations, d.stats.totalCombinations),
      bestCombo: num(s.bestCombo, d.stats.bestCombo),
      largestGroup: num(s.largestGroup, d.stats.largestGroup),
      totalNodesCleared: num(s.totalNodesCleared, d.stats.totalNodesCleared),
      totalMoves: num(s.totalMoves, d.stats.totalMoves),
      totalScore: num(s.totalScore, d.stats.totalScore),
    },
    settings: {
      soundEnabled: bool(st.soundEnabled, d.settings.soundEnabled),
      hapticsEnabled: bool(st.hapticsEnabled, d.settings.hapticsEnabled),
    },
    tutorialDone: bool(r.tutorialDone, d.tutorialDone),
  };
}

/** Folds a finished round into the persistent statistics. */
export function applyGameResult(data: PersistedData, summary: GameSummary): { data: PersistedData; isNewBest: boolean } {
  const current = mergeWithDefaults(data);
  const s = current.stats;
  const score = num(summary.score, 0);
  const combinations = num(summary.combinations, 0);
  const largestGroup = num(summary.largestGroup, 0);
  const moves = num(summary.moves, 0);
  const bestMultiplier = num(summary.bestMultiplier, 0);
  const nodesCleared = num(summary.nodesCleared, 0);
  const add = (a: number, b: number): number => Math.min(MAX_STORED_VALUE, a + b);
  const isNewBest = score > s.highScore;
  return {
    isNewBest,
    data: {
      ...current,
      stats: {
        highScore: Math.max(s.highScore, score),
        gamesPlayed: add(s.gamesPlayed, 1),
        totalCombinations: add(s.totalCombinations, combinations),
        bestCombo: Math.max(s.bestCombo, bestMultiplier),
        largestGroup: Math.max(s.largestGroup, largestGroup),
        totalNodesCleared: add(s.totalNodesCleared, nodesCleared),
        totalMoves: add(s.totalMoves, moves),
        totalScore: add(s.totalScore, score),
      },
    },
  };
}

let saveQueue: Promise<void> = Promise.resolve();

export const StorageService = {
  async load(): Promise<PersistedData> {
    try {
      const json = await AsyncStorage.getItem(STORAGE_KEY);
      if (!json) return mergeWithDefaults(null);
      return mergeWithDefaults(JSON.parse(json));
    } catch {
      return mergeWithDefaults(null);
    }
  },

  async save(data: PersistedData): Promise<boolean> {
    const operation = saveQueue.then(async () => {
      try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(mergeWithDefaults(data)));
        return true;
      } catch {
        return false;
      }
    });
    saveQueue = operation.then(() => undefined, () => undefined);
    return operation;
  },
};
