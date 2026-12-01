import { GAME_CONFIG, type PhysicsConfig } from '../../constants/gameConfig';
import type { World } from '../types/game.types';
import { repairWorld, worldNeedsRepair } from '../state/World';
import { applyBoundaryForces, applyRepulsion, clampNodeToBounds, clampPoint } from './Collision';
import { applySpringForces } from './Spring';

/**
 * Fixed-timestep spring/mass simulation.
 *
 * - Semi-implicit (symplectic) Euler integration at a fixed step (120 Hz)
 * - Accumulator decouples simulation from render framerate
 * - Grabbed node is kinematic: it follows the finger exactly and its
 *   smoothed velocity is handed to the physics on release
 */
export class PhysicsEngine {
  private accumulator = 0;
  private fx = new Float64Array(64);
  private fy = new Float64Array(64);
  private indexOf = new Map<number, number>();
  private validatedWorld: World | null = null;

  constructor(private readonly cfg: PhysicsConfig = GAME_CONFIG.physics) {}

  reset(): void {
    this.accumulator = 0;
  }

  /**
   * Advances the world by a (variable) frame delta using fixed sub steps.
   * `onStep` is called after every fixed step (for match detection etc.).
   * Returns the number of fixed steps that were run.
   */
  advance(world: World, frameDt: number, onStep?: (h: number) => void): number {
    const h = this.cfg.fixedDt;
    if (!Number.isFinite(frameDt) || frameDt <= 0) return 0;
    if (this.validatedWorld !== world) {
      if (worldNeedsRepair(world)) repairWorld(world, this.cfg);
      this.validatedWorld = world;
    }
    this.accumulator += Math.min(frameDt, this.cfg.maxFrameDt);
    let steps = 0;
    while (this.accumulator >= h && steps < this.cfg.maxSubSteps) {
      this.step(world, h);
      onStep?.(h);
      this.accumulator -= h;
      steps++;
    }
    if (steps >= this.cfg.maxSubSteps) this.accumulator = 0;
    return steps;
  }

  /** One fixed physics step. */
  step(world: World, h: number): void {
    if (this.validatedWorld !== world) {
      if (worldNeedsRepair(world)) repairWorld(world, this.cfg);
      this.validatedWorld = world;
    }
    const cfg = this.cfg;
    const nodes = world.nodes;
    const n = nodes.length;
    const maxSpeed = Number.isFinite(cfg.maxSpeed) && cfg.maxSpeed > 0 ? cfg.maxSpeed : 1700;
    if (this.fx.length < n) {
      this.fx = new Float64Array(n * 2);
      this.fy = new Float64Array(n * 2);
    }
    const fx = this.fx;
    const fy = this.fy;
    fx.fill(0, 0, n);
    fy.fill(0, 0, n);

    const indexOf = this.indexOf;
    indexOf.clear();
    for (let i = 0; i < n; i++) indexOf.set(nodes[i].id, i);

    // Kinematic grabbed node: snap to finger, estimate velocity.
    const drag = world.drag;
    let dragIndex = -1;
    if (drag) {
      const di = indexOf.get(drag.nodeId);
      if (di === undefined) {
        world.drag = null;
      } else {
        dragIndex = di;
        const node = nodes[di];
        const p = clampPoint(drag.targetX, drag.targetY, node.radius, world.bounds);
        const instVx = (p.x - node.x) / h;
        const instVy = (p.y - node.y) / h;
        const alpha = 0.22;
        drag.vx = Math.max(-maxSpeed, Math.min(maxSpeed, drag.vx + (instVx - drag.vx) * alpha));
        drag.vy = Math.max(-maxSpeed, Math.min(maxSpeed, drag.vy + (instVy - drag.vy) * alpha));
        node.x = p.x;
        node.y = p.y;
        node.vx = drag.vx;
        node.vy = drag.vy;
      }
    }

    applySpringForces(world.springs, nodes, indexOf, fx, fy, h, cfg, world.radius);
    applyRepulsion(nodes, fx, fy, cfg);
    applyBoundaryForces(nodes, world.bounds, fx, fy, cfg);

    const dragFactor = Math.exp(-cfg.airDrag * h);
    for (let i = 0; i < n; i++) {
      if (i === dragIndex) continue;
      const node = nodes[i];
      const invM = 1 / node.mass;
      let vx = (node.vx + fx[i] * invM * h) * dragFactor;
      let vy = (node.vy + fy[i] * invM * h) * dragFactor;
      const sp2 = vx * vx + vy * vy;
      if (sp2 > maxSpeed * maxSpeed) {
        const k = maxSpeed / Math.sqrt(sp2);
        vx *= k;
        vy *= k;
      }
      node.vx = vx;
      node.vy = vy;
      node.x += vx * h;
      node.y += vy * h;
      clampNodeToBounds(node, world.bounds, cfg.wallRestitution);
    }
  }

  /** Highest speed of all non-grabbed nodes (dp/s). */
  static maxSpeed(world: World): number {
    let max = 0;
    const dragId = world.drag?.nodeId;
    for (const n of world.nodes) {
      if (n.id === dragId) continue;
      if (!Number.isFinite(n.vx) || !Number.isFinite(n.vy)) continue;
      const s = n.vx * n.vx + n.vy * n.vy;
      if (s > max) max = s;
    }
    return Math.sqrt(max);
  }

  /** Releases the grabbed node, handing over the (clamped) throw velocity. */
  static release(world: World, maxThrowSpeed: number): void {
    const drag = world.drag;
    if (!drag) return;
    const node = world.nodes.find((n) => n.id === drag.nodeId);
    if (node) {
      let vx = Number.isFinite(drag.vx) ? drag.vx : 0;
      let vy = Number.isFinite(drag.vy) ? drag.vy : 0;
      const sp = Math.hypot(vx, vy);
      if (Number.isFinite(maxThrowSpeed) && maxThrowSpeed > 0 && sp > maxThrowSpeed) {
        vx *= maxThrowSpeed / sp;
        vy *= maxThrowSpeed / sp;
      }
      node.vx = vx;
      node.vy = vy;
    }
    world.drag = null;
  }
}
