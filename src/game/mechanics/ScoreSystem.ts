/**
 * Base points for a cleared group.
 *
 * Follows the design table exactly:
 *   3 → 30, 4 → 60, 5 → 100, 6 → 150, 7 → 210, 8 → 280  (= 5·n·(n−1))
 *   9+ → 400, then +100 per additional node.
 */
export function baseScoreForGroup(size: number): number {
  if (size < 3) return 0;
  if (size <= 8) return 5 * size * (size - 1);
  return 400 + (size - 9) * 100;
}

/** Points for a group including its combo multiplier. */
export function scoreForGroup(size: number, multiplier: number): number {
  return baseScoreForGroup(size) * Math.max(1, Math.floor(multiplier));
}
