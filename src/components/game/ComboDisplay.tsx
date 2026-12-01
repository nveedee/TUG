import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { COLORS } from '../../constants/colors';

interface ComboDisplayProps {
  multiplier: number;
  /** Changes for every new combo event, restarts the animation. */
  eventId: number;
}

/** Short "COMBO ×3" flash under the score. */
export function ComboDisplay({ multiplier, eventId }: ComboDisplayProps) {
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.7);

  useEffect(() => {
    if (eventId === 0) return;
    scale.value = 0.7;
    scale.value = withSpring(1, { damping: 9, stiffness: 260 });
    opacity.value = withSequence(
      withTiming(1, { duration: 90 }),
      withDelay(900, withTiming(0, { duration: 380, easing: Easing.in(Easing.quad) })),
    );
  }, [eventId, opacity, scale]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  const color = multiplier >= 4 ? COLORS.pink : multiplier >= 3 ? COLORS.yellow : COLORS.aqua;

  return (
    <Animated.View pointerEvents="none" style={[styles.pill, { borderColor: color }, style]}>
      <Animated.Text style={[styles.text, { color }]}>COMBO ×{multiplier}</Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    alignSelf: 'center',
    top: 0,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: 'rgba(8,10,18,0.85)',
  },
  text: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2,
  },
});
