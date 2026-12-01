import type { PhysicsConfig } from '../../constants/gameConfig';
import type { GameNode, Spring } from '../types/game.types';

/**
 * Hooke spring with damping along the spring axis:
 *   F = -k * (currentDistance - restLength) - c * (relative velocity along axis)
 * with a softer k while the spring is compressed (elastic cord feel).
 *
 * Forces are accumulated into fx/fy (indexed like `nodes`).
 * Also applies slow plasticity ("creep") of the rest length.
 */
export function applySpringForces(
  springs: Spring[],
  nodes: GameNode[],
  indexOf: Map<number, number>,
  fx: Float64Array,
  fy: Float64Array,
  dt: number,
  cfg: PhysicsConfig,
  radius: number,
): void {
  const creepAlpha = 1 - Math.exp(-cfg.creepRate * dt);
  const restMin = radius * cfg.restMinFactor;
  const restMax = radius * cfg.restMaxFactor;

  for (let i = 0; i < springs.length; i++) {
    const s = springs[i];
    const ia = indexOf.get(s.a);
    const ib = indexOf.get(s.b);
    if (ia === undefined || ib === undefined) continue;
    const a = nodes[ia];
    const b = nodes[ib];
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1e-6) {
      // Degenerate: nudge apart in a deterministic direction.
      dx = 1e-3;
      dy = 0;
      d = 1e-3;
    }
    const ux = dx / d;
    const uy = dy / d;
    const stretch = d - s.restLength;
    const relV = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
    const k = stretch < 0 ? s.stiffness * cfg.compressionFactor : s.stiffness;
    const f = k * stretch + s.damping * relV;
    fx[ia] += f * ux;
    fy[ia] += f * uy;
    fx[ib] -= f * ux;
    fy[ib] -= f * uy;

    // Plasticity: rest length drifts slowly towards the current length.
    if (creepAlpha > 0) {
      const next = s.restLength + (d - s.restLength) * creepAlpha;
      s.restLength = next < restMin ? restMin : next > restMax ? restMax : next;
    }
  }
}

/** Potential energy stored in a set of springs (used by tests / debugging). */
export function springEnergy(springs: Spring[], nodes: GameNode[]): number {
  const byId = new Map<number, GameNode>();
  for (const n of nodes) byId.set(n.id, n);
  let e = 0;
  for (const s of springs) {
    const a = byId.get(s.a);
    const b = byId.get(s.b);
    if (!a || !b) continue;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    e += 0.5 * s.stiffness * (d - s.restLength) ** 2;
  }
  return e;
}
