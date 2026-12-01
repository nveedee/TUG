/**
 * Central, tweakable game configuration.
 * All distances are in dp (density independent pixels) unless they are
 * explicitly called "Factor" – factors are multiplied with the node radius.
 */
const RAW_CONFIG = {
  /** Nodes at the start of a round. */
  startNodes: 14,
  /** Reaching this many nodes ends the round. */
  maxNodes: 30,
  /** Number of node colours in play. */
  colorCount: 4,
  /** New nodes after every finished move (base; see spawnRamp). */
  spawnPerMove: 2,
  /** Minimum group size that clears. */
  minGroupSize: 3,
  /** Soft warning threshold. */
  warnLevel1: 22,
  /** Strong warning threshold. */
  warnLevel2: 26,
  /**
   * If the board ever gets this empty, spawning tops the network up to this
   * count so that combinations stay possible.
   */
  minNodesFloor: 4,

  radius: {
    min: 15,
    max: 20,
    /** radius = boardWidth * widthFactor, clamped to min/max */
    widthFactor: 0.046,
  },

  physics: {
    /** Fixed simulation step in seconds (120 Hz). */
    fixedDt: 1 / 120,
    /** Max simulation steps per rendered frame (prevents spiral of death). */
    maxSubSteps: 12,
    /** Longest frame delta that is simulated (s). Longer pauses are clipped. */
    maxFrameDt: 1 / 15,
    nodeMass: 1,
    springStiffness: 34,
    springDamping: 1.6,
    /**
     * Springs resist compression less than stretching (factor on stiffness
     * while shorter than rest length). Makes the network feel like elastic
     * cords and lets linked nodes of the same colour be pushed together.
     */
    compressionFactor: 0.3,
    /** Velocity damping per second (air drag). */
    airDrag: 2.1,
    /** Soft collision stiffness between overlapping nodes. */
    repulsionStiffness: 1100,
    /** Extra damping on the collision normal to avoid jitter. */
    repulsionDamping: 14,
    /** Soft wall stiffness. */
    wallStiffness: 900,
    /** Extra soft wall zone inside the visible border (dp). */
    wallPadding: 6,
    /** Bounce factor when a node hits the hard border. */
    wallRestitution: 0.35,
    /** Speed limit for free nodes (dp/s). */
    maxSpeed: 1700,
    /** Speed limit for a thrown node on release (dp/s). */
    maxThrowSpeed: 1300,
    /**
     * Springs slowly adapt their rest length towards their current length
     * (plasticity). This makes the network "remember" a move partially.
     */
    creepRate: 0.5,
    restMinFactor: 2.3,
    restMaxFactor: 5.5,
    /** Preferred rest length for new links (spawn / reconnect). */
    restPreferredFactor: 3.3,
  },

  matching: {
    /** Contact if centre distance <= r1 + r2 + radius * contactToleranceFactor. */
    contactToleranceFactor: 0.5,
  },

  input: {
    /** Touch radius for grabbing, as a factor of node radius. */
    grabRadiusFactor: 2.6,
    /** Minimum touch radius in dp. */
    grabRadiusMin: 30,
    /** A drag shorter than this does not count as a move (dp). */
    minMoveDistance: 12,
    /** Scale of a grabbed node. */
    grabScale: 1.18,
  },

  move: {
    /** Network counts as settled below this node speed (dp/s). */
    settleSpeed: 16,
    /** ...for this long (s). */
    settleTime: 0.22,
    /** Hard limit after release before the move is finalised (s). */
    maxSettleTime: 2.4,
  },

  spawn: {
    /** Minimum distance between a new node and any existing node (factor). */
    clearanceFactor: 2.8,
    /** Preferred distance to the closest node (factor). */
    preferredGapFactor: 3.6,
    candidates: 90,
    /** Margin from the board edge (factor). */
    edgeMarginFactor: 1.6,
    /** New nodes never spawn within this many radii of the finger. */
    fingerClearanceFactor: 5,
  },

  /**
   * Gentle, invisible difficulty ramp on the *number* of new nodes per move.
   * From `startMove` every `everyNth`-th move spawns `rampCount` instead of
   * `spawnPerMove`; from `fullMove` on every move spawns `rampCount`.
   */
  spawnRamp: {
    startMove: 24,
    everyNth: 2,
    fullMove: 48,
    rampCount: 3,
  },

  difficulty: {
    /** Probability that a spawn colour helps the player – decays to 0. */
    assistStart: 0.3,
    /** Colour assist is off from this move on. */
    assistMovesLimit: 8,
    /** From this move on new nodes may get two links. */
    doubleLinkStartMove: 6,
    /** From this move on new nodes always get two links. */
    doubleLinkFullMove: 30,
  },

  effects: {
    spawnDuration: 0.32,
    deathDuration: 0.34,
    particlesPerNode: 6,
    particleLife: 0.55,
    /** Extra particles for a 4-node group. */
    particlesBig: 9,
    /** Extra particles from a 5+-node group. */
    particlesHuge: 13,
  },
} as const;

type Widen<T> = T extends number
  ? number
  : T extends string
    ? string
    : T extends boolean
      ? boolean
      : { readonly [K in keyof T]: Widen<T[K]> };

export type GameConfig = Widen<typeof RAW_CONFIG>;

export const GAME_CONFIG: GameConfig = RAW_CONFIG;
export type PhysicsConfig = GameConfig['physics'];

export function radiusForWidth(width: number, cfg: GameConfig = GAME_CONFIG): number {
  const r = width * cfg.radius.widthFactor;
  return Math.max(cfg.radius.min, Math.min(cfg.radius.max, r));
}
