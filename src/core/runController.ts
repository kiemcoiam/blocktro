import { createDomainEventBus, type EventBus } from '../shared/eventBus';
import {
  RUN_SNAPSHOT_KIND,
  RUN_SNAPSHOT_VERSION,
  TRAY_SIZE,
  type DomainEventMap,
  type ObjectiveModifiers,
  type ObjectiveProgressState,
  type ObjectiveType,
  type PieceDefinition,
  type PieceInstance,
  type PlaceResult,
  type RunCommand,
  type RunFailReason,
  type RunPhase,
  type RunSnapshot,
  type RunStateView,
} from '../shared/types';
import { Board } from './board';
import {
  createObjectiveConfig,
  createObjectiveState,
  evaluateObjectiveMove,
  getObjectiveFailReason,
  selectObjectiveType,
} from './objectives';
import { getPieceById } from './pieces';
import { createRng, normalizeSeed, type Rng } from './rng';
import { cloneObjectiveProgress, clonePieceInstance, parseRunSnapshotJson } from './runSnapshot';
import { ScoreTracker, type ScoreBreakdown, type ScoringModifiers } from './scoring';
import { PieceSpawner } from './spawner';

export { RUN_SNAPSHOT_KIND, RUN_SNAPSHOT_VERSION, parseRunSnapshotJson, type RunSnapshot, type RunStateView };

export interface RunControllerOptions {
  readonly seed?: number | string;
  readonly eventBus?: EventBus<DomainEventMap>;
  readonly forcedObjective?: ObjectiveType;
  readonly objectiveModifiers?: ObjectiveModifiers;
  readonly scoringModifiers?: ScoringModifiers;
}

export interface RunCommandResult {
  readonly ok: boolean;
  readonly phase: RunPhase;
  readonly placeResult?: PlaceResult;
  readonly scoreBreakdown?: ScoreBreakdown;
}

interface MutableObjectiveState extends Omit<ObjectiveProgressState, 'elapsedTimeSeconds' | 'remainingTimeSeconds'> {
  elapsedTimeSeconds: number;
  remainingTimeSeconds: number | null;
}

const toMutableObj = (state: ObjectiveProgressState): MutableObjectiveState =>
  cloneObjectiveProgress(state) as MutableObjectiveState;

export class RunController {
  private readonly eventBus: EventBus<DomainEventMap>;
  private readonly objectiveModifiers?: ObjectiveModifiers;
  private readonly scoringModifiers?: ScoringModifiers;
  private readonly tray: (PieceInstance | null)[] = [null, null, null];
  private readonly trayDefsScratch: (PieceDefinition | null)[] = [null, null, null];

  private seed = 0;
  private rng: Rng = createRng(0);
  private board = new Board();
  private spawner = new PieceSpawner();
  private scoreTracker = new ScoreTracker();
  private stageNumber = 1;
  private phase: RunPhase = 'PLAYING';
  private failReason: RunFailReason | null = null;
  private lastObjectiveType: ObjectiveType | null = null;
  private moveCount = 0;
  private lastStageBonus = 0;
  private objective: MutableObjectiveState = toMutableObj(createObjectiveState(createObjectiveConfig('SCORE_TARGET', 1)));

  constructor(options: RunControllerOptions = {}) {
    this.eventBus = options.eventBus ?? createDomainEventBus();
    this.objectiveModifiers = options.objectiveModifiers;
    this.scoringModifiers = options.scoringModifiers;
    this.startRun(options.seed ?? 1, options.forcedObjective);
  }

  getEventBus(): EventBus<DomainEventMap> { return this.eventBus; }
  getBoard(): Board { return this.board; }
  getTraySlot(slotIndex: number): PieceInstance | null { return this.tray[slotIndex] ?? null; }
  getPhase(): RunPhase { return this.phase; }
  getRemainingTimeSeconds(): number | null { return this.objective.remainingTimeSeconds; }

  hasAnyValidMove(): boolean {
    for (let i = 0; i < TRAY_SIZE; i += 1) {
      const piece = this.tray[i];
      this.trayDefsScratch[i] = piece ? getPieceById(piece.defId) : null;
    }
    return this.board.hasAnyValidMove(this.trayDefsScratch);
  }

  getState(): RunStateView {
    const sc = this.scoreTracker.getState();
    return {
      seed: this.seed, stageNumber: this.stageNumber, phase: this.phase, failReason: this.failReason,
      lastObjectiveType: this.lastObjectiveType, moveCount: this.moveCount, lastStageBonus: this.lastStageBonus,
      stageScore: sc.stageScore, runScore: sc.runScore, comboCount: sc.comboCount, maxComboInStage: sc.maxComboInStage,
      occupiedCells: this.board.getOccupiedCount(), coreCount: this.board.getCoreCount(),
      hasAnyValidMove: this.hasAnyValidMove(), objective: cloneObjectiveProgress(this.objective), tray: this.tray.map(clonePieceInstance),
    };
  }

  dispatch(cmd: RunCommand): RunCommandResult {
    switch (cmd.type) {
      case 'START_RUN': this.startRun(cmd.seed, cmd.forcedObjective); return { ok: true, phase: this.phase };
      case 'PLACE_PIECE': return this.placePiece(cmd.slotIndex, cmd.row, cmd.col);
      case 'TICK_TIMER': return { ok: this.tickTimer(cmd.dtSeconds), phase: this.phase };
      case 'NEXT_STAGE': return { ok: this.advanceToNextStage(cmd), phase: this.phase };
      case 'DEBUG_WIN_STAGE': return { ok: this.debugWinStage(), phase: this.phase };
      case 'DEBUG_TRIGGER_FAIL': return { ok: this.debugTriggerFail(cmd.reason), phase: this.phase };
      case 'DEBUG_SELECT_OBJECTIVE': return { ok: this.debugSelectObjective(cmd.objectiveType), phase: this.phase };
      case 'DEBUG_REDEAL_TRAY': return { ok: this.debugRedealTray(), phase: this.phase };
      case 'DEBUG_CLEAR_BOARD': return { ok: this.debugClearBoard(), phase: this.phase };
      case 'DEBUG_SPAWN_CORE': return { ok: this.debugSpawnCoreTiles(cmd.count), phase: this.phase };
    }
  }

  startRun(seed: number | string, forcedObjective?: ObjectiveType): void {
    this.seed = normalizeSeed(seed);
    this.rng = createRng(this.seed);
    this.board = new Board();
    this.spawner = new PieceSpawner();
    this.scoreTracker = new ScoreTracker();
    this.stageNumber = 1;
    this.lastObjectiveType = null;
    this.moveCount = 0;
    this.lastStageBonus = 0;
    this.setupStage(1, forcedObjective, true);
  }

  placePiece(slotIndex: number, originRow: number, originCol: number): RunCommandResult {
    if (this.phase !== 'PLAYING') return { ok: false, phase: this.phase };
    const piece = this.tray[slotIndex];
    if (!piece) return { ok: false, phase: this.phase };
    const def = getPieceById(piece.defId);
    const placeResult = this.board.placePiece(def, originRow, originCol, piece.colorId);
    if (!placeResult.placed) return { ok: false, phase: this.phase, placeResult };

    this.moveCount += 1;
    this.tray[slotIndex] = null;
    const scoreBreakdown = this.scoreTracker.recordPlacement(placeResult, this.scoringModifiers);
    const sc = this.scoreTracker.getState();

    this.eventBus.emit('PIECE_PLACED', { pieceId: def.id, originRow, originCol, colorId: piece.colorId, placedCells: placeResult.placedCells });
    if (placeResult.linesCleared > 0) {
      this.eventBus.emit('LINES_CLEARED', {
        rows: placeResult.clearedRows, cols: placeResult.clearedCols, clearedCells: placeResult.clearedCells,
        linesCleared: placeResult.linesCleared, clearedCoreCount: placeResult.clearedCoreCount,
        clearedGoldCount: placeResult.clearedGoldCount, isAllClear: placeResult.isAllClear,
      });
    }
    if (placeResult.clearedCoreCount > 0) {
      this.eventBus.emit('CORE_BROKEN', { clearedCount: placeResult.clearedCoreCount, remainingCount: placeResult.remainingCoreCount });
    }
    if (scoreBreakdown.didTriggerComboHit) {
      this.eventBus.emit('COMBO_HIT', { comboCount: scoreBreakdown.comboCount, multiplier: scoreBreakdown.comboMultiplier, pointsAwarded: scoreBreakdown.totalPoints });
    }

    this.objective = toMutableObj(evaluateObjectiveMove(this.objective, {
      stageScore: sc.stageScore, moveScore: scoreBreakdown.totalPoints, linesCleared: placeResult.linesCleared,
      comboCount: scoreBreakdown.comboCount, maxComboInStage: sc.maxComboInStage,
      clearedCoreCount: placeResult.clearedCoreCount, remainingCoreCount: placeResult.remainingCoreCount,
    }));
    this.emitObjectiveProgress();

    if (this.objective.completed) {
      this.completeCurrentStage();
      return { ok: true, phase: this.phase, placeResult, scoreBreakdown };
    }
    if (this.tray[0] === null && this.tray[1] === null && this.tray[2] === null) this.dealFreshTray();
    const failReason = getObjectiveFailReason(this.objective, this.hasAnyValidMove());
    if (failReason !== null) this.failRun(failReason);
    return { ok: true, phase: this.phase, placeResult, scoreBreakdown };
  }

  /** Zero-GC per-frame countdown for TIME_ATTACK stages. Returns true if run timed out. */
  tickTimer(dtSeconds: number): boolean {
    if (this.phase !== 'PLAYING' || this.objective.config.type !== 'TIME_ATTACK' || this.objective.completed || !Number.isFinite(dtSeconds) || dtSeconds <= 0) return false;
    const nextRemaining = Math.max(0, (this.objective.remainingTimeSeconds ?? 0) - dtSeconds);
    this.objective.elapsedTimeSeconds += dtSeconds;
    this.objective.remainingTimeSeconds = nextRemaining;
    if (nextRemaining <= 0) { this.failRun('TIME_UP'); return true; }
    return false;
  }

  advanceToNextStage(options?: { readonly forcedObjective?: ObjectiveType; readonly allowFromAnyPhase?: boolean }): boolean {
    if (!options?.allowFromAnyPhase && this.phase !== 'STAGE_CLEARED') return false;
    this.stageNumber += 1;
    this.setupStage(this.stageNumber, options?.forcedObjective, false);
    return true;
  }

  debugWinStage(): boolean {
    if (this.phase !== 'PLAYING') return false;
    this.objective = { ...this.objective, current: this.objective.config.target, completed: true };
    this.emitObjectiveProgress();
    this.completeCurrentStage();
    return true;
  }

  debugTriggerFail(reason?: RunFailReason): boolean {
    if (this.phase === 'RUN_OVER') return false;
    const fallback: RunFailReason = this.objective.config.type === 'TIME_ATTACK' ? 'TIME_UP' : this.objective.config.type === 'LINE_HUNTER' ? 'OUT_OF_MOVES' : 'NO_VALID_MOVES';
    this.failRun(reason ?? fallback);
    return true;
  }

  debugSelectObjective(objectiveType: ObjectiveType): boolean { this.setupStage(this.stageNumber, objectiveType, false); return true; }
  debugRedealTray(): boolean { if (this.phase !== 'PLAYING') return false; this.dealFreshTray(); return true; }
  debugClearBoard(): boolean { if (this.phase !== 'PLAYING') return false; this.board.clear(); return true; }

  debugSpawnCoreTiles(count: number): boolean {
    if (this.phase !== 'PLAYING') return false;
    const spawned = this.board.spawnCoreTiles(count, this.rng);
    if (this.objective.config.type === 'CORE_BREAKER' && spawned.length > 0 && !this.objective.completed) {
      const nextTarget = this.objective.config.target + spawned.length;
      this.objective = { ...this.objective, config: { ...this.objective.config, target: nextTarget, coreCount: nextTarget } };
      this.emitObjectiveProgress();
    }
    return true;
  }

  exportSnapshot(): RunSnapshot {
    return {
      kind: RUN_SNAPSHOT_KIND, version: RUN_SNAPSHOT_VERSION, seed: this.seed, rngState: this.rng.getState(),
      nextPieceInstanceId: this.spawner.getNextInstanceId(), stageNumber: this.stageNumber, phase: this.phase,
      failReason: this.failReason, lastObjectiveType: this.lastObjectiveType, moveCount: this.moveCount,
      lastStageBonus: this.lastStageBonus, boardCells: this.board.toArray(), tray: this.tray.map(clonePieceInstance),
      scoreState: this.scoreTracker.getState(), objective: cloneObjectiveProgress(this.objective),
    };
  }

  exportSnapshotJson(pretty = false): string { return JSON.stringify(this.exportSnapshot(), null, pretty ? 2 : undefined); }

  importSnapshot(snapshot: RunSnapshot): void {
    const v = parseRunSnapshotJson(JSON.stringify(snapshot));
    this.seed = v.seed; this.rng = createRng(v.seed); this.rng.setState(v.rngState);
    this.spawner = new PieceSpawner(undefined, v.nextPieceInstanceId);
    this.board = Board.fromArray(v.boardCells);
    this.scoreTracker = new ScoreTracker(); this.scoreTracker.setState(v.scoreState);
    this.stageNumber = v.stageNumber; this.phase = v.phase; this.failReason = v.failReason;
    this.lastObjectiveType = v.lastObjectiveType; this.moveCount = v.moveCount; this.lastStageBonus = v.lastStageBonus;
    this.objective = toMutableObj(v.objective);
    for (let i = 0; i < TRAY_SIZE; i += 1) this.tray[i] = clonePieceInstance(v.tray[i]);
  }

  private setupStage(stageNumber: number, forcedObjective: ObjectiveType | undefined, isRunStart: boolean): void {
    this.board.clear(); this.scoreTracker.startNewStage();
    this.phase = 'PLAYING'; this.failReason = null; this.lastStageBonus = 0;
    const objectiveType = selectObjectiveType(stageNumber, this.lastObjectiveType, this.rng, forcedObjective);
    this.lastObjectiveType = objectiveType;
    const config = createObjectiveConfig(objectiveType, stageNumber, this.objectiveModifiers);
    const spawnedCores = config.coreCount ? this.board.spawnCoreTiles(config.coreCount, this.rng) : [];
    this.objective = toMutableObj(createObjectiveState(config, config.type === 'CORE_BREAKER' ? spawnedCores.length : undefined));
    if (isRunStart) this.eventBus.emit('RUN_STARTED', { seed: this.seed, stageNumber, objectiveType });
    this.eventBus.emit('STAGE_STARTED', { stageNumber, objectiveType, target: this.objective.config.target, coreCount: spawnedCores.length });
    this.dealFreshTray();
    this.emitObjectiveProgress();
  }

  private dealFreshTray(): void {
    const pieces = this.spawner.spawnTray(this.board, this.rng);
    for (let i = 0; i < TRAY_SIZE; i += 1) this.tray[i] = pieces[i] ?? null;
    this.eventBus.emit('TRAY_REFILLED', { pieces });
  }

  private completeCurrentStage(): void {
    const summary = this.scoreTracker.completeStage(this.stageNumber);
    this.lastStageBonus = summary.stageBonus; this.phase = 'STAGE_CLEARED';
    this.eventBus.emit('STAGE_CLEARED', summary);
  }

  private failRun(reason: RunFailReason): void {
    this.phase = 'RUN_OVER'; this.failReason = reason;
    this.eventBus.emit('RUN_FAILED', { stageNumber: this.stageNumber, runScore: this.scoreTracker.getState().runScore, reason });
  }

  private emitObjectiveProgress(): void {
    this.eventBus.emit('OBJECTIVE_PROGRESS', {
      objectiveType: this.objective.config.type, current: this.objective.current,
      target: this.objective.config.target, completed: this.objective.completed,
    });
  }
}
