import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { GameSummary } from '../game/types/game.types';
import { AudioService } from '../services/AudioService';
import { HapticsService } from '../services/HapticsService';
import {
  DEFAULT_DATA,
  StorageService,
  applyGameResult,
  type PersistedData,
  type Settings,
} from '../services/StorageService';

interface AppDataContextValue {
  data: PersistedData;
  loaded: boolean;
  /** Records a finished (or abandoned) round. Returns true on a new best score. */
  recordGame: (summary: GameSummary) => boolean;
  updateSettings: (patch: Partial<Settings>) => void;
  setTutorialDone: (done: boolean) => void;
  resetStats: () => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

/** Global app data: statistics, settings and tutorial flag, persisted locally. */
export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<PersistedData>(DEFAULT_DATA);
  const [loaded, setLoaded] = useState(false);
  const dataRef = useRef(data);

  useEffect(() => {
    let alive = true;
    StorageService.load().then((d) => {
      if (!alive) return;
      dataRef.current = d;
      setData(d);
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    AudioService.setEnabled(data.settings.soundEnabled);
    HapticsService.setEnabled(data.settings.hapticsEnabled);
  }, [data.settings.soundEnabled, data.settings.hapticsEnabled]);

  /** Commit: update state + persist (only on relevant changes, never per frame). */
  const commit = useCallback((next: PersistedData) => {
    dataRef.current = next;
    setData(next);
    StorageService.save(next);
  }, []);

  const recordGame = useCallback(
    (summary: GameSummary) => {
      const { data: next, isNewBest } = applyGameResult(dataRef.current, summary);
      commit(next);
      return isNewBest;
    },
    [commit],
  );

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => {
      const cur = dataRef.current;
      commit({ ...cur, settings: { ...cur.settings, ...patch } });
    },
    [commit],
  );

  const setTutorialDone = useCallback(
    (done: boolean) => {
      commit({ ...dataRef.current, tutorialDone: done });
    },
    [commit],
  );

  const resetStats = useCallback(() => {
    commit({ ...dataRef.current, stats: { ...DEFAULT_DATA.stats } });
  }, [commit]);

  const value = useMemo(
    () => ({ data, loaded, recordGame, updateSettings, setTutorialDone, resetStats }),
    [data, loaded, recordGame, updateSettings, setTutorialDone, resetStats],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
}
