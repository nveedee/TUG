import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ComboDisplay } from '../components/game/ComboDisplay';
import { NetworkView } from '../components/game/NetworkView';
import { NodeCounter } from '../components/game/NodeCounter';
import { ScoreDisplay } from '../components/game/ScoreDisplay';
import { POPUP_DURATION, ScorePopup, type PopupData } from '../components/game/ScorePopup';
import { TutorialOverlay } from '../components/game/TutorialOverlay';
import { GameOverModal } from '../components/ui/GameOverModal';
import { IconButton } from '../components/ui/IconButton';
import { PauseIcon } from '../components/ui/Icons';
import { PauseModal } from '../components/ui/PauseModal';
import { COLORS, NODE_COLORS } from '../constants/colors';
import { GAME_CONFIG } from '../constants/gameConfig';
import { GameController } from '../game/state/GameController';
import type { Bounds, GameSummary, WarningLevel } from '../game/types/game.types';
import { useAppData } from '../hooks/useAppData';
import { AudioService } from '../services/AudioService';
import { HapticsService } from '../services/HapticsService';

interface GameScreenProps {
  onExit: () => void;
}

interface OverState {
  summary: GameSummary;
  isNewBest: boolean;
  best: number;
}

const WARNING_TEXT: Record<1 | 2, string> = {
  1: 'Space is getting tight',
  2: 'Almost full — clear nodes!',
};

const GAME_OVER_DELAY = 900;

export function GameScreen({ onExit }: GameScreenProps) {
  const { data, recordGame, updateSettings, setTutorialDone } = useAppData();
  const insets = useSafeAreaInsets();

  const [gameKey, setGameKey] = useState(0);
  const [score, setScore] = useState(0);
  const [nodeCount, setNodeCount] = useState<number>(GAME_CONFIG.startNodes);
  const [warning, setWarning] = useState<WarningLevel>(0);
  const [combo, setCombo] = useState({ multiplier: 0, id: 0 });
  const [popups, setPopups] = useState<PopupData[]>([]);
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState<OverState | null>(null);
  const [tutorialStep, setTutorialStep] = useState(-1);
  const [banner, setBanner] = useState<{ text: string; level: 1 | 2; id: number } | null>(null);

  // Soft light pulse on the board edge in the group colour for 5+ groups.
  const bigPulse = useSharedValue(0);
  const [bigPulseColor, setBigPulseColor] = useState<string>(COLORS.aqua);

  const controllerRef = useRef<GameController | null>(null);
  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  const recordedRef = useRef(false);
  const popupId = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const lastWarning = useRef<WarningLevel>(0);

  const later = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(fn, ms);
    timers.current.push(t);
  }, []);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    },
    [],
  );

  // ------------------------------------------------------------ controller

  const createController = useCallback(
    (bounds: Bounds) => new GameController({ bounds, tutorial: !dataRef.current.tutorialDone }),
    [],
  );

  const onReady = useCallback(
    (c: GameController) => {
      controllerRef.current = c;
      recordedRef.current = false;
      lastWarning.current = 0;
      setScore(0);
      setNodeCount(c.nodeCount);
      setWarning(c.warningLevel);
      setCombo({ multiplier: 0, id: 0 });
      setPopups([]);
      setBanner(null);
      setTutorialStep(c.currentTutorialStep);

      c.events.onSound = (name) => AudioService.play(name);
      c.events.onHaptic = (kind) => HapticsService.trigger(kind);
      c.events.onScore = (e) => {
        setScore(e.total);
        const id = ++popupId.current;
        const prefix = e.size >= 6 ? 'PERFECT ' : e.size >= 5 ? 'GREAT ' : '';
        const text = e.multiplier > 1 ? `${prefix}+${e.points}  ×${e.multiplier}` : `${prefix}+${e.points}`;
        setPopups((p) => [...p.slice(-6), { id, x: e.x, y: e.y, text, color: NODE_COLORS[e.color] }]);
        later(() => setPopups((p) => p.filter((x) => x.id !== id)), POPUP_DURATION + 60);
        // Big group: a soft edge pulse in the group colour.
        if (e.size >= 5) {
          setBigPulseColor(NODE_COLORS[e.color]);
          bigPulse.value = withSequence(withTiming(1, { duration: 120 }), withTiming(0, { duration: 520 }));
        }
      };
      c.events.onCombo = (multiplier) => setCombo((prev) => ({ multiplier, id: prev.id + 1 }));
      c.events.onNodeCount = (count, level) => {
        setNodeCount(count);
        setWarning(level);
        if (level > lastWarning.current && level > 0) {
          const lvl = level as 1 | 2;
          setBanner((b) => ({ text: WARNING_TEXT[lvl], level: lvl, id: (b?.id ?? 0) + 1 }));
        }
        lastWarning.current = level;
      };
      c.events.onTutorialStep = (step) => {
        setTutorialStep(step);
        if (step === -1) setTutorialDone(true);
      };
      c.events.onGameOver = (summary) => {
        if (recordedRef.current) return;
        recordedRef.current = true;
        const prevBest = dataRef.current.stats.highScore;
        const isNewBest = recordGame(summary);
        later(() => setOver({ summary, isNewBest, best: Math.max(prevBest, summary.score) }), GAME_OVER_DELAY);
      };
    },
    [later, recordGame, setTutorialDone, bigPulse],
  );

  // Hide the warning banner after a moment.
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 2400);
    return () => clearTimeout(t);
  }, [banner]);

  // ---------------------------------------------------------------- pause

  const pause = useCallback(() => {
    const c = controllerRef.current;
    if (!c || c.isOver) return;
    c.setPaused(true);
    setPaused(true);
  }, []);

  const resume = useCallback(() => {
    controllerRef.current?.setPaused(false);
    setPaused(false);
  }, []);

  // Pause automatically when the app goes to the background; re-assert the
  // audio session when it returns (Android can drop it).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') pause();
      else AudioService.ensureAudioMode();
    });
    return () => sub.remove();
  }, [pause]);

  /** Counts a round that is left before game over. */
  const recordAbandoned = useCallback(() => {
    const c = controllerRef.current;
    if (!c || recordedRef.current || c.moves === 0) return;
    recordedRef.current = true;
    recordGame(c.summary('abandoned'));
  }, [recordGame]);

  // Guards against a double-tap on PLAY AGAIN / RESTART creating two rounds.
  const restartingRef = useRef(false);
  const restart = useCallback(() => {
    if (restartingRef.current) return;
    restartingRef.current = true;
    setTimeout(() => {
      restartingRef.current = false;
    }, 500);
    recordAbandoned();
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setOver(null);
    setPaused(false);
    setGameKey((k) => k + 1);
  }, [recordAbandoned]);

  const mainMenu = useCallback(() => {
    recordAbandoned();
    onExit();
  }, [onExit, recordAbandoned]);

  const completeTutorial = useCallback(() => {
    AudioService.play('click');
    controllerRef.current?.completeTutorial();
  }, []);

  // ----------------------------------------------------------- board border

  const warnLevel = useSharedValue(0);
  const pulse = useSharedValue(0);
  useEffect(() => {
    warnLevel.value = withTiming(warning, { duration: 400 });
    if (warning === 2) {
      pulse.value = withRepeat(withSequence(withTiming(1, { duration: 650 }), withTiming(0, { duration: 650 })), -1);
    } else {
      pulse.value = withTiming(0, { duration: 300 });
    }
  }, [warning, warnLevel, pulse]);

  const borderStyle = useAnimatedStyle(() => ({
    borderColor: interpolateColor(
      warnLevel.value + pulse.value * 0.35,
      [0, 1, 2, 2.35],
      [COLORS.border, 'rgba(255,212,90,0.55)', 'rgba(255,112,183,0.75)', 'rgba(255,112,183,1)'],
    ),
  }));

  const bigPulseStyle = useAnimatedStyle(() => ({ opacity: bigPulse.value * 0.8, borderColor: bigPulseColor }));

  const best = Math.max(data.stats.highScore, score);
  const running = !paused && !over;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 14 }]}>
      <View style={styles.topBar}>
        <IconButton label="Pause" onPress={pause} testID="pause">
          <PauseIcon size={20} />
        </IconButton>
        <Text style={styles.logo}>TUG</Text>
        <View style={styles.best}>
          <Text style={styles.bestLabel}>BEST</Text>
          <Text style={styles.bestValue}>{best.toLocaleString('en-US')}</Text>
        </View>
      </View>

      <View style={styles.scoreArea}>
        {tutorialStep >= 0 ? (
          <TutorialOverlay step={tutorialStep} onDone={completeTutorial} />
        ) : (
          <>
            <ScoreDisplay score={score} />
            <View style={styles.comboRow}>
              {combo.id > 0 ? <ComboDisplay multiplier={combo.multiplier} eventId={combo.id} /> : null}
            </View>
          </>
        )}
      </View>

      <Animated.View style={[styles.board, borderStyle]}>
        <Animated.View pointerEvents="none" style={[styles.bigPulse, bigPulseStyle]} />
        <NetworkView
          gameKey={gameKey}
          createController={createController}
          onReady={onReady}
          running={running}
          interactive={!paused && !over}
        >
          {popups.map((p) => (
            <ScorePopup key={p.id} {...p} />
          ))}
          {banner ? (
            <Animated.View
              key={banner.id}
              pointerEvents="none"
              entering={FadeIn.duration(200)}
              exiting={FadeOut.duration(300)}
              style={styles.bannerWrap}
            >
              <Text style={[styles.banner, { color: banner.level === 2 ? COLORS.pink : COLORS.yellow }]}>
                {banner.text}
              </Text>
            </Animated.View>
          ) : null}
        </NetworkView>
      </Animated.View>

      <View style={styles.bottom}>
        <NodeCounter count={nodeCount} max={GAME_CONFIG.maxNodes} warning={warning} />
      </View>

      {paused && !over ? (
        <PauseModal
          soundEnabled={data.settings.soundEnabled}
          onResume={resume}
          onRestart={restart}
          onMainMenu={mainMenu}
          onToggleSound={() => updateSettings({ soundEnabled: !data.settings.soundEnabled })}
        />
      ) : null}

      {over ? (
        <GameOverModal
          summary={over.summary}
          bestScore={over.best}
          isNewBest={over.isNewBest}
          maxNodes={GAME_CONFIG.maxNodes}
          onPlayAgain={restart}
          onMainMenu={mainMenu}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: 14,
  },
  topBar: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 8,
    zIndex: -1,
  },
  best: {
    minWidth: 64,
    alignItems: 'flex-end',
  },
  bestLabel: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 2.5,
  },
  bestValue: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  scoreArea: {
    height: 118,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  comboRow: {
    height: 28,
    width: '100%',
    marginTop: 4,
  },
  board: {
    flex: 1,
    borderRadius: 24,
    borderWidth: 1,
    backgroundColor: '#0A0D17',
    overflow: 'hidden',
  },
  bigPulse: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 24,
    borderWidth: 3,
    zIndex: 2,
  },
  bannerWrap: {
    position: 'absolute',
    bottom: 14,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  banner: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 2,
    textTransform: 'uppercase',
    backgroundColor: 'rgba(8,10,18,0.85)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    overflow: 'hidden',
  },
  bottom: {
    paddingTop: 14,
    paddingHorizontal: 18,
  },
});
