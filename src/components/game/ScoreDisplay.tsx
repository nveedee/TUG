import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { COLORS } from '../../constants/colors';

export function ScoreDisplay({ score }: { score: number }) {
  const bump = useSharedValue(1);

  useEffect(() => {
    if (score === 0) return;
    bump.value = withSequence(withTiming(1.08, { duration: 90 }), withTiming(1, { duration: 220 }));
  }, [score, bump]);

  const style = useAnimatedStyle(() => ({ transform: [{ scale: bump.value }] }));

  return (
    <View style={styles.wrap} accessibilityLabel={`Score ${score}`}>
      <Animated.Text style={[styles.score, style]}>{score.toLocaleString('en-US')}</Animated.Text>
      <Text style={styles.label}>SCORE</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
  },
  score: {
    color: COLORS.text,
    fontSize: 52,
    fontWeight: '700',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
    lineHeight: 58,
  },
  label: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 3,
  },
});
