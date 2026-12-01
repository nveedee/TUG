import React, { memo } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Stop } from 'react-native-svg';
import { COLORS, NODE_COLORS, NODE_COLORS_DARK, NODE_COLORS_LIGHT } from '../../constants/colors';
import { PARTICLE_BASE, PARTICLE_STRIDE, type RenderModel } from '../../game/render/FrameLayout';
import { ConnectionView } from './Connection';
import { HintRing, NodeView, ParticleView, PreviewCount, PreviewRing, SelectionGlow } from './Node';

interface GameBoardProps {
  width: number;
  height: number;
  radius: number;
  model: RenderModel;
  frame: SharedValue<number[]>;
}

const COLOR_INDICES = [0, 1, 2, 3];

/**
 * Renders the network with react-native-svg. React only re-renders this
 * when the *structure* changes (nodes/links added or removed); positions are
 * animated on the UI thread from the shared frame buffer.
 */
export const GameBoard = memo(function GameBoard({ width, height, radius, model, frame }: GameBoardProps) {
  if (width <= 0 || height <= 0) return null;
  return (
    <Svg width={width} height={height}>
      <Defs>
        {COLOR_INDICES.map((c) => (
          <RadialGradient key={`n${c}`} id={`tugNode${c}`} cx="40%" cy="34%" r="66%" fx="36%" fy="30%">
            <Stop offset="0" stopColor={NODE_COLORS_LIGHT[c]} />
            <Stop offset="0.55" stopColor={NODE_COLORS[c]} />
            <Stop offset="1" stopColor={NODE_COLORS_DARK[c]} />
          </RadialGradient>
        ))}
        {COLOR_INDICES.map((c) => (
          <RadialGradient key={`g${c}`} id={`tugGlow${c}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={NODE_COLORS[c]} stopOpacity={0.5} />
            <Stop offset="0.55" stopColor={NODE_COLORS[c]} stopOpacity={0.14} />
            <Stop offset="1" stopColor={NODE_COLORS[c]} stopOpacity={0} />
          </RadialGradient>
        ))}
      </Defs>

      {model.edges.map((slot) => (
        <ConnectionView key={`e${slot}`} slot={slot} frame={frame} />
      ))}

      {COLOR_INDICES.map((c) => (
        <SelectionGlow key={`sg${c}`} colorIndex={c} radius={radius} frame={frame} />
      ))}

      {/* Live merge-preview rings (shown while dragging once the group >= 3). */}
      {model.preview.map((p) => (
        <PreviewRing key={`pr${p.slot}`} slot={p.slot} color={p.color} radius={radius} frame={frame} />
      ))}

      {model.nodes.map((n) => (
        <NodeView key={`n${n.slot}-${n.color}`} slot={n.slot} color={n.color} radius={radius} frame={frame} />
      ))}

      {model.hints.map((slot) => (
        <HintRing key={`h${slot}`} slot={slot} radius={radius} stroke={COLORS.text} frame={frame} />
      ))}

      {model.preview.length > 0 ? <PreviewCount size={model.preview.length} radius={radius} frame={frame} /> : null}

      {model.particles.map((p) => (
        <ParticleView
          key={`p${p.slot}`}
          slot={p.slot}
          base={PARTICLE_BASE + p.slot * PARTICLE_STRIDE}
          fill={NODE_COLORS[p.color]}
          frame={frame}
        />
      ))}
    </Svg>
  );
});
