import { GAME_CONFIG } from '../src/constants/gameConfig';
import { NODE_COLORS } from '../src/constants/colors';
import { findSpawnPosition, ColorBag, spawnNodes } from '../src/game/mechanics/SpawnSystem';
import { createInitialWorld } from '../src/game/mechanics/NetworkFactory';
import { GameController } from '../src/game/state/GameController';
import { createRng } from '../src/game/utils/random';
import type { NodeSpec } from './helpers';
import { BOUNDS, R, buildWorld, fillerNodes, run, settle } from './helpers';

const TOUCH = 2 * R + 2; // in contact (<= 2R + tol, tol = 0.5R = 8)

/** Drags a grabbed node from its current spot to (x,y) over `frames`, no release. */
function dragControllerTo(c: GameController, x0: number, y0: number, x1: number, y1: number, frames = 24) {
  for (let i = 1; i <= frames; i++) {
    const t = i / frames;
    c.dragTo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    c.update(1 / 60);
  }
}

describe('rollback to the simple version', () => {
  it('has exactly four colours and never spawns a 5th colour or a blocker', () => {
    expect(NODE_COLORS).toHaveLength(4);
    expect(GAME_CONFIG.colorCount).toBe(4);

    // Spawn a great many nodes (clearing the board between spawns) and check
    // every colour stays in 0..3 and no node is ever a "blocker".
    const world = createInitialWorld(BOUNDS, createRng(3)).world;
    const bag = new ColorBag(createRng(3), GAME_CONFIG.colorCount, 2);
    const rng = createRng(9);
    let spawned = 0;
    for (let round = 0; round < 60; round++) {
      spawnNodes(world, 2, { rng, bag, assistProbability: 0.3, linksPerNode: 1, cfg: GAME_CONFIG });
      for (const n of world.nodes) {
        expect(n.color).toBeGreaterThanOrEqual(0);
        expect(n.color).toBeLessThanOrEqual(3);
        expect((n as { blocker?: boolean }).blocker).toBeUndefined();
        spawned++;
      }
      // keep the board from filling up: drop all but 6 nodes
      world.nodes = world.nodes.slice(0, 6);
      world.springs = world.springs.filter((s) => world.nodes.some((n) => n.id === s.a) && world.nodes.some((n) => n.id === s.b));
    }
    expect(spawned).toBeGreaterThan(300);
  });

  it('never breaks the grip while dragging, even at 5x stretch', () => {
    const world = buildWorld([[100, 200, 0], [140, 200, 0]], [[0, 1, 40]]);
    const c = new GameController({ bounds: BOUNDS, world, seed: 1 });
    expect(c.grab(100, 200)).toBe(true);
    // drag the grabbed node far away (well beyond 5x the 40 rest length)
    dragControllerTo(c, 100, 200, 300, 520, 40);
    run(c, 0.5);
    expect(c.phase).toBe('dragging');
    expect(c.world.drag).not.toBeNull();
  });
  // Storage migration is covered in storage.test.ts (AsyncStorage mock lives there).
});

describe('merge on release', () => {
  // Aqua pair B-C at y=200; its lower socket sits ~29 dp below. The lone aqua A
  // starts *below* that socket and is dragged straight up into it, so it never
  // ploughs through the pair (which repulsion would shove apart).
  const SOCKET_X = 166;
  const SOCKET_Y = 200 + Math.sqrt((2.1 * R) ** 2 - R ** 2); // ~229.5

  /** An aqua pair B-C with lone aqua A below the socket, plus some filler. */
  function tripleScenario() {
    const filler = fillerNodes(8);
    const B: NodeSpec = [150, 200, 0];
    const C: NodeSpec = [150 + 2 * R, 200, 0];
    const A: NodeSpec = [SOCKET_X, 300, 0];
    const nodes: NodeSpec[] = [...filler, B, C, A];
    const world = buildWorld(nodes, [[filler.length, filler.length + 1, 2 * R]]);
    const c = new GameController({ bounds: BOUNDS, world, seed: 7 });
    return { c, world, aIdx: filler.length + 2 };
  }

  it('a 3-group with the dragged node does NOT clear while dragging, but clears on release', () => {
    const { c, world, aIdx } = tripleScenario();
    const A = world.nodes[aIdx];
    expect(c.grab(A.x, A.y)).toBe(true);
    dragControllerTo(c, A.x, A.y, SOCKET_X, SOCKET_Y, 24);
    run(c, 0.2);
    // Still dragging: nothing resolved yet.
    expect(c.phase).toBe('dragging');
    expect(c.score).toBe(0);
    expect(c.previewGroupSize).toBe(3);
    // Release: the triple resolves immediately.
    c.release();
    expect(c.score).toBe(30);
    expect(c.combinations).toBe(1);
  });

  it('bridging two same-colour pairs makes a single 5-group worth 100', () => {
    // Two aqua pairs with a gap; the aqua bridge node A is placed in the centre
    // so it touches all four at once. Grabbing it (merge on release) keeps the
    // 5-group from clearing until release.
    const nodes: NodeSpec[] = [
      [140, 180, 0],
      [140, 214, 0],
      [200, 180, 0],
      [200, 214, 0],
      [170, 197, 0], // bridge node A, already touching all four
      [60, 60, 1],
      [90, 60, 2],
    ];
    const world = buildWorld(nodes);
    const c = new GameController({ bounds: BOUNDS, world, seed: 2 });
    const A = world.nodes[4];
    expect(c.grab(A.x, A.y)).toBe(true);
    run(c, 0.1);
    expect(c.phase).toBe('dragging');
    expect(c.score).toBe(0); // nothing clears while held
    expect(c.previewGroupSize).toBe(5);
    const groups: number[] = [];
    c.events.onScore = (e) => groups.push(e.size);
    c.release();
    expect(groups).toEqual([5]);
    expect(c.score).toBe(100);
    expect(c.combinations).toBe(1);
  });

  it('a group without the dragged node waits for release, then both clear as a combo', () => {
    // A static aqua triple T (already touching) that must NOT clear mid-drag,
    // plus a violet pair the player bridges with a violet node from below.
    const sy = 320 + Math.sqrt((2.1 * R) ** 2 - R ** 2);
    const nodes: NodeSpec[] = [
      [60, 100, 0],
      [60 + TOUCH, 100, 0],
      [60 + 2 * TOUCH, 100, 0], // aqua triple T (touching)
      [160, 320, 1],
      [160 + 2 * R, 320, 1], // violet pair
      [176, 420, 1], // violet A below the socket
    ];
    const world = buildWorld(nodes);
    const c = new GameController({ bounds: BOUNDS, world, seed: 4 });
    const A = world.nodes[5];
    const combos: number[] = [];
    c.events.onCombo = (m) => combos.push(m);
    expect(c.grab(A.x, A.y)).toBe(true);
    dragControllerTo(c, A.x, A.y, 176, sy, 24);
    run(c, 0.2);
    // The ready-made aqua triple has NOT cleared while dragging.
    expect(c.score).toBe(0);
    c.release();
    // Two triples resolve together: 30×1 + 30×2 = 90, combo reported ×2.
    expect(c.score).toBe(90);
    expect(c.combinations).toBe(2);
    expect(combos).toEqual([2]);
  });

  it('without a player move, matches resolve immediately (e.g. after a spawn)', () => {
    const nodes: NodeSpec[] = [[60, 100, 0], [60 + TOUCH, 100, 0], [60 + 2 * TOUCH, 100, 0], [300, 300, 1]];
    const world = buildWorld(nodes);
    const c = new GameController({ bounds: BOUNDS, world, seed: 1 });
    run(c, 0.1);
    expect(c.score).toBe(30);
    expect(c.moves).toBe(0);
  });

  it('a group resolved on release is never counted twice', () => {
    const { c, world, aIdx } = tripleScenario();
    const A = world.nodes[aIdx];
    c.grab(A.x, A.y);
    dragControllerTo(c, A.x, A.y, SOCKET_X, SOCKET_Y, 24);
    run(c, 0.2);
    c.release();
    expect(c.score).toBe(30);
    settle(c);
    run(c, 2);
    expect(c.score).toBe(30);
    expect(c.combinations).toBe(1);
  });
});

describe('merge preview', () => {
  it('reports the dragged group size and nothing below 3, and updates as nodes join/leave', () => {
    const socketY = 200 + Math.sqrt((2.1 * R) ** 2 - R ** 2);
    const nodes: NodeSpec[] = [[150, 200, 0], [150 + 2 * R, 200, 0], [166, 300, 0], [350, 60, 1]];
    const world = buildWorld(nodes);
    const c = new GameController({ bounds: BOUNDS, world, seed: 1 });
    const A = world.nodes[2];
    // Grab the lone node below the pair: preview below 3 → 0.
    expect(c.grab(A.x, A.y)).toBe(true);
    c.update(1 / 60);
    expect(c.previewGroupSize).toBe(0);
    // Drag it up into the socket: a node joins → preview becomes 3.
    dragControllerTo(c, A.x, A.y, 166, socketY, 24);
    run(c, 0.1);
    expect(c.previewGroupSize).toBe(3);
    // Drag back down and away: a node leaves → preview drops below 3 → 0.
    dragControllerTo(c, 166, socketY, 166, 360, 24);
    run(c, 0.1);
    expect(c.previewGroupSize).toBe(0);
  });
});

describe('spawn rules', () => {
  it('never spawns within 5 radii of the finger', () => {
    const world = buildWorld(fillerNodes(10));
    const rng = createRng(5);
    const finger = { x: 180, y: 280 };
    const fingerClearance = R * GAME_CONFIG.spawn.fingerClearanceFactor;
    for (let i = 0; i < 60; i++) {
      const pos = findSpawnPosition(world.nodes, BOUNDS, rng, {
        clearance: GAME_CONFIG.spawn.clearanceFactor * R,
        preferredGap: GAME_CONFIG.spawn.preferredGapFactor * R,
        candidates: 120,
        margin: GAME_CONFIG.spawn.edgeMarginFactor * R,
        finger,
        fingerClearance,
      });
      if (pos) expect(Math.hypot(pos.x - finger.x, pos.y - finger.y)).toBeGreaterThanOrEqual(fingerClearance);
    }
  });

  it('keeps a minimum stock of 4 (minNodesFloor)', () => {
    expect(GAME_CONFIG.minNodesFloor).toBe(4);
    // from 1 node a move tops up to the floor
    const world = buildWorld([[100, 100, 0]]);
    const bag = new ColorBag(createRng(1), 4, 2);
    const res = spawnNodes(world, 3, { rng: createRng(1), bag, assistProbability: 0, linksPerNode: 1, cfg: GAME_CONFIG });
    expect(res.failed).toBe(false);
    expect(world.nodes.length).toBe(4);
  });
});
