import { GAME_CONFIG } from '../src/constants/gameConfig';
import { GameController } from '../src/game/state/GameController';
import { PhysicsEngine } from '../src/game/physics/PhysicsEngine';
import { createWorld, addNode } from '../src/game/state/World';
import { BOUNDS, buildWorld, run, settle } from './helpers';

function expectFiniteWorld(world: ReturnType<typeof createWorld>): void {
  const ids = new Set<number>();
  for (const node of world.nodes) {
    expect(Number.isFinite(node.id)).toBe(true);
    expect(ids.has(node.id)).toBe(false);
    ids.add(node.id);
    expect(Number.isFinite(node.x)).toBe(true);
    expect(Number.isFinite(node.y)).toBe(true);
    expect(Number.isFinite(node.vx)).toBe(true);
    expect(Number.isFinite(node.vy)).toBe(true);
    expect(node.radius).toBeGreaterThan(0);
    expect(node.mass).toBeGreaterThan(0);
  }
  const nodeIds = new Set(world.nodes.map((node) => node.id));
  for (const spring of world.springs) {
    expect(nodeIds.has(spring.a)).toBe(true);
    expect(nodeIds.has(spring.b)).toBe(true);
    expect(spring.a).not.toBe(spring.b);
    expect(Number.isFinite(spring.restLength)).toBe(true);
    expect(Number.isFinite(spring.stiffness)).toBe(true);
    expect(Number.isFinite(spring.damping)).toBe(true);
  }
}

describe('robustness', () => {
  it('ignores invalid frame deltas without poisoning the physics accumulator', () => {
    const world = buildWorld([[100, 100, 0], [180, 100, 1]]);
    const engine = new PhysicsEngine();
    expect(engine.advance(world, Number.NaN)).toBe(0);
    expect(engine.advance(world, Number.POSITIVE_INFINITY)).toBe(0);
    expect(engine.advance(world, 1 / 60)).toBeGreaterThan(0);
    expectFiniteWorld(world);
  });

  it('repairs malformed nodes, springs and links before simulation', () => {
    const world = buildWorld([[100, 100, 0], [180, 100, 1]], [[0, 1]]);
    const first = world.nodes[0];
    first.x = Number.NaN;
    first.vx = Number.POSITIVE_INFINITY;
    first.mass = 0;
    first.radius = Number.NaN;
    first.links = [999999];
    world.nodes.push({ ...first, id: first.id, x: 20, y: 20, links: [] });
    world.springs.push({ id: 1, a: first.id, b: 999999, restLength: Number.NaN, stiffness: Number.NaN, damping: Number.NaN });

    const controller = new GameController({ bounds: BOUNDS, world, seed: 1 });
    controller.update(1 / 60);
    expectFiniteWorld(world);
    expect(world.nodes).toHaveLength(2);
    expect(world.springs).toHaveLength(1);
  });

  it('stays finite with heavily overlapping nodes and extreme drag input', () => {
    const world = createWorld(BOUNDS, 16);
    for (let i = 0; i < GAME_CONFIG.maxNodes; i++) addNode(world, 180, 280, (i % 4) as 0 | 1 | 2 | 3);
    const controller = new GameController({ bounds: BOUNDS, world, seed: 2 });
    const node = world.nodes[0];
    expect(controller.grab(node.x, node.y)).toBe(true);
    controller.dragTo(Number.POSITIVE_INFINITY, Number.NaN);
    controller.update(Number.NaN);
    controller.dragTo(-1e12, 1e12);
    controller.update(1 / 60);
    controller.release();
    run(controller, 0.5);
    expectFiniteWorld(world);
  });

  it('rejects a second grab and invalid resize while preserving the active drag', () => {
    const world = buildWorld([[100, 100, 0], [200, 100, 1]], [[0, 1]]);
    const controller = new GameController({ bounds: BOUNDS, world, seed: 3 });
    expect(controller.grab(100, 100)).toBe(true);
    expect(controller.grab(200, 100)).toBe(false);
    expect(controller.phase).toBe('dragging');
    controller.dragTo(Number.NaN, 200);
    controller.resize({ width: Number.NaN, height: Number.POSITIVE_INFINITY });
    controller.update(1 / 60);
    expect(controller.phase).toBe('dragging');
    controller.release();
    settle(controller);
    expectFiniteWorld(world);
  });

  it('ignores input after game over and remains stable through repeated updates', () => {
    const controller = new GameController({ bounds: { width: 400, height: 760 }, seed: 4, nodeCount: 29 });
    const node = controller.world.nodes[0];
    expect(controller.grab(node.x, node.y)).toBe(true);
    controller.dragTo(node.x + 20, node.y + 20);
    controller.release();
    settle(controller);
    if (!controller.isOver) {
      for (let i = 0; i < 40; i++) {
        controller.grab(controller.world.nodes[0].x, controller.world.nodes[0].y);
        controller.dragTo(controller.world.nodes[0].x + 20, controller.world.nodes[0].y + 10);
        controller.release();
        settle(controller);
      }
    }
    expect(controller.grab(0, 0)).toBe(false);
    for (let i = 0; i < 100; i++) controller.update(1 / 60);
    expectFiniteWorld(controller.world);
  });
});
