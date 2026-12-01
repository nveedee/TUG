import { GAME_CONFIG, type PhysicsConfig } from '../../constants/gameConfig';
import type { Bounds, ColorId, GameNode, Spring, World } from '../types/game.types';

/** Pure helpers that create and mutate the network topology. */

export function createWorld(bounds: Bounds, radius: number): World {
  return {
    nodes: [],
    springs: [],
    bounds: { ...bounds },
    radius,
    drag: null,
    nextNodeId: 1,
    nextSpringId: 1,
  };
}

export function addNode(
  world: World,
  x: number,
  y: number,
  color: ColorId,
  physics: PhysicsConfig = GAME_CONFIG.physics,
): GameNode {
  const node: GameNode = {
    id: world.nextNodeId++,
    x,
    y,
    vx: 0,
    vy: 0,
    mass: physics.nodeMass,
    radius: world.radius,
    color,
    links: [],
  };
  world.nodes.push(node);
  return node;
}

export function findNode(world: World, id: number): GameNode | undefined {
  for (let i = 0; i < world.nodes.length; i++) {
    if (world.nodes[i].id === id) return world.nodes[i];
  }
  return undefined;
}

export function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function clampRestLength(world: World, length: number, physics: PhysicsConfig = GAME_CONFIG.physics): number {
  const min = world.radius * physics.restMinFactor;
  const max = world.radius * physics.restMaxFactor;
  return Math.max(min, Math.min(max, length));
}

export function areConnected(world: World, a: number, b: number): boolean {
  const na = findNode(world, a);
  return !!na && na.links.includes(b);
}

/**
 * Connects two nodes with a spring. Returns null if they are already
 * connected or if a === b.
 */
export function connect(
  world: World,
  a: number,
  b: number,
  restLength?: number,
  physics: PhysicsConfig = GAME_CONFIG.physics,
): Spring | null {
  if (a === b) return null;
  const na = findNode(world, a);
  const nb = findNode(world, b);
  if (!na || !nb || na.links.includes(b)) return null;
  const rest = clampRestLength(world, restLength ?? distance(na, nb), physics);
  const spring: Spring = {
    id: world.nextSpringId++,
    a,
    b,
    restLength: rest,
    stiffness: physics.springStiffness,
    damping: physics.springDamping,
  };
  world.springs.push(spring);
  na.links.push(b);
  nb.links.push(a);
  return spring;
}

/** Removes nodes and every spring attached to them. Returns removed nodes. */
export function removeNodes(world: World, ids: ReadonlySet<number>): GameNode[] {
  const removed: GameNode[] = [];
  world.nodes = world.nodes.filter((n) => {
    if (ids.has(n.id)) {
      removed.push(n);
      return false;
    }
    return true;
  });
  world.springs = world.springs.filter((s) => !ids.has(s.a) && !ids.has(s.b));
  for (const n of world.nodes) {
    if (n.links.length) n.links = n.links.filter((l) => !ids.has(l));
  }
  if (world.drag && ids.has(world.drag.nodeId)) world.drag = null;
  return removed;
}

/** Connected components of the spring graph (arrays of node ids). */
export function getComponents(world: World): number[][] {
  const byId = new Map<number, GameNode>();
  for (const n of world.nodes) byId.set(n.id, n);
  const seen = new Set<number>();
  const components: number[][] = [];
  for (const n of world.nodes) {
    if (seen.has(n.id)) continue;
    const comp: number[] = [];
    const stack = [n.id];
    seen.add(n.id);
    while (stack.length) {
      const id = stack.pop() as number;
      comp.push(id);
      const node = byId.get(id);
      if (!node) continue;
      for (const l of node.links) {
        if (!seen.has(l) && byId.has(l)) {
          seen.add(l);
          stack.push(l);
        }
      }
    }
    components.push(comp);
  }
  return components;
}

/**
 * Makes sure the whole network is one connected component by linking every
 * detached component to the closest node of the largest component.
 * Returns the springs that were created.
 */
export function ensureConnected(world: World, physics: PhysicsConfig = GAME_CONFIG.physics): Spring[] {
  const created: Spring[] = [];
  let components = getComponents(world);
  let guard = 0;
  while (components.length > 1 && guard++ < 64) {
    components.sort((a, b) => b.length - a.length);
    const main = new Set(components[0]);
    const other = components[1];
    let best: { a: number; b: number; d: number } | null = null;
    for (const id of other) {
      const n = findNode(world, id);
      if (!n) continue;
      for (const m of world.nodes) {
        if (!main.has(m.id)) continue;
        const d = distance(n, m);
        if (!best || d < best.d) best = { a: n.id, b: m.id, d };
      }
    }
    if (!best) break;
    const rest = Math.min(best.d, world.radius * physics.restPreferredFactor);
    const s = connect(world, best.a, best.b, rest, physics);
    if (s) created.push(s);
    components = getComponents(world);
  }
  return created;
}

export function isConnected(world: World): boolean {
  return getComponents(world).length <= 1;
}
