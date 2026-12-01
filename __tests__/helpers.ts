import { GAME_CONFIG } from '../src/constants/gameConfig';
import { GameController } from '../src/game/state/GameController';
import { addNode, connect, createWorld } from '../src/game/state/World';
import type { Bounds, ColorId, World } from '../src/game/types/game.types';

export const BOUNDS: Bounds = { width: 360, height: 560 };
export const R = 16;

export type NodeSpec = [x: number, y: number, color: ColorId];

/** Builds a world with given nodes and links (by index). */
export function buildWorld(nodes: NodeSpec[], links: [number, number, number?][] = [], bounds: Bounds = BOUNDS): World {
  const world = createWorld(bounds, R);
  const ids = nodes.map(([x, y, c]) => addNode(world, x, y, c).id);
  for (const [a, b, rest] of links) connect(world, ids[a], ids[b], rest);
  return world;
}

/** A spread-out filler network of colours 1..3 that never matches by itself. */
export function fillerNodes(count: number): NodeSpec[] {
  const out: NodeSpec[] = [];
  const cols = 4;
  for (let i = 0; i < count; i++) {
    const x = 40 + (i % cols) * 90;
    const y = 40 + Math.floor(i / cols) * 70;
    out.push([x, y, ((i % 3) + 1) as ColorId]);
  }
  return out;
}

/** Steps the controller for `seconds` of simulated time at 60 fps. */
export function run(c: GameController, seconds: number): void {
  const frames = Math.round(seconds * 60);
  for (let i = 0; i < frames; i++) c.update(1 / 60);
}

/** Drags from (x0,y0) to (x1,y1) over `frames` frames, then releases. */
export function dragGesture(c: GameController, x0: number, y0: number, x1: number, y1: number, frames = 30): boolean {
  if (!c.grab(x0, y0)) return false;
  for (let i = 1; i <= frames; i++) {
    const t = i / frames;
    c.dragTo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    c.update(1 / 60);
  }
  // hold still a moment
  for (let i = 0; i < 10; i++) c.update(1 / 60);
  c.release();
  return true;
}

/** Runs until the move is finished (phase idle) or timeout. */
export function settle(c: GameController, maxSeconds = 6): void {
  let t = 0;
  while ((c.phase === 'settling' || c.phase === 'dragging') && t < maxSeconds) {
    c.update(1 / 60);
    t += 1 / 60;
  }
}

export const CONTACT = R * GAME_CONFIG.matching.contactToleranceFactor;
