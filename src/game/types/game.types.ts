export type ColorId = 0 | 1 | 2 | 3;

export interface GameNode {
  /** Unique id, never reused within a round. */
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  mass: number;
  radius: number;
  color: ColorId;
  /** Ids of directly connected nodes (kept in sync with the spring list). */
  links: number[];
}

export interface Spring {
  id: number;
  /** Node id of the first end. */
  a: number;
  /** Node id of the second end. */
  b: number;
  restLength: number;
  stiffness: number;
  damping: number;
}

export interface Bounds {
  width: number;
  height: number;
}

export interface DragState {
  nodeId: number;
  targetX: number;
  targetY: number;
  /** Smoothed finger velocity (dp/s). */
  vx: number;
  vy: number;
}

export interface World {
  nodes: GameNode[];
  springs: Spring[];
  bounds: Bounds;
  /** Base node radius for this board. */
  radius: number;
  drag: DragState | null;
  nextNodeId: number;
  nextSpringId: number;
}

/** Returns a float in [0, 1). */
export type Rng = () => number;

export type GamePhase = 'idle' | 'dragging' | 'settling' | 'over';

export type GameOverReason = 'capacity' | 'no_space';

export type WarningLevel = 0 | 1 | 2;

export interface GameSummary {
  score: number;
  combinations: number;
  largestGroup: number;
  moves: number;
  bestMultiplier: number;
  nodesCleared: number;
  reason: GameOverReason | 'abandoned';
}

export type SoundName =
  | 'grab'
  | 'release'
  | 'connect'
  | 'match'
  | 'matchBig'
  | 'matchGreat'
  | 'combo'
  | 'gameover'
  | 'click'
  | 'grow';

export type HapticKind = 'grab' | 'match' | 'bigCombo' | 'gameOver' | 'tick';

export interface ScoreEvent {
  points: number;
  total: number;
  size: number;
  multiplier: number;
  color: ColorId;
  x: number;
  y: number;
}

/** Live preview of the group the dragged node currently belongs to. */
export interface PreviewEvent {
  /** Group size (>= 3 means a match-on-release is ready); 0 = no preview. */
  size: number;
  /** Colour of the previewed group. */
  color: ColorId;
  /** True when the group just grew by a node (for a tick / rising tone). */
  grew: boolean;
}
