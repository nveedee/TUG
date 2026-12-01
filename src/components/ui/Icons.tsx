import React from 'react';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { COLORS } from '../../constants/colors';

interface IconProps {
  size?: number;
  color?: string;
}

/* Minimal, hand-drawn icons (no icon font). */

export function PauseIcon({ size = 22, color = COLORS.text }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={6} y={5} width={3.6} height={14} rx={1.4} fill={color} />
      <Rect x={14.4} y={5} width={3.6} height={14} rx={1.4} fill={color} />
    </Svg>
  );
}

export function SettingsIcon({ size = 22, color = COLORS.text }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Line x1={4} y1={7} x2={20} y2={7} stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Line x1={4} y1={17} x2={20} y2={17} stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Circle cx={9} cy={7} r={2.6} fill={COLORS.background} stroke={color} strokeWidth={1.8} />
      <Circle cx={15} cy={17} r={2.6} fill={COLORS.background} stroke={color} strokeWidth={1.8} />
    </Svg>
  );
}

export function SoundIcon({ size = 22, color = COLORS.text, on = true }: IconProps & { on?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z" fill={color} />
      {on ? (
        <>
          <Path d="M15.2 9.2a4 4 0 0 1 0 5.6" stroke={color} strokeWidth={1.8} fill="none" strokeLinecap="round" />
          <Path d="M17.8 6.8a7.4 7.4 0 0 1 0 10.4" stroke={color} strokeWidth={1.8} fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <Line x1={15.5} y1={9.5} x2={20.5} y2={14.5} stroke={color} strokeWidth={1.8} strokeLinecap="round" />
          <Line x1={20.5} y1={9.5} x2={15.5} y2={14.5} stroke={color} strokeWidth={1.8} strokeLinecap="round" />
        </>
      )}
    </Svg>
  );
}

export function BackIcon({ size = 22, color = COLORS.text }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M14.5 5.5 8 12l6.5 6.5" stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
