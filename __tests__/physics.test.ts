import { GAME_CONFIG } from '../src/constants/gameConfig';
import { PhysicsEngine } from '../src/game/physics/PhysicsEngine';
import { springEnergy } from '../src/game/physics/Spring';
import { createInitialWorld } from '../src/game/mechanics/NetworkFactory';
import { createRng } from '../src/game/utils/random';
import { BOUNDS, R, buildWorld } from './helpers';

const noCreep = { ...GAME_CONFIG.physics, creepRate: 0 };

function simulate(engine: PhysicsEngine, world: Parameters<PhysicsEngine['step']>[0], seconds: number, fps = 60) {
  for (let i = 0; i < seconds * fps; i++) engine.advance(world, 1 / fps);
}

describe('physics', () => {
  it('a stretched spring pulls nodes back towards the rest length', () => {
    const world = buildWorld([[100, 200, 0], [250, 200, 1]], [[0, 1, 60]]);
    const engine = new PhysicsEngine(noCreep);
    simulate(engine, world, 4);
    const [a, b] = world.nodes;
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(60, 0);
  });

  it('pulling one node moves its neighbours (the network reacts)', () => {
    const world = buildWorld([[100, 200, 0], [160, 200, 1], [220, 200, 2]], [[0, 1, 60], [1, 2, 60]]);
    const engine = new PhysicsEngine(noCreep);
    const third = world.nodes[2];
    const before = third.x;
    world.drag = { nodeId: world.nodes[0].id, targetX: 40, targetY: 200, vx: 0, vy: 0 };
    simulate(engine, world, 1);
    expect(third.x).toBeLessThan(before - 20);
  });

  it('energy decays: the network comes to rest', () => {
    const world = buildWorld([[100, 200, 0], [200, 200, 1], [150, 300, 2]], [[0, 1, 60], [1, 2, 60], [0, 2, 60]]);
    const engine = new PhysicsEngine(GAME_CONFIG.physics);
    world.nodes[0].vx = 900;
    world.nodes[1].vy = -700;
    simulate(engine, world, 6);
    expect(PhysicsEngine.maxSpeed(world)).toBeLessThan(1);
    expect(springEnergy(world.springs, world.nodes)).toBeLessThan(1);
  });

  it('separates overlapping nodes', () => {
    const world = buildWorld([[150, 200, 0], [155, 200, 1]]);
    const engine = new PhysicsEngine(GAME_CONFIG.physics);
    simulate(engine, world, 1);
    const [a, b] = world.nodes;
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(2 * R - 1);
  });

  it('keeps nodes inside the board even when thrown hard', () => {
    const { world } = createInitialWorld(BOUNDS, createRng(7));
    const engine = new PhysicsEngine(GAME_CONFIG.physics);
    const rng = createRng(3);
    for (let round = 0; round < 10; round++) {
      for (const n of world.nodes) {
        n.vx = (rng() - 0.5) * 6000;
        n.vy = (rng() - 0.5) * 6000;
      }
      for (let i = 0; i < 120; i++) {
        engine.advance(world, 1 / 60);
        for (const n of world.nodes) {
          expect(n.x).toBeGreaterThanOrEqual(n.radius - 1e-9);
          expect(n.x).toBeLessThanOrEqual(BOUNDS.width - n.radius + 1e-9);
          expect(n.y).toBeGreaterThanOrEqual(n.radius - 1e-9);
          expect(n.y).toBeLessThanOrEqual(BOUNDS.height - n.radius + 1e-9);
          expect(Number.isFinite(n.x) && Number.isFinite(n.y)).toBe(true);
        }
      }
    }
  });

  it('a dragged node is clamped to the board as well', () => {
    const world = buildWorld([[100, 200, 0], [160, 200, 1]], [[0, 1, 60]]);
    const engine = new PhysicsEngine(GAME_CONFIG.physics);
    world.drag = { nodeId: world.nodes[0].id, targetX: -500, targetY: 9999, vx: 0, vy: 0 };
    simulate(engine, world, 0.5);
    expect(world.nodes[0].x).toBe(R);
    expect(world.nodes[0].y).toBe(BOUNDS.height - R);
  });

  it('is stable with an irregular frame rate', () => {
    const { world } = createInitialWorld(BOUNDS, createRng(11));
    const engine = new PhysicsEngine(GAME_CONFIG.physics);
    world.nodes[0].vx = 1500;
    const rng = createRng(5);
    for (let i = 0; i < 600; i++) engine.advance(world, (4 + rng() * 60) / 1000);
    for (const n of world.nodes) expect(Number.isFinite(n.vx)).toBe(true);
    expect(PhysicsEngine.maxSpeed(world)).toBeLessThan(5);
  });

  it('the initial network starts connected and at rest', () => {
    const { world } = createInitialWorld(BOUNDS, createRng(1));
    expect(world.nodes).toHaveLength(GAME_CONFIG.startNodes);
    const engine = new PhysicsEngine(GAME_CONFIG.physics);
    const before = world.nodes.map((n) => [n.x, n.y]);
    simulate(engine, world, 1);
    world.nodes.forEach((n, i) => {
      expect(Math.hypot(n.x - before[i][0], n.y - before[i][1])).toBeLessThan(R);
    });
  });
});
