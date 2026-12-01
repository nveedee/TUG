import React, { memo } from 'react';
import Animated, { useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import { Circle, Text as SvgText } from 'react-native-svg';
import { NODE_COLORS } from '../../constants/colors';
import { H_SELECTED_SLOT, NODE_BASE, NODE_STRIDE } from '../../game/render/FrameLayout';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedText = Animated.createAnimatedComponent(SvgText);

interface NodeProps {
  slot: number;
  color: number;
  radius: number;
  frame: SharedValue<number[]>;
}

/**
 * One node: soft drop shadow + body with radial gradient.
 * Position/scale/alpha are read on the UI thread from the frame buffer.
 */
export const NodeView = memo(function NodeView({ slot, color, radius, frame }: NodeProps) {
  const base = NODE_BASE + slot * NODE_STRIDE;

  const shadowProps = useAnimatedProps(() => {
    const f = frame.value;
    const s = f[base + 2];
    return {
      cx: f[base],
      cy: f[base + 1] + radius * 0.24,
      r: Math.max(0, radius * s * 1.02),
      opacity: f[base + 3] * 0.45,
    };
  });

  const bodyProps = useAnimatedProps(() => {
    const f = frame.value;
    return {
      cx: f[base],
      cy: f[base + 1],
      r: Math.max(0, radius * f[base + 2]),
      opacity: f[base + 3],
    };
  });

  return (
    <>
      <AnimatedCircle animatedProps={shadowProps} fill="#000000" />
      <AnimatedCircle animatedProps={bodyProps} fill={`url(#tugNode${color})`} />
    </>
  );
});

interface ParticleProps {
  slot: number;
  fill: string;
  base: number;
  frame: SharedValue<number[]>;
}

export const ParticleView = memo(function ParticleView({ fill, base, frame }: ParticleProps) {
  const props = useAnimatedProps(() => {
    const f = frame.value;
    return { cx: f[base], cy: f[base + 1], r: Math.max(0, f[base + 2]), opacity: f[base + 3] };
  });
  return <AnimatedCircle animatedProps={props} fill={fill} />;
});

interface HintProps {
  slot: number;
  radius: number;
  stroke: string;
  frame: SharedValue<number[]>;
}

/** Pulsing ring used by the tutorial to point at nodes. */
export const HintRing = memo(function HintRing({ slot, radius, stroke, frame }: HintProps) {
  const base = NODE_BASE + slot * NODE_STRIDE;
  const props = useAnimatedProps(() => {
    const f = frame.value;
    const pulse = 0.5 + 0.5 * Math.sin(f[2] * 4.2);
    return {
      cx: f[base],
      cy: f[base + 1],
      r: radius * (1.5 + 0.28 * pulse),
      strokeOpacity: 0.25 + 0.5 * pulse,
    };
  });
  return <AnimatedCircle animatedProps={props} fill="none" stroke={stroke} strokeWidth={1.6} />;
});

interface PreviewRingProps {
  slot: number;
  color: number;
  radius: number;
  frame: SharedValue<number[]>;
}

/**
 * Soft pulsing ring in the group colour around every node of the current
 * merge-preview group (shown while dragging, once the group reaches 3).
 */
export const PreviewRing = memo(function PreviewRing({ slot, color, radius, frame }: PreviewRingProps) {
  const base = NODE_BASE + slot * NODE_STRIDE;
  const props = useAnimatedProps(() => {
    const f = frame.value;
    const pulse = 0.5 + 0.5 * Math.sin(f[2] * 5.2);
    return {
      cx: f[base],
      cy: f[base + 1],
      r: radius * (1.28 + 0.16 * pulse) * (f[base + 2] > 0 ? 1 : 0),
      strokeOpacity: (0.35 + 0.45 * pulse) * f[base + 3],
    };
  });
  return <AnimatedCircle animatedProps={props} fill="none" stroke={NODE_COLORS[color] ?? '#fff'} strokeWidth={2} />;
});

interface PreviewCountProps {
  /** Current group size (>= 3) rendered as the label; re-rendered on change. */
  size: number;
  radius: number;
  frame: SharedValue<number[]>;
}

/** Small group-size number floating above the dragged node during a preview. */
export const PreviewCount = memo(function PreviewCount({ size, radius, frame }: PreviewCountProps) {
  const props = useAnimatedProps(() => {
    const f = frame.value;
    const slot = f[H_SELECTED_SLOT];
    if (slot < 0) return { x: 0, y: -1000, opacity: 0 };
    const b = NODE_BASE + slot * NODE_STRIDE;
    return { x: f[b], y: f[b + 1] - radius * 1.9, opacity: 1 };
  });
  return (
    <AnimatedText animatedProps={props} fill="#F5F6FA" fontSize={radius * 1.1} fontWeight="800" textAnchor="middle">
      {size}
    </AnimatedText>
  );
});

interface GlowProps {
  colorIndex: number;
  radius: number;
  frame: SharedValue<number[]>;
}

/** Soft glow behind the grabbed node (one instance per colour). */
export const SelectionGlow = memo(function SelectionGlow({ colorIndex, radius, frame }: GlowProps) {
  const props = useAnimatedProps(() => {
    const f = frame.value;
    const slot = f[0];
    if (slot < 0 || f[1] !== colorIndex) return { cx: 0, cy: 0, r: 0, opacity: 0 };
    const b = NODE_BASE + slot * NODE_STRIDE;
    const amount = f[3];
    return { cx: f[b], cy: f[b + 1], r: radius * (1.6 + 1.2 * amount), opacity: amount };
  });
  return <AnimatedCircle animatedProps={props} fill={`url(#tugGlow${colorIndex})`} />;
});
