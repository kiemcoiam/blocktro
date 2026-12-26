import {
  BOARD_CELL_COUNT,
  RUN_SNAPSHOT_KIND,
  RUN_SNAPSHOT_VERSION,
  TRAY_SIZE,
  type ObjectiveProgressState,
  type ObjectiveType,
  type PieceInstance,
  type RunFailReason,
  type RunPhase,
  type RunSnapshot,
} from '../shared/types';
import { Board } from './board';
import { isObjectiveType } from './objectives';
import { getPieceById } from './pieces';
import { normalizeSeed } from './rng';

const isPhase = (v: unknown): v is RunPhase => v === 'PLAYING' || v === 'STAGE_CLEARED' || v === 'RUN_OVER';
const isFailReason = (v: unknown): v is RunFailReason =>
  v === 'NO_VALID_MOVES' || v === 'TIME_UP' || v === 'OUT_OF_MOVES';

export function clonePieceInstance(piece: PieceInstance | null | undefined): PieceInstance | null {
  return piece ? { instanceId: piece.instanceId, defId: piece.defId, colorId: piece.colorId } : null;
}

export function cloneObjectiveProgress(state: ObjectiveProgressState): ObjectiveProgressState {
  return { ...state, config: { ...state.config } };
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
  if (!Number.isInteger(r.stageNumber) || (r.stageNumber as number) < 1) {
    throw new Error('Invalid snapshot stageNumber');
  }
  if (!Number.isInteger(r.nextPieceInstanceId) || (r.nextPieceInstanceId as number) < 1) {
    throw new Error('Invalid snapshot nextPieceInstanceId');
  }
  if (!isPhase(r.phase)) throw new Error(`Invalid snapshot phase: ${String(r.phase)}`);
  if (r.failReason !== null && !isFailReason(r.failReason)) {
    throw new Error(`Invalid snapshot failReason: ${String(r.failReason)}`);
  }
  if (r.lastObjectiveType !== null && !isObjectiveType(r.lastObjectiveType)) {
    throw new Error('Invalid snapshot lastObjectiveType');
  }
  if (!Array.isArray(r.boardCells) || r.boardCells.length !== BOARD_CELL_COUNT) {
    throw new Error(`Snapshot boardCells must have ${BOARD_CELL_COUNT} cells`);
  }
  if (!Array.isArray(r.tray) || r.tray.length !== TRAY_SIZE) {
    throw new Error(`Snapshot tray must have ${TRAY_SIZE} slots`);
  }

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

  return {
    kind: RUN_SNAPSHOT_KIND,
    version: RUN_SNAPSHOT_VERSION,
    seed: normalizeSeed(r.seed),
    rngState: normalizeSeed(r.rngState),
    nextPieceInstanceId: r.nextPieceInstanceId as number,
    stageNumber: r.stageNumber as number,
    phase: r.phase,
    failReason: r.failReason as RunFailReason | null,
    lastObjectiveType: r.lastObjectiveType as ObjectiveType | null,
    moveCount: typeof r.moveCount === 'number' && Number.isInteger(r.moveCount) && r.moveCount >= 0 ? r.moveCount : 0,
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
  };
}
