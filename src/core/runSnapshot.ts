import {
  BOARD_CELL_COUNT,
  RUN_SNAPSHOT_KIND,
  RUN_SNAPSHOT_VERSION,
  TRAY_SIZE,
  type BuffId,
  type BuffSnapshot,
  type BuffStack,
  type DifficultyMode,
  type ObjectiveProgressState,
  type ObjectiveType,
  type PactId,
  type PieceInstance,
  type RewardOffer,
  type RewardResolutionSummary,
  type RunFailReason,
  type RunPhase,
  type RunSnapshot,
  type StageBoostId,
} from '../shared/types';
import { Board } from './board';
import {
  MAX_BUFF_LEVEL,
  getRewardCardCategory,
  isBuffId,
  isMysteryOutcomeKind,
  isPactId,
  isRewardCardId,
  isStageBoostId,
} from './buffs';
import { DEFAULT_DIFFICULTY, DEFAULT_STAGE_INTENSITY, isDifficultyMode, isStageIntensity } from './difficulty';
import { DEFAULT_GAME_MODE, isDailyDateKey, isGameMode } from './gameModes';
import { isObjectiveType } from './objectives';
import { getPieceById } from './pieces';
import { normalizeSeed } from './rng';

const isPhase = (v: unknown): v is RunPhase => v === 'PLAYING' || v === 'STAGE_CLEARED' || v === 'RUN_OVER';
const isFailReason = (v: unknown): v is RunFailReason =>
  v === 'NO_VALID_MOVES' || v === 'TIME_UP' || v === 'OUT_OF_MOVES';
const nonNegOrZero = (v: unknown): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0;

export function clonePieceInstance(piece: PieceInstance | null | undefined): PieceInstance | null {
  return piece ? { instanceId: piece.instanceId, defId: piece.defId, colorId: piece.colorId } : null;
}

export function cloneObjectiveProgress(state: ObjectiveProgressState): ObjectiveProgressState {
  const cfg = state.config;
  return {
    ...state,
    multiClearsCount: nonNegOrZero(state.multiClearsCount),
    goldClearedCount: nonNegOrZero(state.goldClearedCount),
    rowsClearedCount: nonNegOrZero(state.rowsClearedCount),
    colsClearedCount: nonNegOrZero(state.colsClearedCount),
    hazardMoveCounter: nonNegOrZero(state.hazardMoveCounter),
    config: {
      ...cfg,
      goldSeedCount: cfg.goldSeedCount ?? null,
      crossAxisTarget: cfg.crossAxisTarget ?? null,
      hazardIntervalMoves: cfg.hazardIntervalMoves ?? null,
      hazardDropCount: cfg.hazardDropCount ?? null,
    },
  };
}

export function createEmptyBuffSnapshot(): BuffSnapshot {
  return {
    stacks: [], rerollCharges: 0, bombCharges: 0, shieldCharges: 0, midasMoveCounter: 0,
    pendingChoices: [], pendingOffers: [], queuedStageBoosts: [], activeStageBoosts: [],
    queuedPacts: [], activePacts: [], queuedMysteryOutcome: null, activeMysteryOutcome: null,
    lastRewardSummary: null,
  };
}

function parseOfferList(raw: unknown): RewardOffer[] {
  if (!Array.isArray(raw)) return [];
  const offers: RewardOffer[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (!isRewardCardId(rec.cardId)) throw new Error(`Invalid pending reward offer: ${String(rec.cardId)}`);
    offers.push({ cardId: rec.cardId, category: getRewardCardCategory(rec.cardId) });
  }
  return offers;
}

function parseSummary(raw: unknown): RewardResolutionSummary | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!isRewardCardId(r.cardId)) return null;
  return {
    cardId: r.cardId,
    category: getRewardCardCategory(r.cardId),
    mysteryOutcome: isMysteryOutcomeKind(r.mysteryOutcome) ? r.mysteryOutcome : null,
    grantedBuffId: isBuffId(r.grantedBuffId) ? r.grantedBuffId : null,
    grantedBuffLevel: nonNegOrZero(r.grantedBuffLevel),
    bonusScore: nonNegOrZero(r.bonusScore),
    extraGoldTiles: nonNegOrZero(r.extraGoldTiles),
    extraRerolls: nonNegOrZero(r.extraRerolls),
    extraBombs: nonNegOrZero(r.extraBombs),
    extraShields: nonNegOrZero(r.extraShields),
  };
}

export function parseBuffSnapshot(raw: unknown): BuffSnapshot {
  if (raw === undefined || raw === null) return createEmptyBuffSnapshot();
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Snapshot buffs must be an object');
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.stacks)) throw new Error('Snapshot buffs.stacks must be an array');

  const seen = new Set<BuffId>();
  const stacks: BuffStack[] = [];
  for (let i = 0; i < r.stacks.length; i += 1) {
    const entry = r.stacks[i] as Record<string, unknown> | undefined;
    if (!entry || !isBuffId(entry.id) || !Number.isInteger(entry.level)) {
      throw new Error(`Invalid buff stack at index ${i}`);
    }
    const level = entry.level as number;
    if (level < 1 || level > MAX_BUFF_LEVEL || seen.has(entry.id)) {
      throw new Error(`Invalid or duplicate buff level for ${entry.id}`);
    }
    seen.add(entry.id);
    stacks.push({ id: entry.id, level });
  }

  const pendingChoices: BuffId[] = [];
  if (Array.isArray(r.pendingChoices)) {
    for (const id of r.pendingChoices) {
      if (!isBuffId(id)) throw new Error(`Invalid pending buff choice: ${String(id)}`);
      pendingChoices.push(id);
    }
  }

  const nonNegInt = (v: unknown, name: string): number => {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) throw new Error(`Invalid buffs.${name}`);
    return v;
  };

  const queuedStageBoosts = Array.isArray(r.queuedStageBoosts) ? r.queuedStageBoosts.filter(isStageBoostId) as StageBoostId[] : [];
  const activeStageBoosts = Array.isArray(r.activeStageBoosts) ? r.activeStageBoosts.filter(isStageBoostId) as StageBoostId[] : [];
  const queuedPacts = Array.isArray(r.queuedPacts) ? r.queuedPacts.filter(isPactId) as PactId[] : [];
  const activePacts = Array.isArray(r.activePacts) ? r.activePacts.filter(isPactId) as PactId[] : [];

  return {
    stacks,
    rerollCharges: nonNegInt(r.rerollCharges ?? 0, 'rerollCharges'),
    bombCharges: nonNegInt(r.bombCharges ?? 0, 'bombCharges'),
    shieldCharges: nonNegInt(r.shieldCharges ?? 0, 'shieldCharges'),
    midasMoveCounter: nonNegInt(r.midasMoveCounter ?? 0, 'midasMoveCounter'),
    pendingChoices,
    pendingOffers: parseOfferList(r.pendingOffers),
    queuedStageBoosts,
    activeStageBoosts,
    queuedPacts,
    activePacts,
    queuedMysteryOutcome: isMysteryOutcomeKind(r.queuedMysteryOutcome) ? r.queuedMysteryOutcome : null,
    activeMysteryOutcome: isMysteryOutcomeKind(r.activeMysteryOutcome) ? r.activeMysteryOutcome : null,
    lastRewardSummary: parseSummary(r.lastRewardSummary),
  };
}

export function parseRunSnapshotJson(rawJson: string): RunSnapshot {
  const trimmed = rawJson.trim();
  if (!trimmed) throw new Error('Run snapshot JSON is empty');
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    throw new Error(`Invalid snapshot JSON: ${err instanceof Error ? err.message : 'syntax'}`);
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Run snapshot must be a JSON object');
  }

  const r = parsed as Record<string, unknown>;
  if (r.kind !== RUN_SNAPSHOT_KIND || r.version !== RUN_SNAPSHOT_VERSION) {
    throw new Error('Unsupported run snapshot format/version');
  }
  if (typeof r.seed !== 'number' || !Number.isFinite(r.seed) || typeof r.rngState !== 'number' || !Number.isFinite(r.rngState)) {
    throw new Error('Invalid snapshot seed/rngState');
  }
  if (!Number.isInteger(r.stageNumber) || (r.stageNumber as number) < 1) throw new Error('Invalid snapshot stageNumber');
  if (!Number.isInteger(r.nextPieceInstanceId) || (r.nextPieceInstanceId as number) < 1) {
    throw new Error('Invalid snapshot nextPieceInstanceId');
  }
  if (!isPhase(r.phase)) throw new Error(`Invalid snapshot phase: ${String(r.phase)}`);
  if (r.failReason !== null && !isFailReason(r.failReason)) throw new Error(`Invalid snapshot failReason: ${String(r.failReason)}`);
  if (r.lastObjectiveType !== null && !isObjectiveType(r.lastObjectiveType)) throw new Error('Invalid snapshot lastObjectiveType');
  if (!Array.isArray(r.boardCells) || r.boardCells.length !== BOARD_CELL_COUNT) {
    throw new Error(`Snapshot boardCells must have ${BOARD_CELL_COUNT} cells`);
  }
  if (!Array.isArray(r.tray) || r.tray.length !== TRAY_SIZE) throw new Error(`Snapshot tray must have ${TRAY_SIZE} slots`);

  const tray: (PieceInstance | null)[] = r.tray.map((entry, idx) => {
    if (entry === null) return null;
    if (typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`Invalid tray slot #${idx}`);
    const p = entry as Record<string, unknown>;
    if (typeof p.defId !== 'string' || !Number.isInteger(p.instanceId) || !Number.isInteger(p.colorId)) {
      throw new Error(`Malformed tray piece #${idx}`);
    }
    getPieceById(p.defId);
    return { instanceId: p.instanceId as number, defId: p.defId, colorId: p.colorId as PieceInstance['colorId'] };
  });

  const obj = r.objective as Record<string, unknown> | undefined;
  const cfg = obj?.config as Record<string, unknown> | undefined;
  if (!obj || !cfg || !isObjectiveType(cfg.type)) throw new Error('Snapshot objective is invalid');
  const sc = r.scoreState as Record<string, unknown> | undefined;
  if (!sc || typeof sc.stageScore !== 'number' || typeof sc.runScore !== 'number') {
    throw new Error('Snapshot scoreState is invalid');
  }

  const gameMode = isGameMode(r.gameMode) ? r.gameMode : DEFAULT_GAME_MODE;
  const dailyDateKey = isDailyDateKey(r.dailyDateKey) ? r.dailyDateKey : null;
  const difficulty: DifficultyMode = isDifficultyMode(r.difficulty) ? r.difficulty : DEFAULT_DIFFICULTY;
  const stageIntensity = isStageIntensity(r.stageIntensity) ? r.stageIntensity : DEFAULT_STAGE_INTENSITY;

  return {
    kind: RUN_SNAPSHOT_KIND,
    version: RUN_SNAPSHOT_VERSION,
    seed: normalizeSeed(r.seed),
    gameMode,
    dailyDateKey,
    difficulty,
    stageIntensity,
    rngState: normalizeSeed(r.rngState),
    nextPieceInstanceId: r.nextPieceInstanceId as number,
    stageNumber: r.stageNumber as number,
    phase: r.phase,
    failReason: r.failReason as RunFailReason | null,
    lastObjectiveType: r.lastObjectiveType as ObjectiveType | null,
    lastBossType: isObjectiveType(r.lastBossType) ? r.lastBossType : null,
    lastStageIntensity: isStageIntensity(r.lastStageIntensity) ? r.lastStageIntensity : null,
    moveCount: nonNegOrZero(r.moveCount),
    lastStageBonus: typeof r.lastStageBonus === 'number' && Number.isFinite(r.lastStageBonus) ? r.lastStageBonus : 0,
    boardCells: Board.fromArray(r.boardCells as number[]).toArray(),
    tray,
    scoreState: {
      stageScore: sc.stageScore,
      runScore: sc.runScore,
      comboCount: Number(sc.comboCount) || 0,
      movesSinceLastClear: Number(sc.movesSinceLastClear) || 0,
      maxComboInStage: Number(sc.maxComboInStage) || 0,
    },
    objective: cloneObjectiveProgress(r.objective as ObjectiveProgressState),
    buffs: parseBuffSnapshot(r.buffs),
  };
}
