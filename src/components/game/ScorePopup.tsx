import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

export interface PopupData {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
}

export const POPUP_DURATION = 950;

/** Floating "+30" at the place where a group was cleared. */
export function ScorePopup({ x, y, text, color }: PopupData) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: POPUP_DURATION, easing: Easing.out(Easing.cubic) });
  }, [p]);

  const style = useAnimatedStyle(() => {
    const v = p.value;
    return {
      opacity: v < 0.12 ? v / 0.12 : 1 - Math.max(0, (v - 0.45) / 0.55),
      transform: [{ translateY: -46 * v }, { scale: 0.85 + 0.25 * Math.min(1, v * 4) }],
    };
  });

  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, { left: x - 60, top: y - 18 }, style]}>
      <Animated.Text style={[styles.text, { color }]}>{text}</Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    width: 120,
    alignItems: 'center',
  },
  text: {
    fontSize: 22,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 1 },
  },
});
