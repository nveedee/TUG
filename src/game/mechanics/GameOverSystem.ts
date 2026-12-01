import { GAME_CONFIG, type GameConfig } from '../../constants/gameConfig';
import type { WarningLevel } from '../types/game.types';

export function getWarningLevel(nodeCount: number, cfg: GameConfig = GAME_CONFIG): WarningLevel {
  if (nodeCount >= cfg.warnLevel2) return 2;
  if (nodeCount >= cfg.warnLevel1) return 1;
  return 0;
}

export function isCapacityReached(nodeCount: number, cfg: GameConfig = GAME_CONFIG): boolean {
  return nodeCount >= cfg.maxNodes;
}

/**
 * How many nodes to spawn after the move numbered `moves` (1-based).
 * - normally `spawnPerMove` (2)
 * - a gentle, invisible ramp: from `spawnRamp.startMove` every 2nd move spawns
 *   `rampCount` (3), and from `spawnRamp.fullMove` every move spawns `rampCount`
 * - tops up to `minNodesFloor` if the board got nearly empty
 * - never more than what is left until `maxNodes`
 */
export function spawnCountFor(nodeCount: number, moves: number, cfg: GameConfig = GAME_CONFIG): number {
  const ramp = cfg.spawnRamp;
  let count = cfg.spawnPerMove;
  if (moves >= ramp.fullMove) count = ramp.rampCount;
  else if (moves >= ramp.startMove && moves % ramp.everyNth === 0) count = ramp.rampCount;
  if (nodeCount + count < cfg.minNodesFloor) count = cfg.minNodesFloor - nodeCount;
  return Math.max(0, Math.min(count, cfg.maxNodes - nodeCount));
}
