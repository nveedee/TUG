import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_DATA,
  STORAGE_KEY,
  StorageService,
  applyGameResult,
  mergeWithDefaults,
} from '../src/services/StorageService';
import type { GameSummary } from '../src/game/types/game.types';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const summary = (score: number, extra: Partial<GameSummary> = {}): GameSummary => ({
  score,
  combinations: 4,
  largestGroup: 5,
  moves: 12,
  bestMultiplier: 3,
  nodesCleared: 14,
  reason: 'capacity',
  ...extra,
});

describe('StorageService', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('returns defaults on first launch', async () => {
    expect(await StorageService.load()).toEqual(DEFAULT_DATA);
  });

  it('persists and reloads data (survives an app restart)', async () => {
    const { data } = applyGameResult(DEFAULT_DATA, summary(420));
    const withSettings = { ...data, settings: { soundEnabled: false, hapticsEnabled: true }, tutorialDone: true };
    await StorageService.save(withSettings);
    const loaded = await StorageService.load();
    expect(loaded.stats.highScore).toBe(420);
    expect(loaded.stats.gamesPlayed).toBe(1);
    expect(loaded.settings.soundEnabled).toBe(false);
    expect(loaded.tutorialDone).toBe(true);
  });

  it('reports failed saves without throwing', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(StorageService.save(DEFAULT_DATA)).resolves.toBe(false);
    setItem.mockRestore();
  });

  it('survives corrupt data', async () => {
    await AsyncStorage.setItem(STORAGE_KEY, '{not json');
    expect(await StorageService.load()).toEqual(DEFAULT_DATA);
    expect(mergeWithDefaults({ stats: { highScore: -5, gamesPlayed: 'x' } })).toEqual(DEFAULT_DATA);
  });

  it('migrates old v2 data: keeps score/settings, drops removed fields', () => {
    const old = {
      version: 2,
      stats: { highScore: 1234, gamesPlayed: 9, bestCombo: 4, highestLevel: 7, perfectMoves: 5 },
      settings: { soundEnabled: false, hapticsEnabled: true },
      tutorialDone: true,
      tugHintSeen: true,
      blockerHintSeen: true,
    };
    const migrated = mergeWithDefaults(old);
    expect(migrated.stats.highScore).toBe(1234);
    expect(migrated.stats.gamesPlayed).toBe(9);
    expect(migrated.stats.bestCombo).toBe(4);
    expect(migrated.settings.soundEnabled).toBe(false);
    expect(migrated.tutorialDone).toBe(true);
    expect(migrated.version).toBe(1);
    expect(migrated.stats).not.toHaveProperty('highestLevel');
    expect(migrated.stats).not.toHaveProperty('perfectMoves');
    expect(migrated).not.toHaveProperty('tugHintSeen');
    expect(migrated).not.toHaveProperty('blockerHintSeen');
  });

  it('updates the high score only when beaten', () => {
    const first = applyGameResult(DEFAULT_DATA, summary(300));
    expect(first.isNewBest).toBe(true);
    const second = applyGameResult(first.data, summary(200));
    expect(second.isNewBest).toBe(false);
    expect(second.data.stats.highScore).toBe(300);
    expect(second.data.stats.gamesPlayed).toBe(2);
    expect(second.data.stats.totalCombinations).toBe(8);
    expect(second.data.stats.bestCombo).toBe(3);
  });
});
