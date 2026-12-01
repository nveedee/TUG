/**
 * Layout of the flat number array that carries one rendered frame from the
 * JS game loop to the UI thread (one Reanimated shared value per frame
 * instead of one React render per frame).
 *
 * [ header | node slots | edge slots | particle slots ]
 */
export const NODE_SLOTS = 48;
export const EDGE_SLOTS = 100;
export const PARTICLE_SLOTS = 48;

export const HEADER_SIZE = 5;
/** header[0] = selected node slot (-1 none) */
export const H_SELECTED_SLOT = 0;
/** header[1] = selected node colour */
export const H_SELECTED_COLOR = 1;
/** header[2] = clock in seconds (for pulses) */
export const H_TIME = 2;
/** header[3] = selection scale (0..1 eased) */
export const H_SELECT_AMOUNT = 3;
/** header[4] = live merge-preview group size (0 = none) */
export const H_PREVIEW_SIZE = 4;

export const NODE_STRIDE = 4; // x, y, scale, alpha
export const EDGE_STRIDE = 5; // x1, y1, x2, y2, tension
export const PARTICLE_STRIDE = 4; // x, y, size, alpha

export const NODE_BASE = HEADER_SIZE;
export const EDGE_BASE = NODE_BASE + NODE_SLOTS * NODE_STRIDE;
export const PARTICLE_BASE = EDGE_BASE + EDGE_SLOTS * EDGE_STRIDE;
export const FRAME_SIZE = PARTICLE_BASE + PARTICLE_SLOTS * PARTICLE_STRIDE;

export interface RenderNode {
  slot: number;
  color: number;
}

export interface RenderModel {
  version: number;
  nodes: RenderNode[];
  edges: number[];
  particles: RenderNode[];
  hints: number[];
  /** Nodes in the current merge-preview group (>= 3) that get a pulsing ring. */
  preview: RenderNode[];
}

export function createFrameBuffer(): number[] {
  const f = new Array<number>(FRAME_SIZE).fill(0);
  f[H_SELECTED_SLOT] = -1;
  return f;
}
