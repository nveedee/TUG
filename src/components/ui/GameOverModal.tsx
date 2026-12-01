import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { COLORS } from '../../constants/colors';
import type { GameSummary } from '../../game/types/game.types';
import { PrimaryButton } from './PrimaryButton';

interface GameOverModalProps {
  summary: GameSummary;
  bestScore: number;
  isNewBest: boolean;
  maxNodes: number;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function NewBestBadge() {
  const glow = useSharedValue(0);
  useEffect(() => {
    glow.value = withRepeat(withSequence(withTiming(1, { duration: 700 }), withTiming(0, { duration: 700 })), -1);
  }, [glow]);
  const style = useAnimatedStyle(() => ({ opacity: 0.75 + glow.value * 0.25, transform: [{ scale: 1 + glow.value * 0.04 }] }));
  return (
    <Animated.View style={[styles.badge, style]}>
      <Text style={styles.badgeText}>NEW BEST SCORE</Text>
    </Animated.View>
  );
}

export function GameOverModal({ summary, bestScore, isNewBest, maxNodes, onPlayAgain, onMainMenu }: GameOverModalProps) {
  const reason =
    summary.reason === 'no_space' ? 'No space left for new nodes.' : `The network reached ${maxNodes} nodes.`;
  return (
    <Animated.View entering={FadeIn.duration(260)} exiting={FadeOut.duration(160)} style={styles.overlay}>
      <Animated.View entering={FadeInDown.duration(380).delay(80)} style={styles.panel}>
        <View style={styles.header}>
          <Text style={styles.title}>GAME OVER</Text>
          <Text style={styles.reason}>{reason}</Text>
        </View>

        <View style={styles.scoreBlock}>
          {isNewBest ? <NewBestBadge /> : null}
          <Text style={styles.score}>{summary.score.toLocaleString('en-US')}</Text>
          <Text style={styles.best}>BEST {bestScore.toLocaleString('en-US')}</Text>
        </View>

        <View style={styles.stats}>
          <Stat label="COMBINATIONS" value={summary.combinations} />
          <Stat label="LARGEST GROUP" value={summary.largestGroup || '–'} />
          <Stat label="MOVES" value={summary.moves} />
          <Stat label="BEST COMBO" value={summary.bestMultiplier ? `×${summary.bestMultiplier}` : '–'} />
        </View>

        <View style={styles.buttons}>
          <PrimaryButton label="PLAY AGAIN" large onPress={onPlayAgain} testID="play-again" />
          <PrimaryButton label="MAIN MENU" variant="secondary" onPress={onMainMenu} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(8,10,18,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  panel: {
    width: '100%',
    maxWidth: 360,
    gap: 28,
  },
  header: {
    alignItems: 'center',
    gap: 6,
  },
  title: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 6,
  },
  reason: {
    color: COLORS.muted,
    fontSize: 14,
  },
  scoreBlock: {
    alignItems: 'center',
    gap: 4,
  },
  score: {
    color: COLORS.text,
    fontSize: 64,
    fontWeight: '700',
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  best: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 3,
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(255,212,90,0.12)',
    borderWidth: 1,
    borderColor: COLORS.yellow,
    marginBottom: 4,
  },
  badgeText: {
    color: COLORS.yellow,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2.5,
  },
  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 8,
  },
  stat: {
    width: '50%',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 4,
  },
  statValue: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 2,
  },
  buttons: {
    gap: 12,
  },
});
