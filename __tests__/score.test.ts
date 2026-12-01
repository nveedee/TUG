import { ComboTracker, multipliersFor } from '../src/game/mechanics/ComboSystem';
import { baseScoreForGroup, scoreForGroup } from '../src/game/mechanics/ScoreSystem';

describe('score', () => {
  it('follows the design table', () => {
    expect(baseScoreForGroup(3)).toBe(30);
    expect(baseScoreForGroup(4)).toBe(60);
    expect(baseScoreForGroup(5)).toBe(100);
    expect(baseScoreForGroup(6)).toBe(150);
    expect(baseScoreForGroup(7)).toBe(210);
    expect(baseScoreForGroup(8)).toBe(280);
    expect(baseScoreForGroup(9)).toBe(400);
    expect(baseScoreForGroup(10)).toBeGreaterThan(400);
  });

  it('gives nothing for groups below 3', () => {
    expect(baseScoreForGroup(0)).toBe(0);
    expect(baseScoreForGroup(2)).toBe(0);
  });

  it('is strictly increasing', () => {
    for (let n = 3; n < 20; n++) expect(baseScoreForGroup(n + 1)).toBeGreaterThan(baseScoreForGroup(n));
  });

  it('applies the combo multiplier', () => {
    expect(scoreForGroup(3, 1)).toBe(30);
    expect(scoreForGroup(3, 2)).toBe(60);
    expect(scoreForGroup(4, 3)).toBe(180);
  });
});

describe('combo', () => {
  it('increases x1, x2, x3, x4 within one chain', () => {
    const c = new ComboTracker();
    expect([c.next(), c.next(), c.next(), c.next()]).toEqual([1, 2, 3, 4]);
    expect(c.current).toBe(4);
  });

  it('resets after a move but remembers the best multiplier', () => {
    const c = new ComboTracker();
    c.next();
    c.next();
    c.next();
    c.reset();
    expect(c.current).toBe(0);
    expect(c.next()).toBe(1);
    expect(c.bestMultiplier).toBe(3);
  });

  it('computes multipliers for simultaneous groups', () => {
    expect(multipliersFor(3)).toEqual([1, 2, 3]);
    expect(multipliersFor(2, 2)).toEqual([3, 4]);
  });

  it('total for a 3-chain of triples is 30 + 60 + 90', () => {
    const c = new ComboTracker();
    const total = [3, 3, 3].reduce((sum, size) => sum + scoreForGroup(size, c.next()), 0);
    expect(total).toBe(180);
  });
});
