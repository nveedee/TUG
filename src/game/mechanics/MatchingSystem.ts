export interface MatchableNode {
  id: number;
  x: number;
  y: number;
  radius: number;
  color: number;
}

export interface MatchOptions {
  /** Extra distance (dp) on top of r1 + r2 that still counts as contact. */
  contactTolerance: number;
  /** Minimum group size, default 3. */
  minGroupSize?: number;
}

/** True if two nodes of any colour are in contact. */
export function inContact(a: MatchableNode, b: MatchableNode, contactTolerance: number): boolean {
  const limit = a.radius + b.radius + contactTolerance;
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy <= limit * limit;
}

/**
 * Finds all groups of same-coloured nodes that touch each other.
 *
 * Builds a contact graph (edge = same colour + within contact distance,
 * based purely on current positions – springs are irrelevant) and returns
 * its connected components with at least `minGroupSize` members.
 * Every node appears in at most one group, so a group can never be
 * counted twice.
 */
export function getMatchingGroups<T extends MatchableNode>(nodes: readonly T[], options: MatchOptions): T[][] {
  const minSize = options.minGroupSize ?? 3;
  const n = nodes.length;
  if (n < minSize) return [];

  // Union-find over node indices.
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };

  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < n; j++) {
      const b = nodes[j];
      if (a.color !== b.color) continue;
      if (!inContact(a, b, options.contactTolerance)) continue;
      const ra = find(i);
      const rb = find(j);
      if (ra !== rb) parent[rb] = ra;
    }
  }

  const groups = new Map<number, T[]>();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    let g = groups.get(root);
    if (!g) {
      g = [];
      groups.set(root, g);
    }
    g.push(nodes[i]);
  }

  const result: T[][] = [];
  for (const g of groups.values()) {
    if (g.length >= minSize) result.push(g.sort((x, y) => x.id - y.id));
  }
  // Deterministic order: by smallest id.
  result.sort((a, b) => a[0].id - b[0].id);
  return result;
}

/**
 * The connected cluster of same-coloured, touching nodes that contains the
 * node `id` (including it). Used for the live "merge preview" while dragging –
 * it returns the cluster at any size (not only >= minGroupSize).
 */
export function groupOf<T extends MatchableNode>(
  nodes: readonly T[],
  id: number,
  contactTolerance: number,
): T[] {
  const start = nodes.find((n) => n.id === id);
  if (!start) return [];
  const byId = new Map<number, T>();
  for (const n of nodes) byId.set(n.id, n);
  const seen = new Set<number>([id]);
  const cluster: T[] = [start];
  const stack: T[] = [start];
  while (stack.length) {
    const a = stack.pop() as T;
    for (const b of nodes) {
      if (seen.has(b.id) || b.color !== a.color) continue;
      if (!inContact(a, b, contactTolerance)) continue;
      seen.add(b.id);
      cluster.push(b);
      stack.push(b);
    }
  }
  return cluster;
}
