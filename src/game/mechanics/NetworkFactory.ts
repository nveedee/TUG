import { GAME_CONFIG, radiusForWidth, type GameConfig } from '../../constants/gameConfig';
import { addNode, connect, createWorld, distance, findNode } from '../state/World';
import type { Bounds, ColorId, Rng, World } from '../types/game.types';
import { getMatchingGroups } from './MatchingSystem';
import { ColorBag } from './SpawnSystem';

export interface InitialWorldOptions {
  nodeCount?: number;
  tutorial?: boolean;
  /** Fraction of the board that the initial network may cover. */
  spread?: number;
  cfg?: GameConfig;
}

export interface InitialWorld {
  world: World;
  bag: ColorBag;
  /** Node ids highlighted by the tutorial (empty if no tutorial). */
  tutorialNodeIds: number[];
}

function segmentsIntersect(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): boolean {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function crossesExisting(world: World, aId: number, bId: number): boolean {
  const a = findNode(world, aId);
  const b = findNode(world, bId);
  if (!a || !b) return true;
  for (const s of world.springs) {
    if (s.a === aId || s.b === aId || s.a === bId || s.b === bId) continue;
    const c = findNode(world, s.a);
    const d = findNode(world, s.b);
    if (!c || !d) continue;
    if (segmentsIntersect(a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y)) return true;
  }
  return false;
}

/**
 * Builds the start network: nodes scattered with a minimum spacing
 * (Poisson-disc like), connected by a minimum spanning tree plus a few
 * extra short, non-crossing links. Rest lengths equal the initial
 * distances, so the network starts in equilibrium.
 */
export function createInitialWorld(bounds: Bounds, rng: Rng, options: InitialWorldOptions = {}): InitialWorld {
  const cfg = options.cfg ?? GAME_CONFIG;
  const count = options.nodeCount ?? cfg.startNodes;
  const r = radiusForWidth(bounds.width, cfg);
  const world = createWorld(bounds, r);
  const bag = new ColorBag(rng, cfg.colorCount, 2);
  const spread = options.spread ?? 0.78;

  const insetX = Math.max(r * 2, (bounds.width * (1 - spread)) / 2);
  const insetY = Math.max(r * 2, (bounds.height * (1 - spread)) / 2);
  const minX = insetX;
  const maxX = bounds.width - insetX;
  const minY = insetY;
  const maxY = bounds.height - insetY;

  // --- positions ---
  const points: { x: number; y: number }[] = [];
  let minDist = r * 3.5;
  let attempts = 0;
  while (points.length < count) {
    const p = { x: minX + (maxX - minX) * rng(), y: minY + (maxY - minY) * rng() };
    if (points.every((q) => distance(p, q) >= minDist)) points.push(p);
    attempts++;
    if (attempts > 600) {
      attempts = 0;
      minDist *= 0.93;
      if (minDist < r * 2.6) {
        // Board too small for the requested spacing – accept anything that
        // does not overlap.
        minDist = r * 2.6;
      }
    }
  }
  for (const p of points) addNode(world, p.x, p.y, bag.next(), cfg.physics);

  // --- links: minimum spanning tree (Prim) ---
  const nodes = world.nodes;
  const inTree = new Set<number>([nodes[0].id]);
  while (inTree.size < nodes.length) {
    let best: { a: number; b: number; d: number } | null = null;
    for (const a of nodes) {
      if (!inTree.has(a.id)) continue;
      for (const b of nodes) {
        if (inTree.has(b.id)) continue;
        const d = distance(a, b);
        if (!best || d < best.d) best = { a: a.id, b: b.id, d };
      }
    }
    if (!best) break;
    connect(world, best.a, best.b, best.d, cfg.physics);
    inTree.add(best.b);
  }

  // --- a few extra short links for a more "web-like" network ---
  const extraTarget = Math.round(nodes.length * 0.35);
  const candidates: { a: number; b: number; d: number }[] = [];
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const d = distance(nodes[i], nodes[j]);
      if (d < r * 5.2) candidates.push({ a: nodes[i].id, b: nodes[j].id, d });
    }
  }
  candidates.sort((x, y) => x.d - y.d);
  let extras = 0;
  for (const c of candidates) {
    if (extras >= extraTarget) break;
    const a = findNode(world, c.a);
    const b = findNode(world, c.b);
    if (!a || !b || a.links.includes(b.id)) continue;
    if (a.links.length >= 3 || b.links.length >= 3) continue;
    if (crossesExisting(world, c.a, c.b)) continue;
    if (connect(world, c.a, c.b, c.d, cfg.physics)) extras++;
  }

  // --- tutorial setup: an easy, highlighted trio of the same colour ---
  const tutorialNodeIds: number[] = [];
  if (options.tutorial && world.springs.length > 0) {
    const sorted = world.springs.slice().sort((s1, s2) => {
      const l1 = distance(findNode(world, s1.a)!, findNode(world, s1.b)!);
      const l2 = distance(findNode(world, s2.a)!, findNode(world, s2.b)!);
      return l1 - l2;
    });
    const pair = sorted[0];
    const b = findNode(world, pair.a)!;
    const c = findNode(world, pair.b)!;
    const mid = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 };
    const third = nodes
      .filter((n) => n.id !== b.id && n.id !== c.id && !b.links.includes(n.id) && !c.links.includes(n.id))
      .map((n) => ({ n, d: distance(n, mid) }))
      .filter((e) => e.d > r * 4.2)
      .sort((e1, e2) => e1.d - e2.d)[0]?.n;
    if (third) {
      const target: ColorId = 0;
      for (const n of nodes) {
        if (n.color === target) n.color = (1 + Math.floor(rng() * 3)) as ColorId;
      }
      b.color = target;
      c.color = target;
      // Pull the pair a little closer so it forms an obvious "socket".
      pair.restLength = r * 2.8;
      third.color = target;
      tutorialNodeIds.push(third.id, b.id, c.id);
    }
  }

  // --- never start with an existing combination ---
  const tolerance = r * cfg.matching.contactToleranceFactor;
  let guard = 0;
  let groups = getMatchingGroups(world.nodes, { contactTolerance: tolerance, minGroupSize: cfg.minGroupSize });
  while (groups.length > 0 && guard++ < 50) {
    for (const g of groups) {
      const victim = g.find((n) => !tutorialNodeIds.includes(n.id)) ?? g[0];
      victim.color = ((victim.color + 1) % cfg.colorCount) as ColorId;
    }
    groups = getMatchingGroups(world.nodes, { contactTolerance: tolerance, minGroupSize: cfg.minGroupSize });
  }

  return { world, bag, tutorialNodeIds };
}
