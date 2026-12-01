import { GAME_CONFIG } from '../src/constants/gameConfig';
import { getWarningLevel, isCapacityReached, spawnCountFor } from '../src/game/mechanics/GameOverSystem';
import { ColorBag, findSpawnPosition } from '../src/game/mechanics/SpawnSystem';
import { GameController } from '../src/game/state/GameController';
import { isConnected } from '../src/game/state/World';
import { createRng } from '../src/game/utils/random';
import type { GameNode, GameSummary } from '../src/game/types/game.types';
import { BOUNDS, R, buildWorld, fillerNodes, run, settle, type NodeSpec } from './helpers';

/**
 * 12 filler nodes (grid, colours 1-3) + an aqua pair B-C and a lone aqua A.
 */
function scenario() {
  const filler = fillerNodes(12);
  const nodes: NodeSpec[] = [...filler, [60, 250, 0], [190, 250, 0], [190 + 2.8 * R, 250, 0]];
  const links: [number, number, number?][] = [];
  for (let i = 0; i < 12; i++) {
    if (i % 4 !== 3) links.push([i, i + 1]);
    if (i + 4 < 12) links.push([i, i + 4]);
  }
  const A = 12;
  const B = 13;
  const C = 14;
  links.push([A, 8], [B, 10], [B, C, 2.8 * R], [C, 11]);
  const world = buildWorld(nodes, links);
  const c = new GameController({ bounds: BOUNDS, world, seed: 42 });
  return { c, world, A: world.nodes[A], B: world.nodes[B], C: world.nodes[C] };
}

function path(c: GameController, points: [number, number][], framesPerSegment = 20) {
  for (let s = 1; s < points.length; s++) {
    const [x0, y0] = points[s - 1];
    const [x1, y1] = points[s];
    for (let i = 1; i <= framesPerSegment; i++) {
      const t = i / framesPerSegment;
      c.dragTo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
      c.update(1 / 60);
    }
  }
}

/** Drags lone aqua A into the "socket" below the B-C pair → triple. */
function playMatchingMove(c: GameController, A: GameNode, B: GameNode, C: GameNode) {
  expect(c.grab(A.x, A.y)).toBe(true);
  path(c, [
    [A.x, A.y],
    [(B.x + C.x) / 2, 340],
  ]);
  // aim at a point ~2.1 R away from both B and C (contact, but no overlap)
  const mx = (B.x + C.x) / 2;
  const my = (B.y + C.y) / 2;
  const half = Math.hypot(C.x - B.x, C.y - B.y) / 2;
  let nx = -(C.y - B.y);
  let ny = C.x - B.x;
  const len = Math.hypot(nx, ny);
  nx /= len;
  ny /= len;
  if (ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const h = Math.sqrt((2.15 * R) ** 2 - half ** 2);
  path(c, [
    [(B.x + C.x) / 2, 340],
    [mx + nx * h, my + ny * h],
  ]);
  run(c, 0.2);
  // Merge on release: the triple only resolves here.
  c.release();
}

describe('GameController – moves, spawning, scoring', () => {
  it('starts idle, connected and inside the board', () => {
    const c = new GameController({ bounds: BOUNDS, seed: 1 });
    expect(c.phase).toBe('idle');
    expect(c.nodeCount).toBe(GAME_CONFIG.startNodes);
    expect(isConnected(c.world)).toBe(true);
    expect(c.score).toBe(0);
  });

  it('a successful move removes the group, scores once, then spawns 2 nodes', () => {
    const { c, A, B, C } = scenario();
    const start = c.nodeCount; // 15
    const scores: number[] = [];
    c.events.onScore = (e) => scores.push(e.points);

    playMatchingMove(c, A, B, C);
    expect(c.score).toBe(30);
    expect(c.combinations).toBe(1);
    expect(c.nodeCount).toBe(start - 3);

    settle(c);
    expect(c.phase).toBe('idle');
    expect(c.moves).toBe(1);
    expect(c.nodeCount).toBe(start - 3 + 2);
    expect(scores).toEqual([30]);

    // more simulation never counts the same group again
    run(c, 2);
    expect(c.score).toBe(30);
    expect(c.combinations).toBe(1);
    expect(isConnected(c.world)).toBe(true);
  });

  it('a move without combination spawns 2 nodes', () => {
    const { c, world } = scenario();
    const start = c.nodeCount;
    const n = world.nodes[0];
    expect(c.grab(n.x, n.y)).toBe(true);
    path(c, [
      [n.x, n.y],
      [n.x + 25, n.y + 20],
    ]);
    c.release();
    settle(c);
    expect(c.score).toBe(0);
    expect(c.moves).toBe(1);
    expect(c.nodeCount).toBe(start + 2);
  });

  it('spawned nodes are connected, inside the board and not on top of others', () => {
    const { c, world } = scenario();
    const before = new Set(world.nodes.map((n) => n.id));
    const n = world.nodes[5];
    const releaseX = n.x - 20;
    const releaseY = n.y + 30;
    c.grab(n.x, n.y);
    path(c, [
      [n.x, n.y],
      [releaseX, releaseY],
    ]);
    c.release();
    settle(c);
    const spawned = world.nodes.filter((x) => !before.has(x.id));
    expect(spawned).toHaveLength(2);
    expect(isConnected(world)).toBe(true);
    for (const s of spawned) {
      expect(s.links.length).toBeGreaterThanOrEqual(1);
      expect(s.links.length).toBeLessThanOrEqual(2 + 1);
      expect(s.x).toBeGreaterThanOrEqual(s.radius);
      expect(s.x).toBeLessThanOrEqual(BOUNDS.width - s.radius);
      expect(s.y).toBeGreaterThanOrEqual(s.radius);
      expect(s.y).toBeLessThanOrEqual(BOUNDS.height - s.radius);
      expect(Math.hypot(s.x - releaseX, s.y - releaseY)).toBeGreaterThanOrEqual(
        s.radius * GAME_CONFIG.spawn.fingerClearanceFactor,
      );
    }
  });

  it('a tap without dragging is not a move', () => {
    const { c, world } = scenario();
    const start = c.nodeCount;
    const n = world.nodes[3];
    c.grab(n.x, n.y);
    c.dragTo(n.x + 2, n.y + 1);
    c.release();
    run(c, 3);
    expect(c.moves).toBe(0);
    expect(c.nodeCount).toBe(start);
  });

  it('grab picks the node nearest to the touch point', () => {
    const world = buildWorld([
      [100, 100, 0],
      [100 + 2.2 * R, 100, 1],
    ]);
    const c = new GameController({ bounds: BOUNDS, world, seed: 1 });
    expect(c.pickNode(100 + 1.3 * R, 100)?.color).toBe(1);
    expect(c.pickNode(100 + 0.9 * R, 100)?.color).toBe(0);
    expect(c.pickNode(300, 400)).toBeNull();
  });

  it('simultaneous groups give a combo x1 + x2 and are counted once', () => {
    const T = 2 * R + 2;
    const world = buildWorld(
      [
        [60, 100, 0],
        [60 + T, 100, 0],
        [60 + 2 * T, 100, 0],
        [60, 400, 3],
        [60 + T, 400, 3],
        [60 + 2 * T, 400, 3],
        [300, 250, 1],
      ],
      [
        [0, 1],
        [1, 2],
        [3, 4],
        [4, 5],
        [2, 6],
        [5, 6],
      ],
    );
    const c = new GameController({ bounds: BOUNDS, world, seed: 3 });
    const combos: number[] = [];
    c.events.onCombo = (m) => combos.push(m);
    run(c, 0.1);
    // Two triples already touching at start resolve immediately (no drag):
    // 30×1 + 30×2 = 90.
    expect(c.score).toBe(30 * 1 + 30 * 2);
    expect(combos).toEqual([2]);
    expect(c.bestMultiplier).toBe(2);
    expect(c.nodeCount).toBe(1);
    settle(c);
    // chain reaction without a player move does not spawn nodes
    expect(c.moves).toBe(0);
    run(c, 1);
    expect(c.score).toBe(90);
  });
});

describe('GameController – game over', () => {
  function failedMove(c: GameController) {
    const n = c.world.nodes[0];
    expect(c.grab(n.x, n.y)).toBe(true);
    path(c, [
      [n.x, n.y],
      [n.x + 15, n.y + 10],
    ]);
    c.release();
    settle(c);
  }

  it('ends the round when the maximum node count is reached', () => {
    const c = new GameController({ bounds: { width: 400, height: 760 }, seed: 9, nodeCount: 28 });
    const summaries: GameSummary[] = [];
    c.events.onGameOver = (s) => summaries.push(s);
    failedMove(c);
    expect(c.nodeCount).toBe(GAME_CONFIG.maxNodes);
    expect(c.phase).toBe('over');
    expect(c.gameOverReason).toBe('capacity');
    expect(summaries).toHaveLength(1);
    expect(summaries[0].moves).toBe(1);
  });

  it('never spawns beyond the maximum', () => {
    const c = new GameController({ bounds: { width: 400, height: 760 }, seed: 4, nodeCount: 29 });
    failedMove(c);
    expect(c.nodeCount).toBe(GAME_CONFIG.maxNodes);
    expect(c.phase).toBe('over');
  });

  it('ends the round when there is no free space for new nodes', () => {
    const world = buildWorld(
      [
        [30, 30, 0],
        [90, 30, 1],
        [30, 90, 2],
        [90, 90, 3],
      ],
      [
        [0, 1],
        [1, 3],
        [3, 2],
        [2, 0],
      ],
      { width: 120, height: 120 },
    );
    const c = new GameController({ bounds: { width: 120, height: 120 }, world, seed: 2 });
    failedMove(c);
    expect(c.phase).toBe('over');
    expect(c.gameOverReason).toBe('no_space');
  });

  it('ignores input after game over and stops the simulation', () => {
    const c = new GameController({ bounds: { width: 400, height: 760 }, seed: 9, nodeCount: 28 });
    failedMove(c);
    expect(c.isOver).toBe(true);
    const n = c.world.nodes[0];
    expect(c.grab(n.x, n.y)).toBe(false);
    n.vx = 500;
    const x = n.x;
    run(c, 0.5);
    expect(n.x).toBe(x);
  });

  it('warning levels at 22 / 26 and capacity at 30', () => {
    expect(getWarningLevel(21)).toBe(0);
    expect(getWarningLevel(22)).toBe(1);
    expect(getWarningLevel(25)).toBe(1);
    expect(getWarningLevel(26)).toBe(2);
    expect(isCapacityReached(29)).toBe(false);
    expect(isCapacityReached(30)).toBe(true);
  });

  it('spawn count: 2 normally, capped at max, topped up when nearly empty', () => {
    expect(spawnCountFor(14, 1)).toBe(2);
    expect(spawnCountFor(29, 1)).toBe(1);
    expect(spawnCountFor(30, 1)).toBe(0);
    expect(spawnCountFor(1, 1)).toBe(GAME_CONFIG.minNodesFloor - 1);
  });

  it('spawn ramp: 3 nodes every 2nd move from startMove, always from fullMove', () => {
    const { startMove, fullMove } = GAME_CONFIG.spawnRamp;
    expect(spawnCountFor(10, startMove - 1)).toBe(2);
    expect(spawnCountFor(10, startMove)).toBe(3); // even -> ramp
    expect(spawnCountFor(10, startMove + 1)).toBe(2); // odd -> still 2
    expect(spawnCountFor(10, fullMove - 1)).toBe(2); // odd -> still 2
    expect(spawnCountFor(10, fullMove)).toBe(3); // from fullMove always 3
    expect(spawnCountFor(10, fullMove + 1)).toBe(3);
  });
});

describe('GameController – pause, restart, tutorial', () => {
  it('pause freezes the simulation, resume continues', () => {
    const { c, world } = scenario();
    const n = world.nodes[2];
    n.vx = 600;
    c.setPaused(true);
    const x = n.x;
    run(c, 1);
    expect(n.x).toBe(x);
    expect(c.grab(n.x, n.y)).toBe(false);
    c.setPaused(false);
    run(c, 0.2);
    expect(n.x).not.toBe(x);
  });

  it('a new controller is a fresh round', () => {
    const a = new GameController({ bounds: BOUNDS, seed: 1 });
    const b = new GameController({ bounds: BOUNDS, seed: 2 });
    expect(b.score).toBe(0);
    expect(b.moves).toBe(0);
    expect(b.nodeCount).toBe(GAME_CONFIG.startNodes);
    expect(a.world.nodes.map((n) => Math.round(n.x))).not.toEqual(b.world.nodes.map((n) => Math.round(n.x)));
  });

  it('tutorial: progresses on grab and does not spawn nodes', () => {
    const c = new GameController({ bounds: BOUNDS, seed: 5, tutorial: true });
    const steps: number[] = [];
    c.events.onTutorialStep = (s) => steps.push(s);
    expect(c.currentTutorialStep).toBe(0);
    expect(c.getRenderModel().hints).toHaveLength(1);
    const n = c.world.nodes.find((x) => x.color !== 0)!;
    c.grab(n.x, n.y);
    expect(c.currentTutorialStep).toBe(1);
    path(c, [
      [n.x, n.y],
      [n.x + 40, n.y + 40],
      [n.x, n.y + 80],
    ]);
    expect(c.currentTutorialStep).toBe(2);
    expect(c.getRenderModel().hints).toHaveLength(3);
    c.release();
    settle(c);
    expect(c.nodeCount).toBe(GAME_CONFIG.startNodes);
    c.completeTutorial();
    expect(c.currentTutorialStep).toBe(-1);
    expect(steps).toEqual([1, 2, -1]);
  });

  it('tutorial trio exists and does not match at the start', () => {
    for (let seed = 1; seed < 20; seed++) {
      const c = new GameController({ bounds: BOUNDS, seed, tutorial: true });
      run(c, 1);
      expect(c.score).toBe(0);
      expect(c.world.nodes.filter((n) => n.color === 0).length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('spawn system', () => {
  it('bag randomiser is fair', () => {
    const bag = new ColorBag(createRng(1), 4, 2);
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 80; i++) counts[bag.next()]++;
    expect(counts).toEqual([20, 20, 20, 20]);
  });

  it('finds no position on a full board', () => {
    const nodes = buildWorld([
      [30, 30, 0],
      [90, 30, 1],
      [30, 90, 2],
      [90, 90, 3],
    ]).nodes;
    const pos = findSpawnPosition(nodes, { width: 120, height: 120 }, createRng(1), {
      clearance: 2.8 * R,
      preferredGap: 3.6 * R,
      candidates: 200,
      margin: 1.6 * R,
    });
    expect(pos).toBeNull();
  });

  it('keeps clearance to existing nodes', () => {
    const world = buildWorld(fillerNodes(12));
    const rng = createRng(8);
    for (let i = 0; i < 50; i++) {
      const pos = findSpawnPosition(world.nodes, BOUNDS, rng, {
        clearance: 2.8 * R,
        preferredGap: 3.6 * R,
        candidates: 90,
        margin: 1.6 * R,
      });
      expect(pos).not.toBeNull();
      for (const n of world.nodes) expect(Math.hypot(n.x - pos!.x, n.y - pos!.y)).toBeGreaterThanOrEqual(2.8 * R);
    }
  });
});
