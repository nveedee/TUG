import type { PhysicsConfig } from '../../constants/gameConfig';
import type { Bounds, GameNode } from '../types/game.types';

/**
 * Soft collision: overlapping nodes push each other apart.
 * Only acts when nodes actually overlap (d < r1 + r2), so it never prevents
 * two nodes from *touching* – touching is what the matching system checks
 * (with its own, slightly larger contact distance).
 */
export function applyRepulsion(
  nodes: GameNode[],
  fx: Float64Array,
  fy: Float64Array,
  cfg: PhysicsConfig,
): void {
  const n = nodes.length;
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < n; j++) {
      const b = nodes[j];
      const minD = a.radius + b.radius;
      const dx = b.x - a.x;
      if (dx > minD || dx < -minD) continue;
      const dy = b.y - a.y;
      if (dy > minD || dy < -minD) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD) continue;
      let d = Math.sqrt(d2);
      let ux: number;
      let uy: number;
      if (d < 1e-6) {
        // Perfectly stacked: separate along a pseudo-random axis.
        const angle = ((a.id * 928371 + b.id * 1237) % 360) * (Math.PI / 180);
        ux = Math.cos(angle);
        uy = Math.sin(angle);
        d = 0;
      } else {
        ux = dx / d;
        uy = dy / d;
      }
      const overlap = minD - d;
      const relV = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      // Damp only approaching motion.
      const damp = relV < 0 ? -relV * cfg.repulsionDamping : 0;
      const f = cfg.repulsionStiffness * overlap + damp;
      fx[i] -= f * ux;
      fy[i] -= f * uy;
      fx[j] += f * ux;
      fy[j] += f * uy;
    }
  }
}

/** Soft wall: pushes nodes back when they enter the padding zone. */
export function applyBoundaryForces(
  nodes: GameNode[],
  bounds: Bounds,
  fx: Float64Array,
  fy: Float64Array,
  cfg: PhysicsConfig,
): void {
  const pad = cfg.wallPadding;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const minX = n.radius + pad;
    const maxX = bounds.width - n.radius - pad;
    const minY = n.radius + pad;
    const maxY = bounds.height - n.radius - pad;
    if (n.x < minX) fx[i] += cfg.wallStiffness * (minX - n.x);
    else if (n.x > maxX) fx[i] -= cfg.wallStiffness * (n.x - maxX);
    if (n.y < minY) fy[i] += cfg.wallStiffness * (minY - n.y);
    else if (n.y > maxY) fy[i] -= cfg.wallStiffness * (n.y - maxY);
  }
}

/** Hard guarantee that a node is fully inside the board. */
export function clampNodeToBounds(n: GameNode, bounds: Bounds, restitution: number): void {
  const minX = n.radius;
  const maxX = Math.max(minX, bounds.width - n.radius);
  const minY = n.radius;
  const maxY = Math.max(minY, bounds.height - n.radius);
  if (n.x < minX) {
    n.x = minX;
    if (n.vx < 0) n.vx = -n.vx * restitution;
  } else if (n.x > maxX) {
    n.x = maxX;
    if (n.vx > 0) n.vx = -n.vx * restitution;
  }
  if (n.y < minY) {
    n.y = minY;
    if (n.vy < 0) n.vy = -n.vy * restitution;
  } else if (n.y > maxY) {
    n.y = maxY;
    if (n.vy > 0) n.vy = -n.vy * restitution;
  }
}

export function clampPoint(x: number, y: number, radius: number, bounds: Bounds): { x: number; y: number } {
  return {
    x: Math.max(radius, Math.min(bounds.width - radius, x)),
    y: Math.max(radius, Math.min(bounds.height - radius, y)),
  };
}
