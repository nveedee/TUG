/**
 * Balance simulation for TUG v1.1 ("Merge on Release").
 *
 * A bot plays 100 rounds with fixed seeds. It looks for a spot where the
 * dragged node bridges several same-colour nodes (ideally two pairs → a 5),
 * drags a node there and lets go. Two release policies are compared to show
 * the impact of Merge on Release:
 *
 *   - "release-at-3": lets go the instant the preview reaches 3 (this mirrors
 *     v1, where a triple cleared immediately mid-drag). Almost only 3-groups.
 *   - "merge-on-release": holds the node on the bridging spot so a 4th/5th
 *     node joins, then lets go. Produces far more 4+ groups.
 *
 * Run with: npm run simulate
 */
import { GAME_CONFIG } from '../src/constants/gameConfig';
import { GameController } from '../src/game/state/GameController';
import { settle } from '../__tests__/helpers';

const ROUNDS = 100;
const MAX_MOVES = 200;
const BOUNDS = { width: 380, height: 560 };

type Rng = () => number;
function makeRng(seed: number): Rng {
  let s = (seed * 2654435761) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

interface Plan {
  ax: number;
  ay: number;
  tx: number;
  ty: number;
  predicted: number;
}

function contactDist(r: number): number {
  return 2 * r + r * GAME_CONFIG.matching.contactToleranceFactor;
}

/** Counts same-colour nodes within contact distance of a point. */
function contactsAt(nodes: GameController['world']['nodes'], x: number, y: number, color: number, contact: number): number {
  let n = 0;
  for (const m of nodes) if (m.color === color && Math.hypot(m.x - x, m.y - y) <= contact) n++;
  return n;
}

/**
 * Best "build" spot: a point where 3+ same-colour nodes are each within contact
 * but not (yet) a mutual group, which a bridging node dropped there would unite
 * into a 4+ group. Searches points offset around every node.
 */
function planBuild(c: GameController): Plan | null {
  const nodes = c.world.nodes;
  const r = c.world.radius;
  const { width, height } = c.world.bounds;
  const contact = contactDist(r);
  const off = 2.1 * r;
  const dirs: [number, number][] = [
    [0, 0],
    [off, 0],
    [-off, 0],
    [0, off],
    [0, -off],
    [off * 0.7, off * 0.7],
    [-off * 0.7, off * 0.7],
    [off * 0.7, -off * 0.7],
    [-off * 0.7, -off * 0.7],
  ];
  let best: Plan | null = null;

  for (const Q of nodes) {
    for (const [ox, oy] of dirs) {
      const px = Q.x + ox;
      const py = Q.y + oy;
      if (px < r || py < r || px > width - r || py > height - r) continue;
      const members = nodes.filter((m) => m.color === Q.color && Math.hypot(m.x - px, m.y - py) <= contact);
      if (members.length < 3) continue; // need 3 so a bridge makes 4+
      const memberIds = new Set(members.map((m) => m.id));
      let Z: (typeof nodes)[number] | null = null;
      let bestD = Infinity;
      for (const n of nodes) {
        if (n.color !== Q.color || memberIds.has(n.id)) continue;
        const d = Math.hypot(n.x - px, n.y - py);
        if (d < bestD) {
          bestD = d;
          Z = n;
        }
      }
      // If no external bridge node, re-use the farthest member as the bridge.
      const bridge = Z ?? members[members.length - 1];
      const predicted = Z ? members.length + 1 : members.length;
      if (predicted < 4) continue;
      const score = predicted * 1000 - Math.hypot(bridge.x - px, bridge.y - py);
      if (!best || score > best.predicted * 1000 - Math.hypot(best.ax - best.tx, best.ay - best.ty)) {
        best = { ax: bridge.x, ay: bridge.y, tx: px, ty: py, predicted };
      }
    }
  }
  return best;
}

/** Reliable triple: drag a same-colour node into the socket next to a pair. */
function planTriple(c: GameController): Plan | null {
  const nodes = c.world.nodes;
  const r = c.world.radius;
  const { width, height } = c.world.bounds;
  let best: Plan | null = null;
  for (const B of nodes) {
    for (const C of nodes) {
      if (B.id >= C.id || B.color !== C.color) continue;
      const bc = Math.hypot(B.x - C.x, B.y - C.y);
      if (bc > 4.3 * r) continue;
      const mx = (B.x + C.x) / 2;
      const my = (B.y + C.y) / 2;
      const hh = Math.sqrt(Math.max(0, (2.15 * r) ** 2 - (bc / 2) ** 2));
      const nx = -(C.y - B.y) / bc;
      const ny = (C.x - B.x) / bc;
      for (const sgn of [1, -1]) {
        const tx = mx + sgn * nx * hh;
        const ty = my + sgn * ny * hh;
        if (tx < r || ty < r || tx > width - r || ty > height - r) continue;
        let A: (typeof nodes)[number] | null = null;
        let bestD = Infinity;
        for (const n of nodes) {
          if (n.color !== B.color || n.id === B.id || n.id === C.id) continue;
          const d = Math.hypot(n.x - tx, n.y - ty);
          if (d < bestD) {
            bestD = d;
            A = n;
          }
        }
        if (!A) continue;
        // Prefer sockets with an extra same-colour node already in contact, so
        // merge on release can catch a 4th (or 5th). A, B, C are always in
        // contact of the socket, so predicted is at least 3.
        const contact = contactDist(r);
        const predicted = Math.max(3, 1 + contactsAt(nodes, tx, ty, B.color, contact));
        const score = predicted * 1000 - bestD;
        if (!best || score > best.predicted * 1000 - Math.hypot(best.ax - best.tx, best.ay - best.ty)) {
          best = { ax: A.x, ay: A.y, tx, ty, predicted };
        }
      }
    }
  }
  return best;
}

function dragTo(c: GameController, plan: Plan, frames: number, stopAt3: boolean): void {
  for (let i = 1; i <= frames; i++) {
    c.dragTo(plan.ax + ((plan.tx - plan.ax) * i) / frames, plan.ay + ((plan.ty - plan.ay) * i) / frames);
    c.update(1 / 60);
    if (stopAt3 && c.previewGroupSize >= 3) return;
  }
}

function playMove(c: GameController, rng: Rng, mergeOnRelease: boolean): void {
  // Prefer an actual dense cluster (planBuild) for a 4+; else the best socket.
  const build = mergeOnRelease ? planBuild(c) : null;
  if (build && build.predicted >= 4 && c.grab(build.ax, build.ay)) {
    dragTo(c, build, 26, false);
    for (let i = 0; i < 18 && c.previewGroupSize < build.predicted; i++) c.update(1 / 60);
    c.release();
    settle(c);
    return;
  }

  const triple = planTriple(c);
  if (triple && c.grab(triple.ax, triple.ay)) {
    dragTo(c, triple, 26, !mergeOnRelease);
    if (mergeOnRelease) {
      // hold so merge on release can catch a 4th/5th if the socket has extras
      const hold = triple.predicted >= 4 ? 16 : 8;
      for (let i = 0; i < hold && c.previewGroupSize < triple.predicted; i++) c.update(1 / 60);
    }
    c.release();
    settle(c);
    return;
  }

  // fallback: a short random drag
  const n = c.world.nodes[Math.floor(rng() * c.world.nodes.length)];
  if (!c.grab(n.x, n.y)) return;
  for (let i = 1; i <= 20; i++) {
    c.dragTo(n.x + i * 2, n.y + i);
    c.update(1 / 60);
  }
  c.release();
  settle(c);
}

interface Result {
  moves: number[];
  scores: number[];
  groupSizes: number[];
}

function playRounds(mergeOnRelease: boolean): Result {
  const res: Result = { moves: [], scores: [], groupSizes: [] };
  for (let seed = 1; seed <= ROUNDS; seed++) {
    const c = new GameController({ bounds: BOUNDS, seed });
    c.events.onScore = (e) => res.groupSizes.push(e.size);
    const rng = makeRng(seed);
    let guard = 0;
    while (!c.isOver && c.moves < MAX_MOVES && guard++ < 1200) playMove(c, rng, mergeOnRelease);
    res.moves.push(c.moves);
    res.scores.push(c.score);
  }
  return res;
}

function pct(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const a = [...arr].sort((x, y) => x - y);
  const idx = Math.min(a.length - 1, Math.max(0, Math.round((p / 100) * (a.length - 1))));
  return a[idx];
}

function summarise(label: string, r: Result): { bigFraction: number; medianMoves: number } {
  const bigFraction = r.groupSizes.filter((s) => s >= 4).length / Math.max(1, r.groupSizes.length);
  const avgSize = r.groupSizes.reduce((s, x) => s + x, 0) / Math.max(1, r.groupSizes.length);
  const medianMoves = pct(r.moves, 50);
  const over150 = r.moves.filter((m) => m > 150).length / r.moves.length;
  console.log(
    `${label}\n` +
      `  moves   median ${medianMoves}  p10 ${pct(r.moves, 10)}  p90 ${pct(r.moves, 90)}  (>150: ${(over150 * 100).toFixed(1)}%)\n` +
      `  score   median ${pct(r.scores, 50)}  p10 ${pct(r.scores, 10)}  p90 ${pct(r.scores, 90)}\n` +
      `  groups  avg size ${avgSize.toFixed(2)}  4+ fraction ${(bigFraction * 100).toFixed(1)}%  (n=${r.groupSizes.length})`,
  );
  return { bigFraction, medianMoves };
}

it('balance simulation (merge on release)', () => {
  const before = playRounds(false);
  const after = playRounds(true);
  const b = summarise('BEFORE (release-at-3, v1-style instant clearing)', before);
  const a = summarise('AFTER  (merge on release, v1.1)', after);

  const over150After = after.moves.filter((m) => m > 150).length / after.moves.length;
  console.log(
    `\nTARGETS  4+ fraction >= 25%: ${(a.bigFraction * 100).toFixed(1)}%  |  median moves 35..70: ${a.medianMoves}  |  rounds >150 moves <= 5%: ${(over150After * 100).toFixed(1)}%`,
  );

  // The feature must clearly increase the share of 4+ groups.
  expect(a.bigFraction).toBeGreaterThan(b.bigFraction);
  expect(a.bigFraction).toBeGreaterThanOrEqual(0.25);
  expect(a.medianMoves).toBeGreaterThanOrEqual(35);
  expect(a.medianMoves).toBeLessThanOrEqual(70);
  expect(over150After).toBeLessThanOrEqual(0.05);
});
