import { GAME_CONFIG, type GameConfig } from '../../constants/gameConfig';
import { ComboTracker } from '../mechanics/ComboSystem';
import { getWarningLevel, isCapacityReached, spawnCountFor } from '../mechanics/GameOverSystem';
import { getMatchingGroups, groupOf } from '../mechanics/MatchingSystem';
import { createInitialWorld } from '../mechanics/NetworkFactory';
import { baseScoreForGroup, scoreForGroup } from '../mechanics/ScoreSystem';
import { ColorBag, spawnNodes } from '../mechanics/SpawnSystem';
import { PhysicsEngine } from '../physics/PhysicsEngine';
import {
  EDGE_BASE,
  EDGE_SLOTS,
  EDGE_STRIDE,
  H_PREVIEW_SIZE,
  H_SELECT_AMOUNT,
  H_SELECTED_COLOR,
  H_SELECTED_SLOT,
  H_TIME,
  NODE_BASE,
  NODE_SLOTS,
  NODE_STRIDE,
  PARTICLE_BASE,
  PARTICLE_SLOTS,
  PARTICLE_STRIDE,
  type RenderModel,
} from '../render/FrameLayout';
import { createRng, randomSeed } from '../utils/random';
import type {
  Bounds,
  ColorId,
  GameNode,
  GameOverReason,
  GamePhase,
  GameSummary,
  HapticKind,
  PreviewEvent,
  Rng,
  ScoreEvent,
  SoundName,
  WarningLevel,
  World,
} from '../types/game.types';
import { ensureConnected, removeNodes, repairWorld } from './World';

export interface GameEvents {
  onStructureChange?: (model: RenderModel) => void;
  onScore?: (e: ScoreEvent) => void;
  onCombo?: (multiplier: number) => void;
  onNodeCount?: (count: number, warning: WarningLevel) => void;
  onGameOver?: (summary: GameSummary) => void;
  onSound?: (name: SoundName) => void;
  onHaptic?: (kind: HapticKind) => void;
  /** 0..3 = tutorial step, -1 = tutorial finished / inactive. */
  onTutorialStep?: (step: number) => void;
  /** Live merge preview while dragging. */
  onPreview?: (e: PreviewEvent) => void;
}

export interface GameControllerOptions {
  bounds: Bounds;
  seed?: number;
  tutorial?: boolean;
  /** Decorative mode for the start screen: no matching, no spawning. */
  preview?: boolean;
  nodeCount?: number;
  cfg?: GameConfig;
  /** Inject a prepared world (tests). */
  world?: World;
}

interface Ghost {
  slot: number;
  x: number;
  y: number;
  t: number;
}

interface Particle {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: ColorId;
}

const TUTORIAL_DRAG_DISTANCE = 70;

function safeCounter(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(Number.MAX_SAFE_INTEGER, Math.floor(value));
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/**
 * Orchestrates one round of TUG: physics, input, matching, scoring,
 * combos, spawning, game over and visual effects.
 *
 * Pure TypeScript – no React / React Native imports – so it can be unit
 * tested and runs outside the render cycle.
 *
 * Matching uses "merge on release": while a node is being dragged nothing
 * resolves – the controller only exposes a live preview of the group the
 * dragged node belongs to. On release (and for every chain reaction or
 * spawn afterwards) groups of 3+ clear immediately.
 */
export class GameController {
  readonly cfg: GameConfig;
  readonly preview: boolean;
  world: World;
  phase: GamePhase = 'idle';
  paused = false;

  score = 0;
  moves = 0;
  combinations = 0;
  largestGroup = 0;
  nodesCleared = 0;
  gameOverReason: GameOverReason | null = null;

  events: GameEvents = {};

  private readonly rng: Rng;
  private readonly bag: ColorBag;
  private readonly physics: PhysicsEngine;
  private readonly combo = new ComboTracker();

  private moveCounted = false;
  private moveDistance = 0;
  private lastDragX = 0;
  private lastDragY = 0;
  private releasePosition: { x: number; y: number } | null = null;
  private settleQuiet = 0;
  private settleElapsed = 0;

  private tutorialStep: number;
  private tutorialNodeIds: number[];
  private tutorialDragDistance = 0;

  // --- merge preview (while dragging) ---
  private previewSize = 0;
  private previewColor: ColorId = 0;
  private previewIds: number[] = [];
  private previewKey = '';
  private previewEmitted = -1;

  // --- render bookkeeping ---
  private time = 0;
  private nodeSlotOf = new Map<number, number>();
  private freeNodeSlots: number[] = [];
  private slotColor: number[] = new Array(NODE_SLOTS).fill(-1);
  private slotSpawnT: number[] = new Array(NODE_SLOTS).fill(1);
  private edgeSlotOf = new Map<number, number>();
  private freeEdgeSlots: number[] = [];
  private ghosts: Ghost[] = [];
  private particles: Particle[] = [];
  private particleCursor = 0;
  private particlesAlive = 0;
  private selectedSlot = -1;
  private selectedColor = 0;
  private selectAmount = 0;
  private structureDirty = true;
  private frameDirty = true;
  private renderVersion = 0;
  private ambientTimer = 0;

  constructor(options: GameControllerOptions) {
    this.cfg = options.cfg ?? GAME_CONFIG;
    this.preview = !!options.preview;
    this.rng = createRng(options.seed ?? randomSeed());
    this.physics = new PhysicsEngine(this.cfg.physics);

    if (options.world) {
      this.world = options.world;
      this.bag = new ColorBag(this.rng, this.cfg.colorCount, 2);
      this.tutorialNodeIds = [];
    } else {
      const init = createInitialWorld(options.bounds, this.rng, {
        nodeCount: options.nodeCount,
        tutorial: options.tutorial && !this.preview,
        spread: this.preview ? 0.7 : 0.8,
        cfg: this.cfg,
      });
      this.world = init.world;
      this.bag = init.bag;
      this.tutorialNodeIds = init.tutorialNodeIds;
    }
    repairWorld(this.world, this.cfg.physics);
    this.tutorialStep = options.tutorial && !this.preview ? 0 : -1;

    for (let i = NODE_SLOTS - 1; i >= 0; i--) this.freeNodeSlots.push(i);
    for (let i = EDGE_SLOTS - 1; i >= 0; i--) this.freeEdgeSlots.push(i);
    for (let i = 0; i < PARTICLE_SLOTS; i++) {
      this.particles.push({ alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 0, color: 0 });
    }
    this.syncSlots(false);
  }

  // ---------------------------------------------------------------- getters

  get nodeCount(): number {
    return this.world.nodes.length;
  }

  get warningLevel(): WarningLevel {
    return getWarningLevel(this.nodeCount, this.cfg);
  }

  get bestMultiplier(): number {
    return this.combo.bestMultiplier;
  }

  get currentTutorialStep(): number {
    return this.tutorialStep;
  }

  get isOver(): boolean {
    return this.phase === 'over';
  }

  get comboChain(): number {
    return this.combo.current;
  }

  /** Live preview of the dragged node's group (size 0 if < 3 or not dragging). */
  get previewGroupSize(): number {
    return this.previewSize;
  }

  summary(reason: GameSummary['reason']): GameSummary {
    this.repairCounters();
    return {
      score: this.score,
      combinations: this.combinations,
      largestGroup: this.largestGroup,
      moves: this.moves,
      bestMultiplier: this.combo.bestMultiplier,
      nodesCleared: this.nodesCleared,
      reason,
    };
  }

  // ------------------------------------------------------------------ input

  /** Touch down. Returns true if a node was grabbed. */
  grab(x: number, y: number): boolean {
    if (this.phase === 'over' || this.paused) return false;
    if (this.phase === 'dragging') return false;

    const node = this.pickNode(x, y);
    if (!node) return false;

    // A new grab while the previous move is still settling finalises it.
    if (this.phase === 'settling') {
      this.finishMove();
      if (this.isOver) return false;
      if (!this.world.nodes.includes(node)) return false;
    }

    this.world.drag = { nodeId: node.id, targetX: node.x, targetY: node.y, vx: 0, vy: 0 };
    this.phase = 'dragging';
    this.moveCounted = false;
    this.moveDistance = 0;
    this.lastDragX = x;
    this.lastDragY = y;
    this.selectedSlot = this.nodeSlotOf.get(node.id) ?? -1;
    this.selectedColor = node.color;
    this.frameDirty = true;
    this.updatePreview();
    this.emitSound('grab');
    this.events.onHaptic?.('grab');
    if (this.tutorialStep === 0) this.setTutorialStep(1);
    return true;
  }

  dragTo(x: number, y: number): void {
    const drag = this.world.drag;
    if (!drag || this.phase !== 'dragging') return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const d = Math.hypot(x - this.lastDragX, y - this.lastDragY);
    this.moveDistance += d;
    this.lastDragX = x;
    this.lastDragY = y;
    drag.targetX = x;
    drag.targetY = y;
    if (this.moveDistance >= this.cfg.input.minMoveDistance) this.moveCounted = true;
    if (this.tutorialStep === 1) {
      this.tutorialDragDistance += d;
      if (this.tutorialDragDistance >= TUTORIAL_DRAG_DISTANCE) this.setTutorialStep(2);
    }
  }

  /**
   * Touch up / cancel. Merge on release: resolve every group of 3+ now, before
   * the next physics step, using the positions at the moment of release.
   */
  release(): void {
    if (this.phase !== 'dragging') return;
    const drag = this.world.drag;
    this.releasePosition = drag ? { x: drag.targetX, y: drag.targetY } : null;
    PhysicsEngine.release(this.world, this.cfg.physics.maxThrowSpeed);
    this.clearPreview();
    this.emitSound('release');

    // Enter settling, then resolve matches immediately.
    this.phase = 'settling';
    this.settleQuiet = 0;
    this.settleElapsed = 0;
    const cleared = this.checkMatches();
    const counted = this.moveCounted || cleared > 0;
    this.moveCounted = counted;
    if (!counted) {
      // A tap (or a drag that produced nothing): not a move, no spawn.
      this.phase = 'idle';
      this.combo.reset();
    }
  }

  setPaused(paused: boolean): void {
    if (paused && this.phase === 'dragging') this.release();
    this.paused = paused;
    this.physics.reset();
  }

  /** Board size changed (e.g. window resize on web): keep nodes inside. */
  resize(bounds: Bounds): void {
    if (!Number.isFinite(bounds.width) || !Number.isFinite(bounds.height) || bounds.width <= 0 || bounds.height <= 0) return;
    const b = this.world.bounds;
    if (Math.abs(b.width - bounds.width) < 0.5 && Math.abs(b.height - bounds.height) < 0.5) return;
    this.world.bounds = { width: bounds.width, height: bounds.height };
    for (const n of this.world.nodes) {
      n.x = Math.max(n.radius, Math.min(bounds.width - n.radius, n.x));
      n.y = Math.max(n.radius, Math.min(bounds.height - n.radius, n.y));
    }
    this.frameDirty = true;
  }

  /** Called when the player confirms the last tutorial card. */
  completeTutorial(): void {
    if (this.tutorialStep < 0) return;
    this.setTutorialStep(-1);
  }

  // ------------------------------------------------------------- game loop

  /**
   * Advance the game by a frame delta (seconds).
   * Returns true if anything visual may have changed.
   */
  update(frameDt: number): boolean {
    this.repairCounters();
    if (this.paused) return false;
    const dt = Number.isFinite(frameDt) && frameDt > 0 ? Math.min(frameDt, this.cfg.physics.maxFrameDt) : 0;
    this.time += dt;

    if (this.phase !== 'over') {
      if (this.preview) this.updateAmbient(dt);
      this.physics.advance(this.world, dt, () => this.afterStep());
    }
    this.updateEffects(dt);

    if (this.structureDirty) {
      this.structureDirty = false;
      this.renderVersion++;
      this.events.onStructureChange?.(this.getRenderModel());
    }
    return this.frameDirty;
  }

  private afterStep(): void {
    if (this.preview) return;
    if (this.phase === 'dragging') {
      // Merge on release: nothing resolves while dragging, only preview.
      this.updatePreview();
      return;
    }
    this.checkMatches();
    if (this.phase === 'settling') {
      this.settleElapsed += this.cfg.physics.fixedDt;
      const speed = PhysicsEngine.maxSpeed(this.world);
      if (speed < this.cfg.move.settleSpeed) this.settleQuiet += this.cfg.physics.fixedDt;
      else this.settleQuiet = 0;
      if (this.settleQuiet >= this.cfg.move.settleTime || this.settleElapsed >= this.cfg.move.maxSettleTime) {
        this.finishMove();
      }
    }
  }

  private beginSettling(): void {
    this.phase = 'settling';
    this.settleQuiet = 0;
    this.settleElapsed = 0;
  }

  /** Move finished: reset combo chain, spawn new nodes, check game over. */
  finishMove(): void {
    if (this.phase === 'over') return;
    const counted = this.moveCounted;
    const releasePosition = this.releasePosition;
    this.releasePosition = null;
    this.phase = 'idle';
    this.moveCounted = false;
    this.combo.reset();
    if (!counted || this.preview) return;

    this.moves++;
    if (this.tutorialStep >= 0) return; // no pressure during the tutorial

    const count = spawnCountFor(this.nodeCount, this.moves, this.cfg);
    if (count > 0) {
      const d = this.cfg.difficulty;
      const assist = this.moves >= d.assistMovesLimit ? 0 : Math.max(0, d.assistStart * (1 - this.moves / d.assistMovesLimit));
      const doubleChance = Math.min(1, Math.max(0, (this.moves - d.doubleLinkStartMove) / (d.doubleLinkFullMove - d.doubleLinkStartMove)));
      const linksPerNode = this.rng() < doubleChance ? 2 : 1;
      const res = spawnNodes(this.world, count, {
        rng: this.rng,
        bag: this.bag,
        assistProbability: assist,
        linksPerNode,
        finger: releasePosition,
        cfg: this.cfg,
      });
      this.syncSlots(true);
      if (res.nodes.length) this.emitSound('connect');
      this.events.onNodeCount?.(this.nodeCount, this.warningLevel);
      if (res.failed) {
        this.triggerGameOver('no_space');
        return;
      }
    }
    if (isCapacityReached(this.nodeCount, this.cfg)) this.triggerGameOver('capacity');
  }

  private triggerGameOver(reason: GameOverReason): void {
    if (this.phase === 'over') return;
    this.world.drag = null;
    this.clearPreview();
    this.phase = 'over';
    this.gameOverReason = reason;
    this.selectedSlot = -1;
    this.frameDirty = true;
    this.emitSound('gameover');
    this.events.onHaptic?.('gameOver');
    this.events.onGameOver?.(this.summary(reason));
  }

  // -------------------------------------------------------------- matching

  /**
   * Detects groups (3+), scores them once, removes them and repairs the
   * network. Never called while dragging (merge on release). Returns the
   * number of groups cleared.
   */
  checkMatches(): number {
    if (this.phase === 'over') return 0;
    this.repairCounters();
    const r = this.world.radius;
    const groups = getMatchingGroups(this.world.nodes, {
      contactTolerance: r * this.cfg.matching.contactToleranceFactor,
      minGroupSize: this.cfg.minGroupSize,
    });
    if (groups.length === 0) return 0;

    const removeIds = new Set<number>();
    let topMultiplier = 0;
    let maxSize = 0;
    for (const group of groups) {
      const multiplier = this.combo.next();
      topMultiplier = Math.max(topMultiplier, multiplier);
      maxSize = Math.max(maxSize, group.length);
      const points = scoreForGroup(group.length, multiplier);
      this.score = Math.min(Number.MAX_SAFE_INTEGER, this.score + points);
      this.combinations++;
      this.nodesCleared += group.length;
      if (group.length > this.largestGroup) this.largestGroup = group.length;
      let cx = 0;
      let cy = 0;
      for (const n of group) {
        removeIds.add(n.id);
        cx += n.x;
        cy += n.y;
      }
      this.events.onScore?.({
        points,
        total: this.score,
        size: group.length,
        multiplier,
        color: group[0].color,
        x: cx / group.length,
        y: cy / group.length,
      });
    }

    const particlesFor = (size: number): number =>
      size >= 5 ? this.cfg.effects.particlesHuge : size >= 4 ? this.cfg.effects.particlesBig : this.cfg.effects.particlesPerNode;
    // group lookup for per-node particle counts
    const sizeById = new Map<number, number>();
    for (const group of groups) for (const n of group) sizeById.set(n.id, group.length);

    const removed = removeNodes(this.world, removeIds);
    for (const n of removed) this.killNode(n, particlesFor(sizeById.get(n.id) ?? 3));
    ensureConnected(this.world, this.cfg.physics);
    this.syncSlots(false);

    if (this.phase === 'idle') {
      // Chain reaction without a player move (e.g. after a spawn).
      this.beginSettling();
    } else if (this.phase === 'settling') {
      // keep settling; give the chain a little more time
      this.settleQuiet = 0;
    }

    if (topMultiplier >= 2) {
      this.events.onCombo?.(topMultiplier);
      this.emitSound('combo');
      this.events.onHaptic?.(topMultiplier >= 3 || maxSize >= 5 ? 'bigCombo' : 'match');
    } else {
      this.emitSound(maxSize >= 6 ? 'matchGreat' : maxSize >= 4 ? 'matchBig' : 'match');
      this.events.onHaptic?.(maxSize >= 5 ? 'bigCombo' : 'match');
    }
    this.events.onNodeCount?.(this.nodeCount, this.warningLevel);
    if (this.tutorialStep >= 0 && this.tutorialStep < 3) this.setTutorialStep(3);
    return groups.length;
  }

  // -------------------------------------------------------------- preview

  private repairCounters(): void {
    this.score = safeCounter(this.score);
    this.moves = safeCounter(this.moves);
    this.combinations = safeCounter(this.combinations);
    this.largestGroup = safeCounter(this.largestGroup);
    this.nodesCleared = safeCounter(this.nodesCleared);
  }

  /** Recomputes the live preview of the dragged node's same-colour cluster. */
  private updatePreview(): void {
    const drag = this.world.drag;
    if (!drag) {
      this.clearPreview();
      return;
    }
    const tol = this.world.radius * this.cfg.matching.contactToleranceFactor;
    const cluster = groupOf(this.world.nodes, drag.nodeId, tol);
    const size = cluster.length;
    const ids = size >= this.cfg.minGroupSize ? cluster.map((n) => n.id).sort((a, b) => a - b) : [];
    const key = ids.join(',');
    const grew = size > this.previewSize && size >= this.cfg.minGroupSize;
    const prevShown = this.previewIds.length;
    this.previewSize = size >= this.cfg.minGroupSize ? size : 0;
    this.previewColor = cluster[0]?.color ?? 0;
    if (key !== this.previewKey) {
      this.previewKey = key;
      this.previewIds = ids;
      this.structureDirty = true;
      this.frameDirty = true;
    }
    if (this.previewSize === 0 && prevShown > 0) this.frameDirty = true;
    if (grew) {
      this.emitSound('grow');
      this.events.onHaptic?.('tick');
    }
    if (grew || this.previewSize !== this.previewEmitted) {
      this.previewEmitted = this.previewSize;
      this.events.onPreview?.({ size: this.previewSize, color: this.previewColor, grew });
    }
  }

  private clearPreview(): void {
    if (this.previewIds.length || this.previewSize) this.structureDirty = true;
    this.previewSize = 0;
    this.previewIds = [];
    this.previewKey = '';
    if (this.previewEmitted !== 0) {
      this.previewEmitted = 0;
      this.events.onPreview?.({ size: 0, color: this.previewColor, grew: false });
    }
    this.frameDirty = true;
  }

  // ------------------------------------------------------------- helpers

  /** Node closest to the touch point within the grab radius. */
  pickNode(x: number, y: number): GameNode | null {
    const r = this.world.radius;
    const maxD = Math.max(this.cfg.input.grabRadiusMin, r * this.cfg.input.grabRadiusFactor);
    let best: GameNode | null = null;
    let bestD = maxD * maxD;
    for (const n of this.world.nodes) {
      const dx = n.x - x;
      const dy = n.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD) {
        bestD = d2;
        best = n;
      }
    }
    return best;
  }

  private setTutorialStep(step: number): void {
    if (this.tutorialStep === step) return;
    this.tutorialStep = step;
    this.structureDirty = true;
    this.frameDirty = true;
    this.events.onTutorialStep?.(step);
  }

  private emitSound(name: SoundName): void {
    if (!this.preview) this.events.onSound?.(name);
  }

  private updateAmbient(dt: number): void {
    this.ambientTimer -= dt;
    if (this.ambientTimer > 0 || this.world.drag || this.world.nodes.length === 0) return;
    this.ambientTimer = 1.1 + this.rng() * 1.2;
    const n = this.world.nodes[Math.floor(this.rng() * this.world.nodes.length)];
    const a = this.rng() * Math.PI * 2;
    const s = 70 + this.rng() * 90;
    n.vx += Math.cos(a) * s;
    n.vy += Math.sin(a) * s;
  }

  // -------------------------------------------------------------- effects

  private killNode(n: GameNode, particleCount = this.cfg.effects.particlesPerNode): void {
    const slot = this.nodeSlotOf.get(n.id);
    if (slot !== undefined) {
      this.nodeSlotOf.delete(n.id);
      this.ghosts.push({ slot, x: n.x, y: n.y, t: 0 });
      if (slot === this.selectedSlot) this.selectedSlot = -1;
    }
    const count = particleCount;
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_SLOTS;
      if (!p.alive) this.particlesAlive++;
      const a = (i / count) * Math.PI * 2 + this.rng() * 0.8;
      const s = 90 + this.rng() * 170;
      p.alive = true;
      p.x = n.x;
      p.y = n.y;
      p.vx = Math.cos(a) * s + n.vx * 0.2;
      p.vy = Math.sin(a) * s + n.vy * 0.2;
      p.maxLife = this.cfg.effects.particleLife * (0.7 + this.rng() * 0.5);
      p.life = p.maxLife;
      p.size = n.radius * (0.16 + this.rng() * 0.14);
      p.color = n.color;
    }
    this.structureDirty = true;
  }

  private updateEffects(dt: number): void {
    const fx = this.cfg.effects;
    let dirty = this.phase === 'dragging';

    // selection glow easing
    const targetSel = this.world.drag ? 1 : 0;
    if (this.selectAmount !== targetSel) {
      const k = 1 - Math.exp(-dt * 18);
      this.selectAmount += (targetSel - this.selectAmount) * k;
      if (Math.abs(this.selectAmount - targetSel) < 0.01) this.selectAmount = targetSel;
      dirty = true;
    }

    // spawn pops
    for (const slot of this.nodeSlotOf.values()) {
      if (this.slotSpawnT[slot] < 1) {
        this.slotSpawnT[slot] = Math.min(1, this.slotSpawnT[slot] + dt / fx.spawnDuration);
        dirty = true;
      }
    }

    // ghosts (dying nodes)
    if (this.ghosts.length) {
      dirty = true;
      const keep: Ghost[] = [];
      for (const g of this.ghosts) {
        g.t += dt / fx.deathDuration;
        if (g.t >= 1) {
          this.slotColor[g.slot] = -1;
          this.freeNodeSlots.push(g.slot);
          this.structureDirty = true;
        } else keep.push(g);
      }
      this.ghosts = keep;
    }

    // particles
    if (this.particlesAlive > 0) {
      dirty = true;
      const drag = Math.exp(-dt * 3.2);
      for (const p of this.particles) {
        if (!p.alive) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.alive = false;
          this.particlesAlive--;
          continue;
        }
        p.vx *= drag;
        p.vy *= drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      if (this.particlesAlive <= 0) {
        this.particlesAlive = 0;
        this.structureDirty = true;
      }
    }

    if (this.tutorialStep >= 0 && this.tutorialStep <= 2) dirty = true;
    if (this.previewIds.length) dirty = true;
    if (!dirty && this.phase !== 'over') {
      dirty = PhysicsEngine.maxSpeed(this.world) > 0.4;
    }
    if (dirty) this.frameDirty = true;
  }

  /** Allocates render slots for new nodes/springs and frees stale ones. */
  private syncSlots(animateSpawn: boolean): void {
    // nodes
    for (const n of this.world.nodes) {
      if (this.nodeSlotOf.has(n.id)) continue;
      let slot = this.freeNodeSlots.pop();
      if (slot === undefined && this.ghosts.length) {
        // Out of slots: recycle the oldest dying node immediately.
        const g = this.ghosts.shift() as Ghost;
        slot = g.slot;
      }
      if (slot === undefined) continue;
      this.nodeSlotOf.set(n.id, slot);
      this.slotColor[slot] = n.color;
      this.slotSpawnT[slot] = animateSpawn ? 0 : 1;
    }
    for (const n of this.world.nodes) {
      const slot = this.nodeSlotOf.get(n.id);
      if (slot !== undefined) this.slotColor[slot] = n.color;
    }
    // springs
    const alive = new Set<number>();
    for (const s of this.world.springs) {
      alive.add(s.id);
      if (!this.edgeSlotOf.has(s.id)) {
        const slot = this.freeEdgeSlots.pop();
        if (slot !== undefined) this.edgeSlotOf.set(s.id, slot);
      }
    }
    for (const [id, slot] of this.edgeSlotOf) {
      if (!alive.has(id)) {
        this.edgeSlotOf.delete(id);
        this.freeEdgeSlots.push(slot);
      }
    }
    this.structureDirty = true;
    this.frameDirty = true;
  }

  getRenderModel(): RenderModel {
    const nodes = [];
    for (let slot = 0; slot < NODE_SLOTS; slot++) {
      if (this.slotColor[slot] >= 0) nodes.push({ slot, color: this.slotColor[slot] });
    }
    const edges = Array.from(this.edgeSlotOf.values()).sort((a, b) => a - b);
    const particles = [];
    if (this.particlesAlive > 0) {
      for (let i = 0; i < PARTICLE_SLOTS; i++) {
        if (this.particles[i].alive) particles.push({ slot: i, color: this.particles[i].color });
      }
    }
    const hints: number[] = [];
    if (this.tutorialStep >= 0 && this.tutorialStep <= 2) {
      const ids = this.tutorialStep === 2 ? this.tutorialNodeIds : this.tutorialNodeIds.slice(0, 1);
      for (const id of ids) {
        const slot = this.nodeSlotOf.get(id);
        if (slot !== undefined) hints.push(slot);
      }
    }
    const preview = [];
    for (const id of this.previewIds) {
      const slot = this.nodeSlotOf.get(id);
      if (slot !== undefined) preview.push({ slot, color: this.previewColor });
    }
    return { version: this.renderVersion, nodes, edges, particles, hints, preview };
  }

  /**
   * Writes the current visual state into `out` (see FrameLayout).
   * Returns false if nothing changed since the last call (caller can skip
   * the transfer to the UI thread).
   */
  writeFrame(out: number[]): boolean {
    if (!this.frameDirty) return false;
    this.frameDirty = false;
    const grabScale = this.cfg.input.grabScale - 1;

    const selSlot = this.world.drag ? (this.nodeSlotOf.get(this.world.drag.nodeId) ?? -1) : this.selectedSlot;
    if (this.world.drag) this.selectedSlot = selSlot;
    if (this.selectAmount <= 0.001 && !this.world.drag) this.selectedSlot = -1;
    out[H_SELECTED_SLOT] = this.selectedSlot;
    out[H_SELECTED_COLOR] = this.selectedColor;
    out[H_TIME] = this.time;
    out[H_SELECT_AMOUNT] = this.selectAmount;
    out[H_PREVIEW_SIZE] = this.previewSize;

    for (const n of this.world.nodes) {
      const slot = this.nodeSlotOf.get(n.id);
      if (slot === undefined) continue;
      const b = NODE_BASE + slot * NODE_STRIDE;
      const spawn = this.slotSpawnT[slot];
      let scale = spawn >= 1 ? 1 : Math.max(0, easeOutBack(spawn));
      if (slot === this.selectedSlot) scale *= 1 + grabScale * this.selectAmount;
      out[b] = n.x;
      out[b + 1] = n.y;
      out[b + 2] = scale;
      out[b + 3] = 1;
    }
    for (const g of this.ghosts) {
      const b = NODE_BASE + g.slot * NODE_STRIDE;
      // quick flash-up, then shrink away
      const t = g.t;
      const scale = t < 0.25 ? 1 + 0.3 * (t / 0.25) : 1.3 * (1 - (t - 0.25) / 0.75);
      out[b] = g.x;
      out[b + 1] = g.y;
      out[b + 2] = Math.max(0, scale);
      out[b + 3] = t < 0.25 ? 1 : Math.max(0, 1 - (t - 0.25) / 0.75);
    }

    const byId = new Map<number, GameNode>();
    for (const n of this.world.nodes) byId.set(n.id, n);
    for (const s of this.world.springs) {
      const slot = this.edgeSlotOf.get(s.id);
      if (slot === undefined) continue;
      const a = byId.get(s.a);
      const c = byId.get(s.b);
      if (!a || !c) continue;
      const b = EDGE_BASE + slot * EDGE_STRIDE;
      const d = Math.hypot(c.x - a.x, c.y - a.y);
      out[b] = a.x;
      out[b + 1] = a.y;
      out[b + 2] = c.x;
      out[b + 3] = c.y;
      out[b + 4] = (d - s.restLength) / s.restLength;
    }

    for (let i = 0; i < PARTICLE_SLOTS; i++) {
      const p = this.particles[i];
      const b = PARTICLE_BASE + i * PARTICLE_STRIDE;
      if (!p.alive) {
        out[b + 3] = 0;
        continue;
      }
      const k = p.life / p.maxLife;
      out[b] = p.x;
      out[b + 1] = p.y;
      out[b + 2] = p.size * (0.4 + 0.6 * k);
      out[b + 3] = k;
    }
    return true;
  }

  /** Debug / test helper: base points of a group of `size`. */
  static basePoints(size: number): number {
    return baseScoreForGroup(size);
  }
}
