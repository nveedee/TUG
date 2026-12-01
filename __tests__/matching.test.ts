import { getMatchingGroups, type MatchableNode } from '../src/game/mechanics/MatchingSystem';

const r = 16;
const tol = 8; // 0.5 * r
const opts = { contactTolerance: tol, minGroupSize: 3 };
let nextId = 1;
const node = (x: number, y: number, color: number): MatchableNode => ({ id: nextId++, x, y, radius: r, color });
const TOUCH = 2 * r + 2; // in contact (d <= 2r + tol)

beforeEach(() => {
  nextId = 1;
});

describe('getMatchingGroups', () => {
  it('matches three touching nodes of the same colour', () => {
    const nodes = [node(100, 100, 0), node(100 + TOUCH, 100, 0), node(100 + TOUCH / 2, 100 + TOUCH * 0.87, 0)];
    const groups = getMatchingGroups(nodes, opts);
    expect(groups).toHaveLength(1);
    expect(groups[0].map((n) => n.id)).toEqual([1, 2, 3]);
  });

  it('matches a chain of touching nodes (A-B-C), even if A and C do not touch', () => {
    const nodes = [node(100, 100, 2), node(100 + TOUCH, 100, 2), node(100 + 2 * TOUCH, 100, 2)];
    expect(getMatchingGroups(nodes, opts)).toHaveLength(1);
  });

  it('matches four or more nodes as one group', () => {
    const nodes = [
      node(100, 100, 1),
      node(100 + TOUCH, 100, 1),
      node(100, 100 + TOUCH, 1),
      node(100 + TOUCH, 100 + TOUCH, 1),
      node(100 + 2 * TOUCH, 100 + TOUCH, 1),
    ];
    const groups = getMatchingGroups(nodes, opts);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toHaveLength(5);
  });

  it('does not match only two nodes', () => {
    const nodes = [node(100, 100, 0), node(100 + TOUCH, 100, 0), node(300, 300, 0)];
    expect(getMatchingGroups(nodes, opts)).toHaveLength(0);
  });

  it('does not match different colours', () => {
    const nodes = [node(100, 100, 0), node(100 + TOUCH, 100, 1), node(100 + TOUCH / 2, 100 + TOUCH * 0.87, 2)];
    expect(getMatchingGroups(nodes, opts)).toHaveLength(0);
  });

  it('a different colour in the middle breaks the chain', () => {
    const nodes = [node(100, 100, 0), node(100 + TOUCH, 100, 3), node(100 + 2 * TOUCH, 100, 0), node(100 + 3 * TOUCH, 100, 0)];
    expect(getMatchingGroups(nodes, opts)).toHaveLength(0);
  });

  it('finds several separate groups', () => {
    const nodes = [
      node(50, 50, 0),
      node(50 + TOUCH, 50, 0),
      node(50 + 2 * TOUCH, 50, 0),
      node(50, 300, 3),
      node(50 + TOUCH, 300, 3),
      node(50 + 2 * TOUCH, 300, 3),
      node(50 + 3 * TOUCH, 300, 3),
    ];
    const groups = getMatchingGroups(nodes, opts);
    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.length).sort()).toEqual([3, 4]);
  });

  it('two same-colour groups that do not touch are not merged', () => {
    const nodes = [
      node(50, 50, 1),
      node(50 + TOUCH, 50, 1),
      node(50 + 2 * TOUCH, 50, 1),
      node(250, 50, 1),
      node(250 + TOUCH, 50, 1),
      node(250 + 2 * TOUCH, 50, 1),
    ];
    const groups = getMatchingGroups(nodes, opts);
    expect(groups).toHaveLength(2);
    expect(groups.every((g) => g.length === 3)).toBe(true);
  });

  it('respects the contact distance exactly', () => {
    const limit = 2 * r + tol;
    const inside = [node(0, 0, 0), node(limit - 0.01, 0, 0), node(2 * (limit - 0.01), 0, 0)];
    expect(getMatchingGroups(inside, opts)).toHaveLength(1);
    nextId = 1;
    const outside = [node(0, 0, 0), node(limit + 0.01, 0, 0), node(2 * (limit + 0.01), 0, 0)];
    expect(getMatchingGroups(outside, opts)).toHaveLength(0);
  });

  it('never returns a node in more than one group', () => {
    const nodes = Array.from({ length: 12 }, (_, i) => node((i % 4) * TOUCH, Math.floor(i / 4) * TOUCH, i % 2));
    const groups = getMatchingGroups(nodes, opts);
    const ids = groups.flat().map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
