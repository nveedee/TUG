import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { COLORS } from '../../constants/colors';
import { GAME_CONFIG } from '../../constants/gameConfig';
import type { WarningLevel } from '../../game/types/game.types';

interface NodeCounterProps {
  count: number;
  max: number;
  warning: WarningLevel;
}

const LEVEL_COLOR = [COLORS.muted, COLORS.yellow, COLORS.pink] as const;

/** "12 / 30 NODES" plus a slim capacity bar with the warning marks. */
export function NodeCounter({ count, max, warning }: NodeCounterProps) {
  const fill = useSharedValue(count / max);
  useEffect(() => {
    fill.value = withTiming(Math.min(1, count / max), { duration: 260 });
  }, [count, max, fill]);
  const barStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  const color = LEVEL_COLOR[warning];

  return (
    <View style={styles.wrap} accessibilityLabel={`${count} of ${max} nodes`}>
      <View style={styles.row}>
        <Text style={[styles.count, { color: warning ? color : COLORS.text }]}>{count}</Text>
        <Text style={styles.of}> / {max}</Text>
        <Text style={styles.label}>NODES</Text>
      </View>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, { backgroundColor: warning ? color : COLORS.faint }, barStyle]} />
        <View style={[styles.mark, { left: `${(GAME_CONFIG.warnLevel1 / max) * 100}%` }]} />
        <View style={[styles.mark, { left: `${(GAME_CONFIG.warnLevel2 / max) * 100}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
  },
  count: {
    fontSize: 17,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  of: {
    color: COLORS.muted,
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  label: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 3,
    marginLeft: 8,
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.surface,
    overflow: 'hidden',
  },
  fill: {
    height: 4,
    borderRadius: 2,
  },
  mark: {
    position: 'absolute',
    top: 0,
    width: 1,
    height: 4,
    backgroundColor: COLORS.background,
  },
});
