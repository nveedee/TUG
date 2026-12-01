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

function finitePositive(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function finiteNonNegativeInteger(value: number, fallback: number): number {
  return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

function finiteNonNegative(value: number, fallback: number): number {
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

/** Returns whether a world needs the slower structural repair path. */
export function worldNeedsRepair(world: World): boolean {
  if (!Array.isArray(world.nodes) || !Array.isArray(world.springs)) return true;
  if (!Number.isFinite(world.bounds.width) || !Number.isFinite(world.bounds.height) || world.bounds.width <= 0 || world.bounds.height <= 0) return true;
  if (!Number.isFinite(world.radius) || world.radius <= 0) return true;
  for (const node of world.nodes) {
    if (!Number.isSafeInteger(node.id) || node.id <= 0) return true;
    if (!Number.isFinite(node.x) || !Number.isFinite(node.y) || !Number.isFinite(node.vx) || !Number.isFinite(node.vy)) return true;
    if (!Number.isFinite(node.mass) || node.mass <= 0 || !Number.isFinite(node.radius) || node.radius <= 0) return true;
    if (!Number.isInteger(node.color) || node.color < 0 || node.color >= GAME_CONFIG.colorCount) return true;
  }
  for (const spring of world.springs) {
    if (!Number.isSafeInteger(spring.id) || spring.id <= 0) return true;
    if (!Number.isFinite(spring.restLength) || !Number.isFinite(spring.stiffness) || !Number.isFinite(spring.damping)) return true;
  }
  if (world.drag) {
    if (!Number.isSafeInteger(world.drag.nodeId) || world.drag.nodeId <= 0) return true;
    if (!Number.isFinite(world.drag.targetX) || !Number.isFinite(world.drag.targetY)) return true;
    if (!Number.isFinite(world.drag.vx) || !Number.isFinite(world.drag.vy)) return true;
  }
  return false;
}

/**
 * Repairs externally supplied or corrupted world state before physics uses it.
 * Normal gameplay never needs this path, but it prevents malformed state from
 * turning into NaN forces, stale links, or invalid render data.
 */
export function repairWorld(world: World, physics: PhysicsConfig = GAME_CONFIG.physics): void {
  const width = Math.max(1, finitePositive(world.bounds.width, 1));
  const height = Math.max(1, finitePositive(world.bounds.height, 1));
  world.bounds = { width, height };

  const radius = Math.min(finitePositive(world.radius, GAME_CONFIG.radius.min), width / 2, height / 2);
  world.radius = Math.max(0.5, radius);
  const maxSpeed = finitePositive(physics.maxSpeed, 1700);

  const nodesById = new Map<number, GameNode>();
  const nodes: GameNode[] = [];
  for (const node of Array.isArray(world.nodes) ? world.nodes : []) {
    if (!Number.isSafeInteger(node.id) || node.id <= 0 || nodesById.has(node.id)) continue;
    node.radius = world.radius;
    node.mass = finitePositive(node.mass, physics.nodeMass);
    node.color = Number.isInteger(node.color) && node.color >= 0 && node.color < GAME_CONFIG.colorCount ? node.color : 0;
    node.vx = Number.isFinite(node.vx) ? Math.max(-maxSpeed, Math.min(maxSpeed, node.vx)) : 0;
    node.vy = Number.isFinite(node.vy) ? Math.max(-maxSpeed, Math.min(maxSpeed, node.vy)) : 0;
    const minX = node.radius;
    const maxX = Math.max(minX, width - node.radius);
    const minY = node.radius;
    const maxY = Math.max(minY, height - node.radius);
    node.x = Number.isFinite(node.x) ? Math.max(minX, Math.min(maxX, node.x)) : (minX + maxX) / 2;
    node.y = Number.isFinite(node.y) ? Math.max(minY, Math.min(maxY, node.y)) : (minY + maxY) / 2;
    node.links = [];
    nodesById.set(node.id, node);
    nodes.push(node);
  }
  world.nodes = nodes;

  const springs: Spring[] = [];
  const springIds = new Set<number>();
  const endpointPairs = new Set<string>();
  for (const spring of Array.isArray(world.springs) ? world.springs : []) {
    if (!Number.isSafeInteger(spring.id) || spring.id <= 0 || springIds.has(spring.id)) continue;
    if (spring.a === spring.b || !nodesById.has(spring.a) || !nodesById.has(spring.b)) continue;
    const a = Math.min(spring.a, spring.b);
    const b = Math.max(spring.a, spring.b);
    const pair = `${a}:${b}`;
    if (endpointPairs.has(pair)) continue;
    spring.restLength = clampRestLength(
      world,
      Number.isFinite(spring.restLength) ? spring.restLength : physics.restPreferredFactor * world.radius,
      physics,
    );
    spring.stiffness = finitePositive(spring.stiffness, physics.springStiffness);
    spring.damping = finiteNonNegative(spring.damping, physics.springDamping);
    springs.push(spring);
    springIds.add(spring.id);
    endpointPairs.add(pair);
    nodesById.get(spring.a)?.links.push(spring.b);
    nodesById.get(spring.b)?.links.push(spring.a);
  }
  world.springs = springs;

  const maxNodeId = nodes.reduce((max, node) => Math.max(max, node.id), 0);
  const maxSpringId = springs.reduce((max, spring) => Math.max(max, spring.id), 0);
  world.nextNodeId = Math.max(maxNodeId + 1, finiteNonNegativeInteger(world.nextNodeId, 1));
  world.nextSpringId = Math.max(maxSpringId + 1, finiteNonNegativeInteger(world.nextSpringId, 1));

  if (!world.drag || !nodesById.has(world.drag.nodeId)) {
    world.drag = null;
  } else {
    const node = nodesById.get(world.drag.nodeId)!;
    world.drag.targetX = Number.isFinite(world.drag.targetX) ? world.drag.targetX : node.x;
    world.drag.targetY = Number.isFinite(world.drag.targetY) ? world.drag.targetY : node.y;
    world.drag.vx = Number.isFinite(world.drag.vx) ? Math.max(-maxSpeed, Math.min(maxSpeed, world.drag.vx)) : 0;
    world.drag.vy = Number.isFinite(world.drag.vy) ? Math.max(-maxSpeed, Math.min(maxSpeed, world.drag.vy)) : 0;
  }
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
  const safeLength = Number.isFinite(length) ? length : world.radius * physics.restPreferredFactor;
  return Math.max(min, Math.min(max, safeLength));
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
