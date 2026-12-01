import { GAME_CONFIG, type GameConfig } from '../../constants/gameConfig';
import { addNode, connect, distance } from '../state/World';
import type { Bounds, ColorId, GameNode, Rng, Spring, World } from '../types/game.types';
import { shuffle } from '../utils/random';

/**
 * "Bag" randomiser: every colour appears `copies` times per bag, the bag is
 * shuffled and drawn empty before it refills. Random, but fair – no colour
 * can be missing for long.
 */
export class ColorBag {
  private bag: ColorId[] = [];

  constructor(
    private readonly rng: Rng,
    private readonly colorCount = 4,
    private readonly copies = 2,
  ) {}

  next(): ColorId {
    if (this.bag.length === 0) {
      for (let c = 0; c < this.colorCount; c++) {
        for (let k = 0; k < this.copies; k++) this.bag.push(c as ColorId);
      }
      shuffle(this.rng, this.bag);
    }
    return this.bag.pop() as ColorId;
  }
}

export function colorCounts(nodes: readonly GameNode[], colorCount = 4): number[] {
  const counts = new Array(colorCount).fill(0);
  for (const n of nodes) counts[n.color]++;
  return counts;
}

function mostCommonColor(nodes: readonly GameNode[], rng: Rng, colorCount = 4): ColorId {
  const counts = colorCounts(nodes, colorCount);
  const max = Math.max(...counts);
  const candidates = counts.map((c, i) => (c === max ? i : -1)).filter((i) => i >= 0);
  return candidates[Math.floor(rng() * candidates.length)] as ColorId;
}

export interface SpawnPositionOptions {
  clearance: number;
  preferredGap: number;
  candidates: number;
  margin: number;
  /** Optional exclusion zone around the finger (no spawns within `fingerClearance`). */
  finger?: { x: number; y: number } | null;
  fingerClearance?: number;
}

/**
 * Finds a free spot: random candidates inside the board, rejected if closer
 * than `clearance` to any node or inside the finger exclusion zone. Among
 * valid spots the one whose nearest neighbour is closest to `preferredGap`
 * wins (nests next to the network instead of drifting into far corners).
 * Returns null if no spot is free.
 */
export function findSpawnPosition(
  nodes: readonly GameNode[],
  bounds: Bounds,
  rng: Rng,
  opts: SpawnPositionOptions,
): { x: number; y: number } | null {
  const minX = opts.margin;
  const maxX = bounds.width - opts.margin;
  const minY = opts.margin;
  const maxY = bounds.height - opts.margin;
  if (maxX <= minX || maxY <= minY) return null;
  const finger = opts.finger;
  const fingerClear = opts.fingerClearance ?? 0;

  let best: { x: number; y: number; score: number } | null = null;
  for (let i = 0; i < opts.candidates; i++) {
    const x = minX + (maxX - minX) * rng();
    const y = minY + (maxY - minY) * rng();
    if (finger && Math.hypot(finger.x - x, finger.y - y) < fingerClear) continue;
    let minD = Infinity;
    for (const n of nodes) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < minD) minD = d;
    }
    if (minD < opts.clearance) continue;
    const score = nodes.length === 0 ? 0 : -Math.abs(minD - opts.preferredGap);
    if (!best || score > best.score) best = { x, y, score };
  }
  return best ? { x: best.x, y: best.y } : null;
}

export interface SpawnContext {
  rng: Rng;
  bag: ColorBag;
  /** Probability [0..1] that a colour is chosen to help the player. */
  assistProbability: number;
  /** Links per new node (1 or 2). */
  linksPerNode: number;
  /** Current finger position – new nodes avoid its surroundings. */
  finger?: { x: number; y: number } | null;
  cfg?: GameConfig;
}

export interface SpawnResult {
  nodes: GameNode[];
  springs: Spring[];
  /** True if not every requested node found a free position. */
  failed: boolean;
}

export function pickSpawnColor(world: World, ctx: SpawnContext): ColorId {
  const colorCount = (ctx.cfg ?? GAME_CONFIG).colorCount;
  if (world.nodes.length > 0 && ctx.rng() < ctx.assistProbability) {
    return mostCommonColor(world.nodes, ctx.rng, colorCount);
  }
  return ctx.bag.next();
}

/**
 * Spawns `count` nodes at free positions, each linked to its 1–2 nearest
 * existing nodes, so the network stays one connected component.
 */
export function spawnNodes(world: World, count: number, ctx: SpawnContext): SpawnResult {
  const cfg = ctx.cfg ?? GAME_CONFIG;
  const r = world.radius;
  const opts: SpawnPositionOptions = {
    clearance: r * cfg.spawn.clearanceFactor,
    preferredGap: r * cfg.spawn.preferredGapFactor,
    candidates: cfg.spawn.candidates,
    margin: r * cfg.spawn.edgeMarginFactor,
    finger: ctx.finger ?? null,
    fingerClearance: r * cfg.spawn.fingerClearanceFactor,
  };
  const result: SpawnResult = { nodes: [], springs: [], failed: false };

  for (let i = 0; i < count; i++) {
    const pos = findSpawnPosition(world.nodes, world.bounds, ctx.rng, opts);
    if (!pos) {
      result.failed = true;
      break;
    }
    const color = pickSpawnColor(world, ctx);
    const existing = world.nodes.slice();
    const node = addNode(world, pos.x, pos.y, color, cfg.physics);
    result.nodes.push(node);

    const nearest = existing
      .map((n) => ({ n, d: distance(n, node) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, Math.max(1, Math.min(2, ctx.linksPerNode)));
    for (const { n, d } of nearest) {
      const rest = Math.min(d, r * cfg.physics.restPreferredFactor);
      const s = connect(world, node.id, n.id, rest, cfg.physics);
      if (s) result.springs.push(s);
    }
  }

  // Safety net: there must always be a colour with at least 3 nodes,
  // otherwise no combination is possible at all.
  if (result.nodes.length > 0) {
    const counts = colorCounts(world.nodes, cfg.colorCount);
    if (Math.max(...counts) < cfg.minGroupSize) {
      const last = result.nodes[result.nodes.length - 1];
      const others = world.nodes.filter((n) => n.id !== last.id);
      if (others.length) last.color = mostCommonColor(others, ctx.rng, cfg.colorCount);
    }
  }
  return result;
}
