import { createDomainEventBus, type EventBus } from '../shared/eventBus';
import { RUN_SNAPSHOT_KIND, RUN_SNAPSHOT_VERSION, TRAY_SIZE, type BombResult, type BuffId, type DifficultyMode, type DomainEventMap, type GameMode, type ObjectiveModifiers, type ObjectiveProgressState, type ObjectiveType, type PieceDefinition, type PieceInstance, type PlaceResult, type RewardCardId, type RunCommand, type RunFailReason, type RunPhase, type RunSnapshot, type RunStateView, type StageIntensity } from '../shared/types';
import { Board } from './board';
import { BuffManager, detonateBoardArea, isBuffId } from './buffs';
import { DEFAULT_DIFFICULTY, DEFAULT_STAGE_INTENSITY, getBossClearBonusMultiplier, getStageClearBonusMultiplier, getStageIntensityBonusMultiplier, getStageSpawnerConfig, rollStageIntensity, spawnHazardDropTiles } from './difficulty';
import { DEFAULT_GAME_MODE, createClassicEndlessObjective, evaluateClassicMove, resolveModeStartConfig } from './gameModes';
import { createObjectiveConfig, createObjectiveState, evaluateObjectiveExternalProgress, evaluateObjectiveMove, getObjectiveFailReason, isBossObjectiveType, selectObjectiveType } from './objectives';
import { getPieceById } from './pieces';
import { findDensestBombCenter } from './rewardEngine';
import { createRng, type Rng } from './rng';
import { cloneObjectiveProgress, clonePieceInstance, parseRunSnapshotJson } from './runSnapshot';
import { ScoreTracker, type ScoreBreakdown, type ScoringModifiers } from './scoring';
import { PieceSpawner } from './spawner';
import { applyRewardCardEffect, emitScoreGained, populateStageBoard } from './stageFlowHelper';

export { RUN_SNAPSHOT_KIND, RUN_SNAPSHOT_VERSION, parseRunSnapshotJson, type RunSnapshot, type RunStateView };
export interface RunControllerOptions {
  readonly seed?: number | string; readonly gameMode?: GameMode; readonly dailyDateKey?: string | null; readonly difficulty?: DifficultyMode; readonly eventBus?: EventBus<DomainEventMap>;
  readonly forcedObjective?: ObjectiveType; readonly objectiveModifiers?: ObjectiveModifiers; readonly scoringModifiers?: ScoringModifiers;
}
export interface RunCommandResult { readonly ok: boolean; readonly phase: RunPhase; readonly placeResult?: PlaceResult; readonly scoreBreakdown?: ScoreBreakdown; readonly bombResult?: BombResult; }
interface MutableObjectiveState extends Omit<ObjectiveProgressState, 'elapsedTimeSeconds' | 'remainingTimeSeconds' | 'hazardMoveCounter'> { elapsedTimeSeconds: number; remainingTimeSeconds: number | null; hazardMoveCounter: number; }
const toMutableObj = (state: ObjectiveProgressState): MutableObjectiveState => cloneObjectiveProgress(state) as MutableObjectiveState;

export class RunController {
  private readonly eventBus: EventBus<DomainEventMap>;
  private readonly baseObjectiveModifiers?: ObjectiveModifiers;
  private readonly baseScoringModifiers?: ScoringModifiers;
  private readonly tray: (PieceInstance | null)[] = [null, null, null]; private readonly trayDefsScratch: (PieceDefinition | null)[] = [null, null, null]; private readonly buffs = new BuffManager();
  private seed = 0; private gameMode: GameMode = DEFAULT_GAME_MODE; private dailyDateKey: string | null = null; private difficulty: DifficultyMode = DEFAULT_DIFFICULTY; private stageIntensity: StageIntensity = DEFAULT_STAGE_INTENSITY; private rng: Rng = createRng(0);
  private board = new Board(); private spawner = new PieceSpawner(); private scoreTracker = new ScoreTracker();
  private stageNumber = 1; private phase: RunPhase = 'PLAYING'; private failReason: RunFailReason | null = null;
  private lastObjectiveType: ObjectiveType | null = null; private lastBossType: ObjectiveType | null = null; private lastStageIntensity: StageIntensity | null = null; private moveCount = 0; private lastStageBonus = 0;
  private objective: MutableObjectiveState = toMutableObj(createObjectiveState(createObjectiveConfig('SCORE_TARGET', 1)));

  constructor(options: RunControllerOptions = {}) {
    this.eventBus = options.eventBus ?? createDomainEventBus();
    this.baseObjectiveModifiers = options.objectiveModifiers; this.baseScoringModifiers = options.scoringModifiers;
    this.gameMode = options.gameMode ?? DEFAULT_GAME_MODE; this.dailyDateKey = options.dailyDateKey ?? null;
    this.difficulty = options.difficulty ?? DEFAULT_DIFFICULTY;
    this.startRun(options.seed ?? 1, options.forcedObjective, this.difficulty, this.gameMode, this.dailyDateKey);
  }

  getEventBus(): EventBus<DomainEventMap> { return this.eventBus; } getBoard(): Board { return this.board; }
  getGameMode(): GameMode { return this.gameMode; } getDailyDateKey(): string | null { return this.dailyDateKey; } getDifficulty(): DifficultyMode { return this.difficulty; }
  getTraySlot(slotIndex: number): PieceInstance | null { return this.tray[slotIndex] ?? null; } getPhase(): RunPhase { return this.phase; }
  getRemainingTimeSeconds(): number | null { return this.objective.remainingTimeSeconds; } getBuffLevel(buffId: BuffId): number { return this.buffs.getLevel(buffId); }

  hasAnyValidMove(): boolean {
    for (let i = 0; i < TRAY_SIZE; i += 1) { const p = this.tray[i]; this.trayDefsScratch[i] = p ? getPieceById(p.defId) : null; }
    return this.board.hasAnyValidMove(this.trayDefsScratch);
  }

  getState(): RunStateView {
    const sc = this.scoreTracker.getState();
    return {
      seed: this.seed, gameMode: this.gameMode, dailyDateKey: this.dailyDateKey, difficulty: this.difficulty, stageIntensity: this.stageIntensity, stageNumber: this.stageNumber, phase: this.phase,
      failReason: this.failReason, lastObjectiveType: this.lastObjectiveType, moveCount: this.moveCount,
      lastStageBonus: this.lastStageBonus, stageScore: sc.stageScore, runScore: sc.runScore,
      comboCount: sc.comboCount, maxComboInStage: sc.maxComboInStage, occupiedCells: this.board.getOccupiedCount(),
      coreCount: this.board.getCoreCount(), hasAnyValidMove: this.hasAnyValidMove(),
      objective: cloneObjectiveProgress(this.objective), tray: this.tray.map(clonePieceInstance), buffs: this.buffs.exportSnapshot(),
    };
  }

  dispatch(cmd: RunCommand): RunCommandResult {
    switch (cmd.type) {
      case 'START_RUN': this.startRun(cmd.seed, cmd.forcedObjective, cmd.difficulty, cmd.gameMode, cmd.dailyDateKey); return { ok: true, phase: this.phase };
      case 'PLACE_PIECE': return this.placePiece(cmd.slotIndex, cmd.row, cmd.col);
      case 'TICK_TIMER': return { ok: this.tickTimer(cmd.dtSeconds), phase: this.phase };
      case 'NEXT_STAGE': return { ok: this.advanceToNextStage(cmd), phase: this.phase };
      case 'PICK_BUFF': return { ok: this.pickBuff(cmd.buffId), phase: this.phase };
      case 'PICK_REWARD': return { ok: this.pickReward(cmd.cardId), phase: this.phase };
      case 'USE_REROLL': return { ok: this.useReroll(), phase: this.phase };
      case 'USE_BOMB': return this.useBomb(cmd.row, cmd.col);
      case 'DEBUG_GRANT_BUFF': return { ok: this.debugGrantBuff(cmd.buffId), phase: this.phase };
      case 'DEBUG_GRANT_REWARD': return { ok: this.debugGrantReward(cmd.cardId), phase: this.phase };
      case 'DEBUG_WIN_STAGE': return { ok: this.debugWinStage(), phase: this.phase };
      case 'DEBUG_TRIGGER_FAIL': return { ok: this.debugTriggerFail(cmd.reason), phase: this.phase };
      case 'DEBUG_SELECT_OBJECTIVE': return { ok: this.debugSelectObjective(cmd.objectiveType), phase: this.phase };
      case 'DEBUG_REDEAL_TRAY': return { ok: this.debugRedealTray(), phase: this.phase };
      case 'DEBUG_CLEAR_BOARD': return { ok: this.debugClearBoard(), phase: this.phase };
      case 'DEBUG_SPAWN_CORE': return { ok: this.debugSpawnCoreTiles(cmd.count), phase: this.phase };
    }
  }
  startRun(seed: number | string, forcedObjective?: ObjectiveType, difficulty?: DifficultyMode, gameMode?: GameMode, dailyDateKey?: string | null): void {
    const resolved = resolveModeStartConfig({ gameMode: gameMode ?? this.gameMode, seed, difficulty: difficulty ?? this.difficulty, dailyDateKey: dailyDateKey !== undefined ? dailyDateKey : this.dailyDateKey });
    this.seed = resolved.seed; this.gameMode = resolved.gameMode; this.dailyDateKey = resolved.dailyDateKey; this.difficulty = resolved.difficulty;
    this.rng = createRng(this.seed); this.board = new Board(); this.spawner = new PieceSpawner(getStageSpawnerConfig(1, this.difficulty));
    this.scoreTracker = new ScoreTracker(); this.buffs.reset();
    this.stageNumber = 1; this.lastObjectiveType = null; this.lastBossType = null; this.lastStageIntensity = null; this.moveCount = 0; this.lastStageBonus = 0;
    this.setupStage(1, forcedObjective, true);
  }
  placePiece(slotIndex: number, originRow: number, originCol: number): RunCommandResult {
    if (this.phase !== 'PLAYING') return { ok: false, phase: this.phase };
    const piece = this.tray[slotIndex];
    if (!piece) return { ok: false, phase: this.phase };
    const def = getPieceById(piece.defId);
    const placeResult = this.board.placePiece(def, originRow, originCol, piece.colorId);
    if (!placeResult.placed) return { ok: false, phase: this.phase, placeResult };
    this.moveCount += 1; this.tray[slotIndex] = null;
    const scoreBreakdown = this.scoreTracker.recordPlacement(placeResult, this.buffs.getScoringModifiers(this.baseScoringModifiers));
    const sc = this.scoreTracker.getState();
    this.eventBus.emit('PIECE_PLACED', { pieceId: def.id, originRow, originCol, colorId: piece.colorId, placedCells: placeResult.placedCells });
    if (placeResult.linesCleared > 0) this.eventBus.emit('LINES_CLEARED', { rows: placeResult.clearedRows, cols: placeResult.clearedCols, clearedCells: placeResult.clearedCells, linesCleared: placeResult.linesCleared, clearedCoreCount: placeResult.clearedCoreCount, clearedGoldCount: placeResult.clearedGoldCount, isAllClear: placeResult.isAllClear });
    if (placeResult.clearedCoreCount > 0) this.eventBus.emit('CORE_BROKEN', { clearedCount: placeResult.clearedCoreCount, remainingCount: placeResult.remainingCoreCount });
    if (scoreBreakdown.didTriggerComboHit) this.eventBus.emit('COMBO_HIT', { comboCount: scoreBreakdown.comboCount, multiplier: scoreBreakdown.comboMultiplier, pointsAwarded: scoreBreakdown.totalPoints });
    emitScoreGained(this.eventBus, scoreBreakdown.totalPoints, placeResult.linesCleared > 0 ? 'CLEAR' : 'PLACE', sc.runScore, {
      placementPoints: scoreBreakdown.placementPoints, lineClearPoints: scoreBreakdown.lineClearPoints, comboCount: scoreBreakdown.comboCount, linesCleared: placeResult.linesCleared,
      clearedRowsCount: placeResult.clearedRows.length, clearedColsCount: placeResult.clearedCols.length, isAllClear: placeResult.isAllClear, clearedGoldCount: placeResult.clearedGoldCount,
      originCells: placeResult.linesCleared > 0 ? placeResult.clearedCells : placeResult.placedCells,
    });
    this.objective = toMutableObj(this.gameMode === 'CLASSIC'
      ? evaluateClassicMove(this.objective, { stageScore: sc.stageScore, moveScore: scoreBreakdown.totalPoints, linesCleared: placeResult.linesCleared, clearedRowsCount: placeResult.clearedRows.length, clearedColsCount: placeResult.clearedCols.length })
      : evaluateObjectiveMove(this.objective, { stageScore: sc.stageScore, moveScore: scoreBreakdown.totalPoints, linesCleared: placeResult.linesCleared, clearedRowsCount: placeResult.clearedRows.length, clearedColsCount: placeResult.clearedCols.length, clearedGoldCount: placeResult.clearedGoldCount, comboCount: scoreBreakdown.comboCount, maxComboInStage: sc.maxComboInStage, clearedCoreCount: placeResult.clearedCoreCount, remainingCoreCount: placeResult.remainingCoreCount }));
    this.emitObjectiveProgress();
    if (this.gameMode !== 'CLASSIC' && this.objective.completed) { this.completeCurrentStage(); return { ok: true, phase: this.phase, placeResult, scoreBreakdown }; }
    if (this.gameMode !== 'CLASSIC') {
      if (this.objective.config.type === 'CORE_BREAKER' && placeResult.clearedCoreCount > 0) this.objective.hazardMoveCounter = 0;
      this.tickSurvivalHazard();
      const gilded = this.buffs.tickMidasAfterPlacement(this.board, this.rng);
      if (gilded.length > 0) this.eventBus.emit('GOLD_TILES_SPAWNED', { cells: gilded, triggerMoveCount: this.moveCount });
    }
    if (this.tray[0] === null && this.tray[1] === null && this.tray[2] === null) this.dealFreshTray();
    this.evaluateFailCondition();
    return { ok: true, phase: this.phase, placeResult, scoreBreakdown };
  }
  tickTimer(dtSeconds: number): boolean {
    if (this.gameMode === 'CLASSIC' || this.phase !== 'PLAYING' || this.objective.config.type !== 'TIME_ATTACK' || this.objective.completed || !Number.isFinite(dtSeconds) || dtSeconds <= 0) return false;
    const nextRemaining = Math.max(0, (this.objective.remainingTimeSeconds ?? 0) - dtSeconds);
    this.objective.elapsedTimeSeconds += dtSeconds; this.objective.remainingTimeSeconds = nextRemaining;
    if (nextRemaining <= 0) { this.failRun('TIME_UP'); return true; }
    return false;
  }
  pickBuff(buffId: BuffId): boolean { return this.pickReward(buffId); }
  pickReward(cardId: RewardCardId): boolean {
    if (this.phase !== 'STAGE_CLEARED') return false;
    const offered = this.buffs.getPendingOffers().some((o) => o.cardId === cardId) || (isBuffId(cardId) && this.buffs.getPendingChoices().includes(cardId));
    if (!offered) return false;
    const summary = applyRewardCardEffect(this.makeRewardCtx(), cardId, false);
    if (!summary) return false;
    this.buffs.setLastRewardSummary(summary); this.buffs.clearPendingChoices();
    this.eventBus.emit('REWARD_PICKED', { summary, viaDebug: false });
    return this.advanceToNextStage({ preserveRewardSummary: true });
  }
  useReroll(): boolean {
    if (this.phase !== 'PLAYING' || !this.buffs.consumeReroll()) return false;
    this.eventBus.emit('REROLL_USED', { remainingCharges: this.buffs.getRerollCharges(), pieces: this.dealFreshTray() });
    this.evaluateFailCondition(); return true;
  }
  useBomb(centerRow: number, centerCol: number): RunCommandResult {
    if (this.phase !== 'PLAYING' || this.buffs.getBombCharges() <= 0) return { ok: false, phase: this.phase };
    const bombResult = detonateBoardArea(this.board, centerRow, centerCol, 1, this.buffs.getStageModifierEffects().goldTileBonusExtra);
    if (!bombResult.detonated) return { ok: false, phase: this.phase, bombResult };
    this.buffs.consumeBomb(); this.applyBlastResult(bombResult, this.buffs.getBombCharges());
    if (this.phase === 'PLAYING') this.evaluateFailCondition();
    return { ok: true, phase: this.phase, bombResult };
  }
  advanceToNextStage(options?: { readonly forcedObjective?: ObjectiveType; readonly allowFromAnyPhase?: boolean; readonly preserveRewardSummary?: boolean }): boolean {
    if (this.gameMode === 'CLASSIC') return false;
    if (!options?.allowFromAnyPhase && this.phase !== 'STAGE_CLEARED') return false;
    if (!options?.preserveRewardSummary) this.buffs.setLastRewardSummary(null);
    this.stageNumber += 1; this.setupStage(this.stageNumber, options?.forcedObjective, false); return true;
  }
  debugGrantBuff(buffId: BuffId): boolean { return this.debugGrantReward(buffId); }
  debugGrantReward(cardId: RewardCardId): boolean {
    const summary = applyRewardCardEffect(this.makeRewardCtx(), cardId, true);
    if (!summary) return false;
    if (this.phase === 'PLAYING' && cardId === 'POCKET_MAGNET') {
      this.spawner = new PieceSpawner(getStageSpawnerConfig(this.stageNumber, this.difficulty, this.buffs.getSpawnerModifiers(), this.stageIntensity), this.spawner.getNextInstanceId());
    }
    this.eventBus.emit('REWARD_PICKED', { summary, viaDebug: true }); return true;
  }
  debugWinStage(): boolean {
    if (this.gameMode === 'CLASSIC' || this.phase !== 'PLAYING') return false;
    this.objective = { ...this.objective, current: this.objective.config.target, completed: true };
    this.emitObjectiveProgress(); this.completeCurrentStage(); return true;
  }
  debugTriggerFail(reason?: RunFailReason): boolean {
    if (this.phase === 'RUN_OVER') return false;
    const fb: RunFailReason = this.objective.config.timeLimitSeconds !== null ? 'TIME_UP' : this.objective.config.moveLimit !== null ? 'OUT_OF_MOVES' : 'NO_VALID_MOVES';
    this.failRun(reason ?? fb); return true;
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
      kind: RUN_SNAPSHOT_KIND, version: RUN_SNAPSHOT_VERSION, seed: this.seed, gameMode: this.gameMode, dailyDateKey: this.dailyDateKey, difficulty: this.difficulty, stageIntensity: this.stageIntensity,
      rngState: this.rng.getState(), nextPieceInstanceId: this.spawner.getNextInstanceId(), stageNumber: this.stageNumber, phase: this.phase, failReason: this.failReason,
      lastObjectiveType: this.lastObjectiveType, lastBossType: this.lastBossType, lastStageIntensity: this.lastStageIntensity, moveCount: this.moveCount, lastStageBonus: this.lastStageBonus,
      boardCells: this.board.toArray(), tray: this.tray.map(clonePieceInstance), scoreState: this.scoreTracker.getState(), objective: cloneObjectiveProgress(this.objective), buffs: this.buffs.exportSnapshot(),
    };
  }
  exportSnapshotJson(pretty = false): string { return JSON.stringify(this.exportSnapshot(), null, pretty ? 2 : undefined); }
  importSnapshot(snapshot: RunSnapshot): void {
    const v = parseRunSnapshotJson(JSON.stringify(snapshot));
    this.seed = v.seed; this.gameMode = v.gameMode ?? DEFAULT_GAME_MODE; this.dailyDateKey = v.dailyDateKey ?? null; this.difficulty = v.difficulty; this.stageIntensity = v.stageIntensity ?? DEFAULT_STAGE_INTENSITY; this.rng = createRng(v.seed); this.rng.setState(v.rngState);
    this.buffs.importSnapshot(v.buffs);
    this.spawner = new PieceSpawner(getStageSpawnerConfig(v.stageNumber, v.difficulty, this.buffs.getSpawnerModifiers(), this.stageIntensity), v.nextPieceInstanceId);
    this.board = Board.fromArray(v.boardCells); this.scoreTracker = new ScoreTracker(); this.scoreTracker.setState(v.scoreState);
    this.stageNumber = v.stageNumber; this.phase = v.phase; this.failReason = v.failReason; this.lastObjectiveType = v.lastObjectiveType; this.lastBossType = v.lastBossType ?? null; this.lastStageIntensity = v.lastStageIntensity ?? null;
    this.moveCount = v.moveCount; this.lastStageBonus = v.lastStageBonus; this.objective = toMutableObj(v.objective);
    for (let i = 0; i < TRAY_SIZE; i += 1) this.tray[i] = clonePieceInstance(v.tray[i]);
  }
  private makeRewardCtx() { return { buffs: this.buffs, rng: this.rng, scoreTracker: this.scoreTracker, eventBus: this.eventBus, phase: this.phase, getObjective: () => this.objective, setObjective: (next: ObjectiveProgressState) => { this.objective = toMutableObj(next); }, emitObjectiveProgress: () => this.emitObjectiveProgress() }; }
  private applyBlastResult(bombResult: BombResult, remainingBombCharges: number): void {
    if (bombResult.bonusPoints > 0) { this.scoreTracker.addBonusPoints(bombResult.bonusPoints); emitScoreGained(this.eventBus, bombResult.bonusPoints, 'BOMB', this.scoreTracker.getState().runScore, { isAllClear: bombResult.isAllClear, clearedGoldCount: bombResult.clearedGoldCount, originCells: bombResult.destroyedCells }); }
    this.eventBus.emit('BOMB_DETONATED', { centerRow: bombResult.centerRow, centerCol: bombResult.centerCol, destroyedCells: bombResult.destroyedCells, clearedCoreCount: bombResult.clearedCoreCount, clearedGoldCount: bombResult.clearedGoldCount, bonusPoints: bombResult.bonusPoints, remainingCharges: remainingBombCharges });
    if (bombResult.clearedCoreCount > 0) this.eventBus.emit('CORE_BROKEN', { clearedCount: bombResult.clearedCoreCount, remainingCount: bombResult.remainingCoreCount });
    if (bombResult.clearedCoreCount > 0 || bombResult.clearedGoldCount > 0 || bombResult.bonusPoints > 0) {
      this.objective = toMutableObj(evaluateObjectiveExternalProgress(this.objective, { stageScore: this.scoreTracker.getState().stageScore, clearedCoreCount: bombResult.clearedCoreCount, remainingCoreCount: bombResult.remainingCoreCount, clearedGoldCount: bombResult.clearedGoldCount }));
      this.emitObjectiveProgress(); if (this.gameMode !== 'CLASSIC' && this.objective.completed) this.completeCurrentStage();
    }
  }
  private setupStage(stageNumber: number, forcedObjective: ObjectiveType | undefined, isRunStart: boolean): void {
    this.board.clear(); this.scoreTracker.startNewStage(); this.buffs.resetStageCharges();
    this.phase = 'PLAYING'; this.failReason = null; this.lastStageBonus = 0;
    if (this.gameMode === 'CLASSIC') {
      this.stageIntensity = DEFAULT_STAGE_INTENSITY; this.spawner = new PieceSpawner(getStageSpawnerConfig(1, 'NORMAL'), this.spawner.getNextInstanceId());
      this.objective = toMutableObj(createClassicEndlessObjective());
      if (isRunStart) this.eventBus.emit('RUN_STARTED', { seed: this.seed, gameMode: this.gameMode, dailyDateKey: null, difficulty: this.difficulty, stageNumber: 1, objectiveType: 'SCORE_TARGET' });
      this.eventBus.emit('STAGE_STARTED', { stageNumber: 1, difficulty: this.difficulty, stageIntensity: this.stageIntensity, objectiveType: 'SCORE_TARGET', target: 0, coreCount: 0, obstacleCount: 0, goldCount: 0 });
      this.dealFreshTray(); this.emitObjectiveProgress(); return;
    }
    this.stageIntensity = rollStageIntensity(stageNumber, this.difficulty, this.rng, isRunStart ? null : this.lastStageIntensity);
    this.lastStageIntensity = this.stageIntensity;
    this.spawner = new PieceSpawner(getStageSpawnerConfig(stageNumber, this.difficulty, this.buffs.getSpawnerModifiers(), this.stageIntensity), this.spawner.getNextInstanceId());
    const objectiveType = selectObjectiveType(stageNumber, this.lastObjectiveType, this.rng, forcedObjective, this.lastBossType);
    this.lastObjectiveType = objectiveType; if (isBossObjectiveType(objectiveType)) this.lastBossType = objectiveType;
    const config = createObjectiveConfig(objectiveType, stageNumber, this.buffs.getObjectiveModifiers(this.baseObjectiveModifiers), this.difficulty, this.stageIntensity, this.rng);
    const seeded = populateStageBoard(this.board, config, stageNumber, this.difficulty, objectiveType, this.buffs, this.rng, this.stageIntensity);
    this.objective = toMutableObj(seeded.objective);
    if (isRunStart) this.eventBus.emit('RUN_STARTED', { seed: this.seed, gameMode: this.gameMode, dailyDateKey: this.dailyDateKey, difficulty: this.difficulty, stageNumber, objectiveType });
    this.eventBus.emit('STAGE_STARTED', { stageNumber, difficulty: this.difficulty, stageIntensity: this.stageIntensity, objectiveType, target: this.objective.config.target, coreCount: seeded.coreCount, obstacleCount: seeded.obstacleCount, goldCount: seeded.goldCount });
    this.dealFreshTray(); this.emitObjectiveProgress();
  }
  private tickSurvivalHazard(): void {
    const interval = this.objective.config.hazardIntervalMoves; const drop = this.objective.config.hazardDropCount;
    if (!interval || !drop || this.objective.completed) return;
    this.objective.hazardMoveCounter += 1; if (this.objective.hazardMoveCounter < interval) return;
    this.objective.hazardMoveCounter = 0; const cells = spawnHazardDropTiles(this.board, drop, this.rng);
    if (cells.length > 0) this.eventBus.emit('HAZARD_TILES_SPAWNED', { cells, triggerMoveCount: this.moveCount });
  }
  private dealFreshTray(): PieceInstance[] {
    const pieces = this.spawner.spawnTray(this.board, this.rng);
    for (let i = 0; i < TRAY_SIZE; i += 1) this.tray[i] = pieces[i] ?? null;
    this.eventBus.emit('TRAY_REFILLED', { pieces }); return pieces;
  }
  private evaluateFailCondition(): void {
    if (this.gameMode === 'CLASSIC') { if (!this.hasAnyValidMove()) this.failRun('NO_VALID_MOVES'); return; }
    const canContinueMoves = this.objective.config.moveLimit === null || (this.objective.remainingMoves ?? 1) > 0;
    if (!this.hasAnyValidMove() && !this.objective.completed && canContinueMoves && this.buffs.getShieldCharges() > 0 && this.buffs.consumeShield()) {
      const center = findDensestBombCenter(this.board);
      const blast = detonateBoardArea(this.board, center.row, center.col, 1, this.buffs.getStageModifierEffects().goldTileBonusExtra);
      this.eventBus.emit('SHIELD_TRIGGERED', { centerRow: center.row, centerCol: center.col, destroyedCells: blast.destroyedCells, remainingCharges: this.buffs.getShieldCharges() });
      if (blast.detonated) this.applyBlastResult(blast, this.buffs.getBombCharges());
      if (this.phase !== 'PLAYING') return;
      this.dealFreshTray();
    }
    const r = getObjectiveFailReason(this.objective, this.hasAnyValidMove() || this.buffs.getRerollCharges() > 0 || this.buffs.getBombCharges() > 0);
    if (r !== null) this.failRun(r);
  }
  private completeCurrentStage(): void {
    const bonusMult = getStageClearBonusMultiplier(this.difficulty) * getStageIntensityBonusMultiplier(this.stageIntensity) * getBossClearBonusMultiplier(isBossObjectiveType(this.objective.config.type)) * this.buffs.getStageBonusMultiplier();
    const summary = this.scoreTracker.completeStage(this.stageNumber, bonusMult);
    this.lastStageBonus = summary.stageBonus; this.phase = 'STAGE_CLEARED';
    const offers = this.buffs.rollOffers(this.rng);
    emitScoreGained(this.eventBus, summary.stageBonus, 'STAGE_BONUS', summary.runScore);
    this.eventBus.emit('STAGE_CLEARED', summary);
    if (offers.length > 0) {
      this.eventBus.emit('REWARD_OFFERED', { stageNumber: this.stageNumber, offers });
      const relicChoices = this.buffs.getPendingChoices();
      if (relicChoices.length > 0) this.eventBus.emit('BUFF_OFFERED', { stageNumber: this.stageNumber, choices: relicChoices });
    }
  }
  private failRun(reason: RunFailReason): void {
    this.phase = 'RUN_OVER'; this.failReason = reason;
    this.eventBus.emit('RUN_FAILED', { stageNumber: this.stageNumber, gameMode: this.gameMode, dailyDateKey: this.dailyDateKey, difficulty: this.difficulty, runScore: this.scoreTracker.getState().runScore, reason });
  }
  private emitObjectiveProgress(): void {
    this.eventBus.emit('OBJECTIVE_PROGRESS', { objectiveType: this.objective.config.type, current: this.objective.current, target: this.objective.config.target, completed: this.objective.completed });
  }
}
