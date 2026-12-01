/**
 * Tracks the combo chain within one move.
 *
 * Every group cleared during the same move (simultaneously or as a chain
 * reaction while the network is still moving) increases the multiplier:
 * 1st group x1, 2nd x2, 3rd x3, ...
 * The chain resets when the move is finished (network settled).
 */
export class ComboTracker {
  private chain = 0;
  private best = 0;

  /** Registers a cleared group and returns its multiplier. */
  next(): number {
    this.chain += 1;
    if (this.chain > this.best) this.best = this.chain;
    return this.chain;
  }

  reset(): void {
    this.chain = 0;
  }

  get current(): number {
    return this.chain;
  }

  get bestMultiplier(): number {
    return this.best;
  }
}

/** Multipliers for `groupCount` groups cleared in one chain starting at `startChain`. */
export function multipliersFor(groupCount: number, startChain = 0): number[] {
  const out: number[] = [];
  for (let i = 1; i <= groupCount; i++) out.push(startChain + i);
  return out;
}
