import React, { memo } from 'react';
import Animated, { useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import { Line } from 'react-native-svg';
import { COLORS } from '../../constants/colors';
import { EDGE_BASE, EDGE_STRIDE } from '../../game/render/FrameLayout';

const AnimatedLine = Animated.createAnimatedComponent(Line);

interface ConnectionProps {
  slot: number;
  frame: SharedValue<number[]>;
}

/**
 * Elastic link between two nodes. Gets thinner and brighter when stretched,
 * slightly thicker when compressed.
 */
export const ConnectionView = memo(function ConnectionView({ slot, frame }: ConnectionProps) {
  const base = EDGE_BASE + slot * EDGE_STRIDE;
  const props = useAnimatedProps(() => {
    const f = frame.value;
    const t = f[base + 4];
    const stretch = t > 0 ? Math.min(t, 1.2) : 0;
    const squeeze = t < 0 ? Math.min(-t, 0.8) : 0;
    return {
      x1: f[base],
      y1: f[base + 1],
      x2: f[base + 2],
      y2: f[base + 3],
      strokeOpacity: 0.22 + Math.min(1, stretch) * 0.4 + squeeze * 0.1,
      strokeWidth: 2 - stretch * 0.9 + squeeze * 1.2,
    };
  });
  return <AnimatedLine animatedProps={props} stroke={COLORS.line} strokeLinecap="round" />;
});
